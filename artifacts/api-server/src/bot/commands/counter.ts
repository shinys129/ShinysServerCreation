import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  ChannelType,
  type Guild,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { channelCountersTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { randomUUID } from "crypto";

type CounterType = "total" | "online" | "bots" | "humans" | "channels" | "roles";

async function getCounterValue(guild: Guild, type: CounterType): Promise<number> {
  await guild.members.fetch().catch(() => {});
  switch (type) {
    case "total": return guild.memberCount;
    case "humans": return guild.members.cache.filter(m => !m.user.bot).size;
    case "bots": return guild.members.cache.filter(m => m.user.bot).size;
    case "online": return guild.members.cache.filter(m => m.presence?.status === "online").size;
    case "channels": return guild.channels.cache.size;
    case "roles": return guild.roles.cache.size;
    default: return 0;
  }
}

export const counter: Command = {
  data: new SlashCommandBuilder()
    .setName("counter")
    .setDescription("Add a live stat counter to a voice channel name")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addSubcommand(sc =>
      sc.setName("add")
        .setDescription("Create a counter channel that auto-updates every 10 minutes")
        .addStringOption(o =>
          o.setName("type")
            .setDescription("What to count")
            .setRequired(true)
            .addChoices(
              { name: "Total Members", value: "total" },
              { name: "Human Members", value: "humans" },
              { name: "Bot Members", value: "bots" },
              { name: "Online Members", value: "online" },
              { name: "Channels", value: "channels" },
              { name: "Roles", value: "roles" },
            )
        )
        .addStringOption(o => o.setName("label").setDescription("Label template (use {count} for the number, e.g. Members: {count})").setRequired(false))
    )
    .addSubcommand(sc =>
      sc.setName("list")
        .setDescription("List all counter channels for this server")
    )
    .addSubcommand(sc =>
      sc.setName("remove")
        .setDescription("Remove a counter channel")
        .addStringOption(o => o.setName("channel_id").setDescription("Voice channel ID to remove counter from").setRequired(true))
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();

    if (sub === "add") {
      await interaction.deferReply({ ephemeral: true });
      const type = interaction.options.getString("type", true) as CounterType;
      const displayName = type.charAt(0).toUpperCase() + type.slice(1);
      const nameTemplate = interaction.options.getString("label") ?? `${displayName}: {count}`;

      const value = await getCounterValue(interaction.guild, type);
      const name = nameTemplate.replace("{count}", String(value));

      const channel = await interaction.guild.channels.create({
        name,
        type: ChannelType.GuildVoice,
        permissionOverwrites: [
          { id: interaction.guild.roles.everyone.id, deny: ["Connect"] },
        ],
      });

      await db.insert(channelCountersTable).values({
        id: randomUUID(),
        guildId: interaction.guild.id,
        channelId: channel.id,
        counterType: type,
        nameTemplate,
        createdBy: interaction.user.id,
      });

      await interaction.editReply(`✅ Counter channel created: **${name}**\nUpdates automatically every 10 minutes.`);
    }

    if (sub === "list") {
      await interaction.deferReply({ ephemeral: true });
      const counters = await db.select().from(channelCountersTable).where(eq(channelCountersTable.guildId, interaction.guild.id));

      if (counters.length === 0) {
        await interaction.editReply("No counter channels. Use `/counter add` to create one.");
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle("📊 Counter Channels")
        .setColor(0x5865f2)
        .setDescription(counters.map(c => `• <#${c.channelId}> — **${c.counterType}** (\`${c.nameTemplate}\`)`).join("\n"));

      await interaction.editReply({ embeds: [embed] });
    }

    if (sub === "remove") {
      await interaction.deferReply({ ephemeral: true });
      const channelId = interaction.options.getString("channel_id", true);

      const rows = await db.select().from(channelCountersTable).where(
        and(eq(channelCountersTable.guildId, interaction.guild.id), eq(channelCountersTable.channelId, channelId))
      );

      if (rows.length === 0) {
        await interaction.editReply("No counter found for that channel ID. Use `/counter list` to see counters.");
        return;
      }

      await db.delete(channelCountersTable).where(eq(channelCountersTable.id, rows[0].id));

      const channel = interaction.guild.channels.cache.get(channelId);
      if (channel) {
        await channel.delete("Counter removed by " + interaction.user.tag).catch(() => {});
      }

      await interaction.editReply("✅ Counter channel removed.");
    }
  },
};
