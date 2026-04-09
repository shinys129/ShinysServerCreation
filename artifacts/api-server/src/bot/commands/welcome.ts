import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  ChannelType,
  type TextChannel,
  GuildMember,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { guildSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const PLACEHOLDERS = `**Placeholders you can use:**
• \`{user}\` — Mentions the member
• \`{username}\` — Member's username
• \`{server}\` — Server name
• \`{membercount}\` — Total member count`;

export const welcome: Command = {
  data: new SlashCommandBuilder()
    .setName("welcome")
    .setDescription("Configure welcome and leave messages")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sc =>
      sc.setName("set-channel")
        .setDescription("Set the welcome channel")
        .addChannelOption(o =>
          o.setName("channel")
            .setDescription("Channel to send welcome/leave messages in")
            .setRequired(true)
        )
    )
    .addSubcommand(sc =>
      sc.setName("set-message")
        .setDescription("Set the welcome or leave message")
        .addStringOption(o =>
          o.setName("type")
            .setDescription("Which message to set")
            .setRequired(true)
            .addChoices(
              { name: "Welcome (on join)", value: "welcome" },
              { name: "Leave (on leave)", value: "leave" }
            )
        )
        .addStringOption(o =>
          o.setName("message")
            .setDescription("The message text. Use {user}, {username}, {server}, {membercount}")
            .setRequired(true)
        )
    )
    .addSubcommand(sc =>
      sc.setName("set-embed")
        .setDescription("Set a rich embed welcome or leave message")
        .addStringOption(o =>
          o.setName("type")
            .setDescription("Which message to set")
            .setRequired(true)
            .addChoices(
              { name: "Welcome (on join)", value: "welcome" },
              { name: "Leave (on leave)", value: "leave" }
            )
        )
        .addStringOption(o =>
          o.setName("title")
            .setDescription("Embed title. Supports placeholders.")
            .setRequired(true)
        )
        .addStringOption(o =>
          o.setName("description")
            .setDescription("Embed description. Supports placeholders.")
            .setRequired(true)
        )
        .addStringOption(o =>
          o.setName("color")
            .setDescription("Embed color hex (e.g. #5865F2)")
            .setRequired(false)
        )
        .addStringOption(o =>
          o.setName("image")
            .setDescription("Image URL shown in embed (or 'avatar' to use member's avatar)")
            .setRequired(false)
        )
    )
    .addSubcommand(sc =>
      sc.setName("test")
        .setDescription("Send a test welcome or leave message right now")
        .addStringOption(o =>
          o.setName("type")
            .setDescription("Which message to test")
            .setRequired(true)
            .addChoices(
              { name: "Welcome", value: "welcome" },
              { name: "Leave", value: "leave" }
            )
        )
    )
    .addSubcommand(sc =>
      sc.setName("disable")
        .setDescription("Disable welcome or leave messages")
        .addStringOption(o =>
          o.setName("type")
            .setDescription("Which message to disable")
            .setRequired(true)
            .addChoices(
              { name: "Welcome", value: "welcome" },
              { name: "Leave", value: "leave" },
              { name: "Both", value: "both" }
            )
        )
    )
    .addSubcommand(sc =>
      sc.setName("view")
        .setDescription("View current welcome/leave configuration")
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });
    const sub = interaction.options.getSubcommand();

    if (sub === "set-channel") {
      const channel = interaction.options.getChannel("channel", true);
      await upsertSettings(interaction.guild.id, { welcomeChannelId: channel.id });
      await interaction.editReply(`✅ Welcome/leave messages will be sent to <#${channel.id}>.`);
    }

    else if (sub === "set-message") {
      const type = interaction.options.getString("type", true);
      const message = interaction.options.getString("message", true);

      if (type === "welcome") {
        await upsertSettings(interaction.guild.id, { welcomeMessage: message, welcomeEmbedConfig: null });
        await interaction.editReply(`✅ Welcome message set!\n\nPreview: ${fillPlaceholders(message, interaction.user.username, interaction.user.toString(), interaction.guild.name, interaction.guild.memberCount)}\n\n${PLACEHOLDERS}`);
      } else {
        await upsertSettings(interaction.guild.id, { leaveMessage: message, leaveEmbedConfig: null });
        await interaction.editReply(`✅ Leave message set!\n\nPreview: ${fillPlaceholders(message, interaction.user.username, interaction.user.toString(), interaction.guild.name, interaction.guild.memberCount)}\n\n${PLACEHOLDERS}`);
      }
    }

    else if (sub === "set-embed") {
      const type = interaction.options.getString("type", true);
      const title = interaction.options.getString("title", true);
      const description = interaction.options.getString("description", true);
      const color = interaction.options.getString("color") ?? "#5865f2";
      const image = interaction.options.getString("image");

      const embedConfig = JSON.stringify({ title, description, color, image });

      if (type === "welcome") {
        await upsertSettings(interaction.guild.id, { welcomeMessage: null, welcomeEmbedConfig: embedConfig });
      } else {
        await upsertSettings(interaction.guild.id, { leaveMessage: null, leaveEmbedConfig: embedConfig });
      }

      const preview = new EmbedBuilder()
        .setTitle(fillPlaceholders(title, interaction.user.username, interaction.user.toString(), interaction.guild.name, interaction.guild.memberCount))
        .setDescription(fillPlaceholders(description, interaction.user.username, interaction.user.toString(), interaction.guild.name, interaction.guild.memberCount))
        .setColor(parseInt(color.replace("#", ""), 16) as number)
        .setFooter({ text: "Preview — this is how it will look" });

      if (image && image !== "avatar") preview.setImage(image);
      else if (image === "avatar") preview.setThumbnail(interaction.user.displayAvatarURL());

      await interaction.editReply({ content: `✅ ${type === "welcome" ? "Welcome" : "Leave"} embed configured! Here's a preview:`, embeds: [preview] });
    }

    else if (sub === "test") {
      const type = interaction.options.getString("type", true);
      const settings = await getSettings(interaction.guild.id);

      if (!settings?.welcomeChannelId) {
        await interaction.editReply("No welcome channel set. Use `/welcome set-channel` first.");
        return;
      }

      const channel = await interaction.guild.channels.fetch(settings.welcomeChannelId).catch(() => null) as TextChannel | null;
      if (!channel) {
        await interaction.editReply("Welcome channel not found. Please reconfigure with `/welcome set-channel`.");
        return;
      }

      const memberUser = interaction.member instanceof GuildMember ? interaction.member.user : interaction.user;
      await sendWelcomeOrLeave(channel, type as "welcome" | "leave", memberUser, interaction.guild, true);
      await interaction.editReply(`✅ Test ${type} message sent to <#${channel.id}>!`);
    }

    else if (sub === "disable") {
      const type = interaction.options.getString("type", true);
      if (type === "welcome" || type === "both") {
        await upsertSettings(interaction.guild.id, { welcomeMessage: null, welcomeEmbedConfig: null });
      }
      if (type === "leave" || type === "both") {
        await upsertSettings(interaction.guild.id, { leaveMessage: null, leaveEmbedConfig: null });
      }
      await interaction.editReply(`✅ ${type === "both" ? "Welcome and leave messages" : `${type.charAt(0).toUpperCase() + type.slice(1)} message`} disabled.`);
    }

    else if (sub === "view") {
      const settings = await getSettings(interaction.guild.id);
      const embed = new EmbedBuilder()
        .setTitle("👋 Welcome / Leave Configuration")
        .setColor(0x5865f2)
        .addFields(
          { name: "Channel", value: settings?.welcomeChannelId ? `<#${settings.welcomeChannelId}>` : "Not set", inline: true },
          { name: "Welcome Message", value: settings?.welcomeMessage ? `\`${settings.welcomeMessage.slice(0, 80)}\`` : (settings?.welcomeEmbedConfig ? "Rich embed configured" : "Not set"), inline: false },
          { name: "Leave Message", value: settings?.leaveMessage ? `\`${settings.leaveMessage.slice(0, 80)}\`` : (settings?.leaveEmbedConfig ? "Rich embed configured" : "Not set"), inline: false },
        );
      await interaction.editReply({ embeds: [embed] });
    }
  },
};

async function upsertSettings(guildId: string, updates: Record<string, any>) {
  await db.insert(guildSettingsTable).values({
    guildId,
    ...updates,
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: guildSettingsTable.guildId,
    set: { ...updates, updatedAt: new Date() },
  });
}

async function getSettings(guildId: string) {
  const rows = await db.select().from(guildSettingsTable).where(eq(guildSettingsTable.guildId, guildId));
  return rows[0] ?? null;
}

export function fillPlaceholders(
  text: string,
  username: string,
  userMention: string,
  serverName: string,
  memberCount: number
): string {
  return text
    .replace(/\{user\}/g, userMention)
    .replace(/\{username\}/g, username)
    .replace(/\{server\}/g, serverName)
    .replace(/\{membercount\}/g, String(memberCount));
}

export async function sendWelcomeOrLeave(
  channel: TextChannel,
  type: "welcome" | "leave",
  user: any,
  guild: any,
  isTest = false
) {
  const settings = await getSettings(guild.id);
  if (!settings) return;

  const embedConfigStr = type === "welcome" ? settings.welcomeEmbedConfig : settings.leaveEmbedConfig;
  const plainMessage = type === "welcome" ? settings.welcomeMessage : settings.leaveMessage;

  const testNote = isTest ? "\n\n*This is a test message.*" : "";

  if (embedConfigStr) {
    try {
      const cfg = JSON.parse(embedConfigStr);
      const colorNum = parseInt((cfg.color ?? "#5865f2").replace("#", ""), 16);
      const embed = new EmbedBuilder()
        .setColor(colorNum as number)
        .setTitle(fillPlaceholders(cfg.title, user.username, `<@${user.id}>`, guild.name, guild.memberCount))
        .setDescription(fillPlaceholders(cfg.description, user.username, `<@${user.id}>`, guild.name, guild.memberCount) + testNote)
        .setTimestamp();

      if (cfg.image === "avatar") embed.setThumbnail(user.displayAvatarURL?.() ?? null);
      else if (cfg.image) embed.setImage(cfg.image);

      await channel.send({ embeds: [embed] });
    } catch {}
  } else if (plainMessage) {
    const text = fillPlaceholders(plainMessage, user.username, `<@${user.id}>`, guild.name, guild.memberCount) + testNote;
    await channel.send(text);
  }
}
