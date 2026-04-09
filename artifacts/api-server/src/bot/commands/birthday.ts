import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { birthdaysTable, guildSettingsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { randomUUID } from "crypto";

export const birthday: Command = {
  data: new SlashCommandBuilder()
    .setName("birthday")
    .setDescription("Birthday tracker")
    .addSubcommand(sc =>
      sc.setName("set")
        .setDescription("Set your birthday")
        .addIntegerOption(o => o.setName("month").setDescription("Month (1-12)").setRequired(true).setMinValue(1).setMaxValue(12))
        .addIntegerOption(o => o.setName("day").setDescription("Day (1-31)").setRequired(true).setMinValue(1).setMaxValue(31))
    )
    .addSubcommand(sc =>
      sc.setName("remove")
        .setDescription("Remove your birthday")
    )
    .addSubcommand(sc =>
      sc.setName("channel")
        .setDescription("Set birthday announcement channel")
        .addChannelOption(o => o.setName("channel").setDescription("Channel for birthday announcements").setRequired(true))
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });
    const sub = interaction.options.getSubcommand();

    if (sub === "set") {
      const month = interaction.options.getInteger("month", true);
      const day = interaction.options.getInteger("day", true);

      await db.delete(birthdaysTable).where(
        and(eq(birthdaysTable.guildId, interaction.guild.id), eq(birthdaysTable.userId, interaction.user.id))
      );
      await db.insert(birthdaysTable).values({
        id: randomUUID(),
        guildId: interaction.guild.id,
        userId: interaction.user.id,
        month,
        day,
      });
      await interaction.editReply(`✅ Birthday set to **${month}/${day}**. I'll announce it!`);
    } else if (sub === "remove") {
      await db.delete(birthdaysTable).where(
        and(eq(birthdaysTable.guildId, interaction.guild.id), eq(birthdaysTable.userId, interaction.user.id))
      );
      await interaction.editReply("✅ Birthday removed.");
    } else if (sub === "channel") {
      const channel = interaction.options.getChannel("channel", true);
      await db.insert(guildSettingsTable).values({
        guildId: interaction.guild.id,
        birthdayChannelId: channel.id,
        updatedAt: new Date(),
      }).onConflictDoUpdate({
        target: guildSettingsTable.guildId,
        set: { birthdayChannelId: channel.id, updatedAt: new Date() },
      });
      await interaction.editReply(`✅ Birthday announcements will be posted in <#${channel.id}>.`);
    }
  },
};
