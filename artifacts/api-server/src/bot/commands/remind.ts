import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  EmbedBuilder,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { remindersTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { randomUUID } from "crypto";
import { logger } from "../../lib/logger";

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

export const remind: Command = {
  data: new SlashCommandBuilder()
    .setName("remind")
    .setDescription("Set a reminder")
    .addStringOption(o => o.setName("time").setDescription("When to remind you (e.g. 1h, 30m, 2d)").setRequired(true))
    .addStringOption(o => o.setName("message").setDescription("What to remind you about").setRequired(true))
    .addUserOption(o => o.setName("user").setDescription("User to remind (defaults to you)").setRequired(false)),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });

    const timeStr = interaction.options.getString("time", true);
    const message = interaction.options.getString("message", true);
    const targetUser = interaction.options.getUser("user") ?? interaction.user;

    const ms = parseDuration(timeStr);
    if (!ms) {
      await interaction.editReply("Invalid time format. Use: 1d, 12h, 30m, 60s");
      return;
    }

    const remindAt = new Date(Date.now() + ms);

    await db.insert(remindersTable).values({
      id: randomUUID(),
      guildId: interaction.guild.id,
      userId: targetUser.id,
      channelId: interaction.channelId,
      message,
      remindAt,
    });

    const timeDisplay = `<t:${Math.floor(remindAt.getTime() / 1000)}:R>`;
    if (targetUser.id === interaction.user.id) {
      await interaction.editReply(`✅ I'll remind you ${timeDisplay}: **${message}**`);
    } else {
      await interaction.editReply(`✅ I'll remind ${targetUser} ${timeDisplay}: **${message}**`);
    }
  },
};
