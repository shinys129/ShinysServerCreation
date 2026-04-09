import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { guildSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export const logCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("log")
    .setDescription("Configure server logging")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sc =>
      sc.setName("set")
        .setDescription("Set the logging channel")
        .addChannelOption(o => o.setName("channel").setDescription("Channel for logs").setRequired(true))
    )
    .addSubcommand(sc =>
      sc.setName("disable")
        .setDescription("Disable logging")
    )
    .addSubcommand(sc =>
      sc.setName("view")
        .setDescription("View current log channel")
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });
    const sub = interaction.options.getSubcommand();

    if (sub === "set") {
      const channel = interaction.options.getChannel("channel", true);
      await db.insert(guildSettingsTable).values({
        guildId: interaction.guild.id,
        logChannelId: channel.id,
        updatedAt: new Date(),
      }).onConflictDoUpdate({
        target: guildSettingsTable.guildId,
        set: { logChannelId: channel.id, updatedAt: new Date() },
      });
      await interaction.editReply(`✅ Log channel set to <#${channel.id}>. I'll log server events there.`);
    } else if (sub === "disable") {
      await db.insert(guildSettingsTable).values({
        guildId: interaction.guild.id,
        logChannelId: null,
        updatedAt: new Date(),
      }).onConflictDoUpdate({
        target: guildSettingsTable.guildId,
        set: { logChannelId: null, updatedAt: new Date() },
      });
      await interaction.editReply("✅ Logging disabled.");
    } else if (sub === "view") {
      const settings = await db.select().from(guildSettingsTable).where(eq(guildSettingsTable.guildId, interaction.guild.id));
      const channelId = settings[0]?.logChannelId;
      if (!channelId) {
        await interaction.editReply("Logging is not configured. Use `/log set` to set it up.");
      } else {
        await interaction.editReply(`Current log channel: <#${channelId}>`);
      }
    }
  },
};
