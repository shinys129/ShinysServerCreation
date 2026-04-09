import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type TextChannel,
  type GuildMember,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { guildSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "../../lib/logger";

export const verify: Command = {
  data: new SlashCommandBuilder()
    .setName("verify")
    .setDescription("Verification system setup")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sc =>
      sc.setName("setup")
        .setDescription("Send a verification message to a channel")
        .addChannelOption(o => o.setName("channel").setDescription("Channel for verification message").setRequired(true))
        .addRoleOption(o => o.setName("role").setDescription("Role to give on verification").setRequired(true))
        .addStringOption(o => o.setName("message").setDescription("Custom verification message").setRequired(false))
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();

    if (sub === "setup") {
      await interaction.deferReply({ ephemeral: true });
      const channelOption = interaction.options.getChannel("channel", true);
      const role = interaction.options.getRole("role", true);
      const customMessage = interaction.options.getString("message") ?? "Click the button below to verify yourself and gain access to the server.";

      await db.insert(guildSettingsTable).values({
        guildId: interaction.guild.id,
        verificationRoleId: role.id,
        verificationChannelId: channelOption.id,
        verificationMode: "button",
        updatedAt: new Date(),
      }).onConflictDoUpdate({
        target: guildSettingsTable.guildId,
        set: {
          verificationRoleId: role.id,
          verificationChannelId: channelOption.id,
          verificationMode: "button",
          updatedAt: new Date(),
        },
      });

      const embed = new EmbedBuilder()
        .setTitle("✅ Member Verification")
        .setDescription(customMessage)
        .setColor(0x57f287)
        .setFooter({ text: "Click the button below to verify" });

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId("verify_button")
          .setLabel("✅ Verify Me")
          .setStyle(ButtonStyle.Success)
      );

      const channel = await interaction.guild.channels.fetch(channelOption.id) as TextChannel;
      await channel.send({ embeds: [embed], components: [row] });
      await interaction.editReply(`✅ Verification message sent to <#${channelOption.id}>. Users will receive <@&${role.id}> upon verification.`);
    }
  },
};

export async function handleVerifyButton(interaction: import("discord.js").ButtonInteraction) {
  if (!interaction.guild) return;

  const settings = await db.select().from(guildSettingsTable).where(eq(guildSettingsTable.guildId, interaction.guild.id));
  const roleId = settings[0]?.verificationRoleId;

  if (!roleId) {
    await interaction.reply({ content: "Verification is not properly configured. Contact an admin.", ephemeral: true });
    return;
  }

  const member = interaction.member as GuildMember;
  if (member.roles.cache.has(roleId)) {
    await interaction.reply({ content: "You are already verified!", ephemeral: true });
    return;
  }

  try {
    await member.roles.add(roleId, "Verified via button");
    await interaction.reply({ content: "✅ You have been verified! Welcome to the server.", ephemeral: true });
  } catch (err) {
    logger.error({ err }, "Error assigning verification role");
    await interaction.reply({ content: "Failed to verify you. Please contact an admin.", ephemeral: true });
  }
}
