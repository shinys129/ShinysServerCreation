import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type ButtonInteraction,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { pollsTable, pollOptionsTable, pollVotesTable } from "@workspace/db";
import { eq, and, count } from "drizzle-orm";
import { randomUUID } from "crypto";
import { logger } from "../../lib/logger";

type DbPoll = typeof pollsTable.$inferSelect;
type DbPollOption = typeof pollOptionsTable.$inferSelect;

async function buildPollEmbed(poll: DbPoll): Promise<{ embed: EmbedBuilder; rows: ActionRowBuilder<ButtonBuilder>[] }> {
  const options = await db.select().from(pollOptionsTable).where(eq(pollOptionsTable.pollId, poll.id));
  const voteCounts = await Promise.all(
    options.map(async (opt) => {
      const [result] = await db.select({ count: count() }).from(pollVotesTable).where(eq(pollVotesTable.optionId, opt.id));
      return { optionId: opt.id, count: Number(result?.count ?? 0) };
    })
  );
  const totalVotes = voteCounts.reduce((sum, v) => sum + v.count, 0);
  const isActive = !poll.ended;

  const embed = new EmbedBuilder()
    .setTitle(`📊 ${poll.question}`)
    .setColor(isActive ? 0x5865f2 : 0x99aab5)
    .setFooter({ text: isActive ? `Total votes: ${totalVotes} • Poll is open` : `Total votes: ${totalVotes} • Poll closed` })
    .setTimestamp();

  const description = options.map((opt, i) => {
    const vc = voteCounts.find(v => v.optionId === opt.id);
    const voteCount = vc?.count ?? 0;
    const pct = totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0;
    const filled = Math.round(pct / 10);
    const bar = "█".repeat(filled) + "░".repeat(10 - filled);
    return `**${i + 1}.** ${opt.text}\n${bar} ${pct}% (${voteCount} votes)`;
  }).join("\n\n");

  embed.setDescription(description || "No options");

  const buttons = options.map((opt: DbPollOption, i: number) =>
    new ButtonBuilder()
      .setCustomId(`poll_vote_${poll.id}_${opt.id}`)
      .setLabel(`${i + 1}. ${opt.text.slice(0, 60)}`)
      .setStyle(ButtonStyle.Primary)
      .setDisabled(poll.ended)
  );

  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  for (let i = 0; i < buttons.length; i += 5) {
    rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(buttons.slice(i, i + 5)));
  }

  return { embed, rows };
}

export const poll: Command = {
  data: new SlashCommandBuilder()
    .setName("poll")
    .setDescription("Create and manage polls")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addSubcommand(sc =>
      sc.setName("create")
        .setDescription("Create a poll with up to 10 options")
        .addStringOption(o => o.setName("question").setDescription("The poll question").setRequired(true).setMaxLength(256))
        .addChannelOption(o => o.setName("channel").setDescription("Channel to post the poll in").setRequired(true))
        .addStringOption(o => o.setName("options").setDescription("Options separated by | (e.g. Yes|No|Maybe)").setRequired(true))
        .addBooleanOption(o => o.setName("multiple_choice").setDescription("Allow multiple votes per user").setRequired(false))
    )
    .addSubcommand(sc =>
      sc.setName("end")
        .setDescription("End a poll early and show final results")
        .addStringOption(o => o.setName("message_id").setDescription("Message ID of the poll").setRequired(true))
    )
    .addSubcommand(sc =>
      sc.setName("results")
        .setDescription("Show current results of an active poll")
        .addStringOption(o => o.setName("message_id").setDescription("Message ID of the poll").setRequired(true))
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();

    if (sub === "create") {
      await interaction.deferReply({ ephemeral: true });
      const question = interaction.options.getString("question", true);
      const channelOption = interaction.options.getChannel("channel", true);
      const optionsRaw = interaction.options.getString("options", true);
      const multipleChoice = interaction.options.getBoolean("multiple_choice") ?? false;

      const labels = optionsRaw.split("|").map(s => s.trim()).filter(Boolean).slice(0, 10);
      if (labels.length < 2) {
        await interaction.editReply("You need at least 2 options separated by `|`. Example: `Yes|No|Maybe`");
        return;
      }

      const pollId = randomUUID();
      await db.insert(pollsTable).values({
        id: pollId,
        guildId: interaction.guild.id,
        channelId: channelOption.id,
        messageId: null,
        question,
        multipleChoice,
        createdBy: interaction.user.id,
        ended: false,
      });

      for (const [idx, text] of labels.entries()) {
        await db.insert(pollOptionsTable).values({
          id: randomUUID(),
          pollId,
          text,
          position: idx,
        });
      }

      const freshPoll = (await db.select().from(pollsTable).where(eq(pollsTable.id, pollId)))[0];
      const { embed, rows } = await buildPollEmbed(freshPoll);

      const fetchedChan = await interaction.guild.channels.fetch(channelOption.id).catch(() => null);
      if (!fetchedChan || !("send" in fetchedChan)) {
        await interaction.editReply("Could not find that channel.");
        return;
      }
      const targetChannel = fetchedChan as import("discord.js").TextChannel;

      const msg = await targetChannel.send({ embeds: [embed], components: rows });
      await db.update(pollsTable).set({ messageId: msg.id }).where(eq(pollsTable.id, pollId));

      await interaction.editReply(`✅ Poll created in <#${channelOption.id}>! Message ID: \`${msg.id}\``);
      return;
    }

    if (sub === "end") {
      await interaction.deferReply({ ephemeral: true });
      const messageId = interaction.options.getString("message_id", true);
      const polls = await db.select().from(pollsTable).where(
        and(eq(pollsTable.guildId, interaction.guild.id), eq(pollsTable.messageId, messageId))
      );
      if (polls.length === 0) {
        await interaction.editReply("Poll not found. Check the message ID and try again.");
        return;
      }
      const p = polls[0];
      if (p.ended) {
        await interaction.editReply("This poll has already ended.");
        return;
      }
      await db.update(pollsTable).set({ ended: true }).where(eq(pollsTable.id, p.id));
      const closedPoll = { ...p, ended: true };
      const { embed, rows } = await buildPollEmbed(closedPoll);

      try {
        const endChan = await interaction.guild.channels.fetch(p.channelId).catch(() => null);
        if (endChan && "messages" in endChan) {
          const textChan = endChan as import("discord.js").TextChannel;
          const msg = await textChan.messages.fetch(p.messageId ?? "").catch(() => null);
          if (msg) await msg.edit({ embeds: [embed], components: rows });
        }
      } catch (err) {
        logger.warn({ err }, "Could not update poll message after ending");
      }

      await interaction.editReply("✅ Poll ended! Results are now final.");
      return;
    }

    if (sub === "results") {
      await interaction.deferReply({ ephemeral: true });
      const messageId = interaction.options.getString("message_id", true);
      const polls = await db.select().from(pollsTable).where(
        and(eq(pollsTable.guildId, interaction.guild.id), eq(pollsTable.messageId, messageId))
      );
      if (polls.length === 0) {
        await interaction.editReply("Poll not found. Check the message ID.");
        return;
      }
      const { embed } = await buildPollEmbed(polls[0]);
      await interaction.editReply({ embeds: [embed] });
    }
  },
};

export async function handlePollVote(interaction: ButtonInteraction): Promise<void> {
  if (!interaction.guild) return;
  const parts = interaction.customId.split("_");
  const pollId = parts[2];
  const optionId = parts[3];

  const polls = await db.select().from(pollsTable).where(eq(pollsTable.id, pollId));
  if (polls.length === 0 || polls[0].ended) {
    await interaction.reply({ content: "This poll is no longer active.", ephemeral: true });
    return;
  }

  const existingVotes = await db.select().from(pollVotesTable).where(
    and(eq(pollVotesTable.pollId, pollId), eq(pollVotesTable.userId, interaction.user.id))
  );

  if (existingVotes.length > 0 && !polls[0].multipleChoice) {
    const existing = existingVotes[0];
    if (existing.optionId === optionId) {
      await interaction.reply({ content: "You already voted for that option.", ephemeral: true });
      return;
    }
    await db.delete(pollVotesTable).where(eq(pollVotesTable.id, existing.id));
  }

  const alreadyVotedThisOption = existingVotes.some(v => v.optionId === optionId);
  if (alreadyVotedThisOption) {
    await interaction.reply({ content: "You already voted for that option.", ephemeral: true });
    return;
  }

  await db.insert(pollVotesTable).values({
    id: randomUUID(),
    pollId,
    optionId,
    userId: interaction.user.id,
  });

  const { embed, rows } = await buildPollEmbed(polls[0]);
  await interaction.update({ embeds: [embed], components: rows });
}
