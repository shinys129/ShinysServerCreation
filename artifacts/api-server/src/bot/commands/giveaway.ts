import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type TextChannel,
  ComponentType,
  GuildMember,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { giveawaysTable, giveawayEntriesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { randomUUID } from "crypto";
import { logger } from "../../lib/logger";

function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d > 0) return `${d}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m % 60}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

async function pickWinners(giveawayId: string, count: number, guild: any): Promise<string[]> {
  const entries = await db.select().from(giveawayEntriesTable).where(eq(giveawayEntriesTable.giveawayId, giveawayId));
  if (entries.length === 0) return [];
  const shuffled = entries.sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, entries.length)).map(e => e.userId);
}

export const giveaway: Command = {
  data: new SlashCommandBuilder()
    .setName("giveaway")
    .setDescription("Giveaway management")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sc =>
      sc.setName("start")
        .setDescription("Start a new giveaway")
        .addStringOption(o => o.setName("prize").setDescription("What are you giving away?").setRequired(true))
        .addStringOption(o => o.setName("duration").setDescription("Duration (e.g. 1d, 12h, 30m)").setRequired(true))
        .addChannelOption(o => o.setName("channel").setDescription("Channel to post giveaway in").setRequired(true))
        .addIntegerOption(o => o.setName("winners").setDescription("Number of winners").setRequired(false).setMinValue(1).setMaxValue(20))
        .addRoleOption(o => o.setName("required_role").setDescription("Required role to enter").setRequired(false))
        .addIntegerOption(o => o.setName("min_age").setDescription("Minimum account age in days").setRequired(false).setMinValue(0))
    )
    .addSubcommand(sc =>
      sc.setName("end")
        .setDescription("End a giveaway early")
        .addStringOption(o => o.setName("id").setDescription("Giveaway ID").setRequired(true))
    )
    .addSubcommand(sc =>
      sc.setName("reroll")
        .setDescription("Reroll winners for a giveaway")
        .addStringOption(o => o.setName("id").setDescription("Giveaway ID").setRequired(true))
    )
    .addSubcommand(sc =>
      sc.setName("list")
        .setDescription("List active giveaways")
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();

    if (sub === "start") {
      await interaction.deferReply({ ephemeral: true });
      const prize = interaction.options.getString("prize", true);
      const durationStr = interaction.options.getString("duration", true);
      const channelOption = interaction.options.getChannel("channel", true);
      const winnersCount = interaction.options.getInteger("winners") ?? 1;
      const requiredRole = interaction.options.getRole("required_role");
      const minAge = interaction.options.getInteger("min_age") ?? 0;

      const durationMs = parseDuration(durationStr);
      if (!durationMs) {
        await interaction.editReply("Invalid duration. Use format: 1d, 12h, 30m, 60s");
        return;
      }

      const endsAt = new Date(Date.now() + durationMs);
      const id = randomUUID();

      const channel = await interaction.guild.channels.fetch(channelOption.id) as TextChannel;

      const embed = new EmbedBuilder()
        .setTitle(`🎉 GIVEAWAY — ${prize}`)
        .setDescription(
          `React with 🎉 or click below to enter!\n\n` +
          `**Ends:** <t:${Math.floor(endsAt.getTime() / 1000)}:R>\n` +
          `**Winners:** ${winnersCount}\n` +
          `**Hosted by:** ${interaction.user}\n` +
          (requiredRole ? `**Required Role:** <@&${requiredRole.id}>\n` : "") +
          (minAge > 0 ? `**Min Account Age:** ${minAge} days\n` : "")
        )
        .setColor(0xff6b6b)
        .setFooter({ text: `ID: ${id} • Ends` })
        .setTimestamp(endsAt);

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(`giveaway_enter_${id}`)
          .setLabel("🎉 Enter Giveaway")
          .setStyle(ButtonStyle.Primary)
      );

      const message = await channel.send({ embeds: [embed], components: [row] });

      await db.insert(giveawaysTable).values({
        id,
        guildId: interaction.guild.id,
        channelId: channel.id,
        messageId: message.id,
        prize,
        winnersCount,
        hostId: interaction.user.id,
        requiredRoleId: requiredRole?.id ?? null,
        minAccountAgeDays: minAge,
        endsAt,
        ended: false,
      });

      await interaction.editReply(`✅ Giveaway started in <#${channel.id}>! ID: \`${id}\``);
    } else if (sub === "end") {
      await interaction.deferReply({ ephemeral: true });
      const id = interaction.options.getString("id", true);
      const giveaways = await db.select().from(giveawaysTable).where(and(eq(giveawaysTable.id, id), eq(giveawaysTable.guildId, interaction.guild.id)));

      if (giveaways.length === 0) {
        await interaction.editReply("Giveaway not found.");
        return;
      }

      const g = giveaways[0];
      if (g.ended) {
        await interaction.editReply("This giveaway has already ended.");
        return;
      }

      const winners = await pickWinners(id, g.winnersCount, interaction.guild);
      await db.update(giveawaysTable).set({ ended: true, winners }).where(eq(giveawaysTable.id, id));

      const winnerMentions = winners.length > 0 ? winners.map(w => `<@${w}>`).join(", ") : "No valid entries";
      const channel = await interaction.guild.channels.fetch(g.channelId) as TextChannel;
      const message = await channel.messages.fetch(g.messageId!).catch(() => null);

      if (message) {
        const embed = new EmbedBuilder()
          .setTitle(`🎉 GIVEAWAY ENDED — ${g.prize}`)
          .setDescription(`**Winners:** ${winnerMentions}\n**Hosted by:** <@${g.hostId}>`)
          .setColor(0x57f287)
          .setTimestamp();
        await message.edit({ embeds: [embed], components: [] });
        await channel.send(`🎊 Congratulations ${winnerMentions}! You won **${g.prize}**!`);
      }

      await interaction.editReply(`✅ Giveaway ended. Winners: ${winnerMentions}`);
    } else if (sub === "reroll") {
      await interaction.deferReply({ ephemeral: true });
      const id = interaction.options.getString("id", true);
      const giveaways = await db.select().from(giveawaysTable).where(eq(giveawaysTable.id, id));

      if (giveaways.length === 0) {
        await interaction.editReply("Giveaway not found.");
        return;
      }

      const g = giveaways[0];
      const winners = await pickWinners(id, g.winnersCount, interaction.guild);
      const winnerMentions = winners.length > 0 ? winners.map(w => `<@${w}>`).join(", ") : "No valid entries";

      await db.update(giveawaysTable).set({ winners }).where(eq(giveawaysTable.id, id));
      const channel = await interaction.guild.channels.fetch(g.channelId) as TextChannel;
      await channel.send(`🔁 New winners for **${g.prize}**: ${winnerMentions}!`);
      await interaction.editReply(`✅ Rerolled. New winners: ${winnerMentions}`);
    } else if (sub === "list") {
      await interaction.deferReply({ ephemeral: true });
      const active = await db.select().from(giveawaysTable).where(and(eq(giveawaysTable.guildId, interaction.guild.id), eq(giveawaysTable.ended, false)));

      if (active.length === 0) {
        await interaction.editReply("No active giveaways.");
        return;
      }

      const lines = active.map(g =>
        `• **${g.prize}** — <#${g.channelId}> — ends <t:${Math.floor(g.endsAt.getTime() / 1000)}:R> — ID: \`${g.id}\``
      ).join("\n");

      const embed = new EmbedBuilder()
        .setTitle(`🎉 Active Giveaways (${active.length})`)
        .setDescription(lines)
        .setColor(0xff6b6b);

      await interaction.editReply({ embeds: [embed] });
    }
  },
};

export async function handleGiveawayButton(interaction: import("discord.js").ButtonInteraction) {
  const giveawayId = interaction.customId.replace("giveaway_enter_", "");
  const giveaways = await db.select().from(giveawaysTable).where(eq(giveawaysTable.id, giveawayId));

  if (giveaways.length === 0 || giveaways[0].ended) {
    await interaction.reply({ content: "This giveaway has ended.", ephemeral: true });
    return;
  }

  const g = giveaways[0];

  if (g.requiredRoleId) {
    const member = interaction.member instanceof GuildMember ? interaction.member : null;
    if (!member?.roles.cache.has(g.requiredRoleId)) {
      await interaction.reply({ content: `You need the <@&${g.requiredRoleId}> role to enter.`, ephemeral: true });
      return;
    }
  }

  if (g.minAccountAgeDays > 0) {
    const accountAge = Date.now() - interaction.user.createdTimestamp;
    const minMs = g.minAccountAgeDays * 24 * 60 * 60 * 1000;
    if (accountAge < minMs) {
      await interaction.reply({ content: `Your account must be at least ${g.minAccountAgeDays} days old to enter.`, ephemeral: true });
      return;
    }
  }

  const existing = await db.select().from(giveawayEntriesTable).where(
    and(eq(giveawayEntriesTable.giveawayId, giveawayId), eq(giveawayEntriesTable.userId, interaction.user.id))
  );

  if (existing.length > 0) {
    await db.delete(giveawayEntriesTable).where(
      and(eq(giveawayEntriesTable.giveawayId, giveawayId), eq(giveawayEntriesTable.userId, interaction.user.id))
    );
    await interaction.reply({ content: "✅ You have left the giveaway.", ephemeral: true });
  } else {
    await db.insert(giveawayEntriesTable).values({
      id: randomUUID(),
      giveawayId,
      userId: interaction.user.id,
    });
    await interaction.reply({ content: "🎉 You entered the giveaway! Click again to leave.", ephemeral: true });
  }
}

function parseDuration(str: string): number | null {
  const regex = /(\d+)([dhms])/gi;
  let ms = 0;
  let match;
  while ((match = regex.exec(str)) !== null) {
    const val = parseInt(match[1]);
    switch (match[2].toLowerCase()) {
      case "d": ms += val * 86400000; break;
      case "h": ms += val * 3600000; break;
      case "m": ms += val * 60000; break;
      case "s": ms += val * 1000; break;
    }
  }
  return ms > 0 ? ms : null;
}
