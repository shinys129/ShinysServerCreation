import { Events, type Interaction } from "discord.js";
import { client, commands } from "./client";
import { registerCommands } from "./commands/index";
import { deployCommands } from "./deploy-commands";
import { registerLoggingEvents } from "./events/logging";
import { registerReactionRoleEvents } from "./events/reactionroles";
import { registerStickyEvents } from "./events/sticky";
import { registerTempVcEvents } from "./events/tempvc";
import { handlePollVote } from "./commands/poll";
import { startScheduler } from "./jobs/scheduler";
import { handleEmbedModal } from "./commands/embed";
import { handleGiveawayButton } from "./commands/giveaway";
import { handleVerifyButton } from "./commands/verify";
import { handleButtonRoleInteraction } from "./commands/buttonroles";
import { enforceAutomod } from "./commands/automod";
import { db } from "@workspace/db";
import { guildsTable, commandLogsTable } from "@workspace/db";
import { logger } from "../lib/logger";

export async function initBot() {
  const token = process.env.DISCORD_TOKEN;
  if (!token) {
    logger.warn("DISCORD_TOKEN not set, bot will not start");
    return;
  }

  registerCommands();
  registerLoggingEvents(client);
  registerReactionRoleEvents(client);
  registerStickyEvents(client);
  registerTempVcEvents(client);

  client.once(Events.ClientReady, async (readyClient) => {
    logger.info({ tag: readyClient.user.tag }, "Discord bot ready");

    await deployCommands();
    startScheduler(client);

    for (const [, guild] of readyClient.guilds.cache) {
      try {
        await db.insert(guildsTable).values({
          id: guild.id,
          name: guild.name,
          iconUrl: guild.iconURL() ?? null,
        }).onConflictDoNothing();
      } catch (err) {
        logger.error({ err, guildId: guild.id }, "Error registering guild on ready");
      }
    }
  });

  client.on(Events.MessageCreate, async (message) => {
    if (!message.guild || message.author.bot) return;
    await enforceAutomod(message).catch(err => logger.error({ err }, "Automod error"));
  });

  client.on(Events.GuildCreate, async (guild) => {
    logger.info({ guildId: guild.id, guildName: guild.name }, "Bot added to new guild");
    try {
      await db.insert(guildsTable).values({
        id: guild.id,
        name: guild.name,
        iconUrl: guild.iconURL() ?? null,
      }).onConflictDoNothing();
    } catch (err) {
      logger.error({ err }, "Error registering new guild");
    }
  });

  client.on(Events.InteractionCreate, async (interaction: Interaction) => {
    if (interaction.isChatInputCommand()) {
      const command = commands.get(interaction.commandName);
      if (!command) return;

      const sub = interaction.options.getSubcommand(false);
      const fullCommand = sub ? `${interaction.commandName} ${sub}` : interaction.commandName;
      let success = true;
      const startedAt = Date.now();

      try {
        await command.execute(interaction);
      } catch (err) {
        success = false;
        logger.error({ err, command: interaction.commandName }, "Error executing command");
        const errMsg = "There was an error executing this command.";
        try {
          if (interaction.replied || interaction.deferred) {
            await interaction.followUp({ content: errMsg, ephemeral: true });
          } else {
            await interaction.reply({ content: errMsg, ephemeral: true });
          }
        } catch {}
      } finally {
        if (interaction.guildId) {
          const { randomUUID } = await import("crypto");
          db.insert(commandLogsTable).values({
            id: randomUUID(),
            guildId: interaction.guildId,
            userId: interaction.user.id,
            username: interaction.user.tag,
            command: fullCommand,
            channelId: interaction.channelId ?? "unknown",
            success,
            executedAt: new Date(startedAt),
          }).catch(e => logger.warn({ e }, "Failed to write command log"));
        }
      }
    } else if (interaction.isModalSubmit()) {
      const customId = interaction.customId;
      if (customId.startsWith("embed_create_") || customId.startsWith("embed_edit_")) {
        await handleEmbedModal(interaction).catch(err => logger.error({ err }, "Modal handler error"));
      }
    } else if (interaction.isButton()) {
      const customId = interaction.customId;
      if (customId.startsWith("giveaway_enter_")) {
        await handleGiveawayButton(interaction).catch(err => logger.error({ err }, "Giveaway button error"));
      } else if (customId === "verify_button") {
        await handleVerifyButton(interaction).catch(err => logger.error({ err }, "Verify button error"));
      } else if (customId.startsWith("btn_role_")) {
        await handleButtonRoleInteraction(interaction).catch(err => logger.error({ err }, "Button role error"));
      } else if (customId.startsWith("poll_vote_")) {
        await handlePollVote(interaction).catch(err => logger.error({ err }, "Poll vote error"));
      }
    }
  });

  await client.login(token);
}
