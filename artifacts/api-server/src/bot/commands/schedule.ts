import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { scheduledMessagesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { randomUUID } from "crypto";

function parseDurationMs(str: string): number | null {
  const match = str.match(/^(\d+)([smhd])$/);
  if (!match) return null;
  const num = parseInt(match[1]);
  const unit = match[2];
  return unit === "s" ? num * 1000 : unit === "m" ? num * 60000 : unit === "h" ? num * 3600000 : num * 86400000;
}

export const schedule: Command = {
  data: new SlashCommandBuilder()
    .setName("schedule")
    .setDescription("Schedule messages to be sent automatically")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addSubcommand(sc =>
      sc.setName("add")
        .setDescription("Schedule a message to be sent in a channel")
        .addChannelOption(o => o.setName("channel").setDescription("Channel to send the message in").setRequired(true))
        .addStringOption(o => o.setName("message").setDescription("Message content").setRequired(true).setMaxLength(2000))
        .addStringOption(o => o.setName("in").setDescription("When to send (e.g. 10m, 2h, 1d)").setRequired(false))
        .addStringOption(o => o.setName("at").setDescription("Exact time (ISO-8601 e.g. 2024-12-25T10:00:00Z)").setRequired(false))
        .addBooleanOption(o => o.setName("recurring").setDescription("Repeat the message each interval (requires 'in')").setRequired(false))
    )
    .addSubcommand(sc =>
      sc.setName("list")
        .setDescription("List all scheduled messages for this server")
    )
    .addSubcommand(sc =>
      sc.setName("delete")
        .setDescription("Delete a scheduled message by ID")
        .addStringOption(o => o.setName("id").setDescription("Schedule ID (from /schedule list)").setRequired(true))
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();

    if (sub === "add") {
      await interaction.deferReply({ ephemeral: true });
      const channelOption = interaction.options.getChannel("channel", true);
      const content = interaction.options.getString("message", true);
      const inStr = interaction.options.getString("in");
      const atStr = interaction.options.getString("at");
      const recurring = interaction.options.getBoolean("recurring") ?? false;

      let nextRunAt: Date;
      let cronExpression: string | null = null;

      if (inStr) {
        const ms = parseDurationMs(inStr);
        if (!ms) {
          await interaction.editReply("Invalid duration format. Use e.g. `10m`, `2h`, `1d`.");
          return;
        }
        nextRunAt = new Date(Date.now() + ms);
        if (recurring) {
          const minutes = Math.floor(ms / 60000);
          const hours = Math.floor(ms / 3600000);
          const days = Math.floor(ms / 86400000);
          if (days >= 1) cronExpression = `0 0 */${days} * *`;
          else if (hours >= 1) cronExpression = `0 */${hours} * * *`;
          else cronExpression = `*/${minutes} * * * *`;
        }
      } else if (atStr) {
        nextRunAt = new Date(atStr);
        if (isNaN(nextRunAt.getTime())) {
          await interaction.editReply("Invalid date/time. Use ISO-8601 format e.g. `2024-12-25T10:00:00Z`.");
          return;
        }
      } else {
        await interaction.editReply("Provide either `in` (relative time) or `at` (exact time).");
        return;
      }

      const id = randomUUID();
      await db.insert(scheduledMessagesTable).values({
        id,
        guildId: interaction.guild.id,
        channelId: channelOption.id,
        content,
        nextRunAt,
        recurring,
        cronExpression,
        createdBy: interaction.user.id,
        active: true,
      });

      const timeStr = `<t:${Math.floor(nextRunAt.getTime() / 1000)}:R>`;
      const repeatStr = recurring ? " (recurring)" : "";
      await interaction.editReply(`✅ Message scheduled for ${timeStr}${repeatStr}.\nID: \`${id.slice(0, 8)}\``);
    }

    if (sub === "list") {
      await interaction.deferReply({ ephemeral: true });
      const rows = await db.select().from(scheduledMessagesTable).where(
        and(eq(scheduledMessagesTable.guildId, interaction.guild.id), eq(scheduledMessagesTable.active, true))
      );

      if (rows.length === 0) {
        await interaction.editReply("No scheduled messages. Use `/schedule add` to create one.");
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle("🗓️ Scheduled Messages")
        .setColor(0x5865f2)
        .setDescription(rows.map(r => {
          const when = `<t:${Math.floor(new Date(r.nextRunAt).getTime() / 1000)}:R>`;
          const repeat = r.recurring ? " ↻" : "";
          const preview = (r.content ?? "").slice(0, 60) + ((r.content?.length ?? 0) > 60 ? "…" : "");
          return `\`${r.id.slice(0, 8)}\` <#${r.channelId}> ${when}${repeat}\n> ${preview}`;
        }).join("\n\n"));

      await interaction.editReply({ embeds: [embed] });
    }

    if (sub === "delete") {
      await interaction.deferReply({ ephemeral: true });
      const shortId = interaction.options.getString("id", true);
      const rows = await db.select().from(scheduledMessagesTable).where(eq(scheduledMessagesTable.guildId, interaction.guild.id));
      const match = rows.find(r => r.id.startsWith(shortId) || r.id === shortId);
      if (!match) {
        await interaction.editReply("Schedule not found. Use `/schedule list` to see IDs.");
        return;
      }
      await db.update(scheduledMessagesTable).set({ active: false }).where(eq(scheduledMessagesTable.id, match.id));
      await interaction.editReply(`✅ Deleted scheduled message \`${match.id.slice(0, 8)}\`.`);
    }
  },
};
