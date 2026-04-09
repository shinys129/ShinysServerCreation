import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  type TextChannel,
  type GuildChannel,
} from "discord.js";
import type { Command } from "../client";
import { logger } from "../../lib/logger";

function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return str.slice(0, max - 3) + "...";
}

export const serverHealth: Command = {
  data: new SlashCommandBuilder()
    .setName("server-health")
    .setDescription("Scan the server for common issues and problems")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: false });

    try {
      await interaction.guild.members.fetch();
      const channels = await interaction.guild.channels.fetch();
      const invites = await interaction.guild.invites.fetch();

      const now = Date.now();
      const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

      const deadChannels: string[] = [];
      const noTopicChannels: string[] = [];
      const permHoles: string[] = [];

      for (const [, channel] of channels) {
        if (!channel) continue;
        if (channel.type !== ChannelType.GuildText) continue;
        const textChannel = channel as TextChannel;

        const noTopic = !textChannel.topic || textChannel.topic.trim() === "";
        if (noTopic) noTopicChannels.push(`<#${channel.id}>`);

        const everyonePerms = textChannel.permissionOverwrites.cache.get(interaction.guild!.roles.everyone.id);
        if (everyonePerms) {
          const allowsManage = everyonePerms.allow.has("ManageMessages");
          const allowsView = everyonePerms.allow.has("ViewChannel");
          const parent = textChannel.parent;
          if (parent) {
            const parentEveryone = parent.permissionOverwrites.cache.get(interaction.guild!.roles.everyone.id);
            if (parentEveryone) {
              const parentDeniesView = parentEveryone.deny.has("ViewChannel");
              if ((allowsManage || allowsView) && parentDeniesView) {
                permHoles.push(`<#${channel.id}> — @everyone has ${allowsManage ? "ManageMessages" : ""}${allowsManage && allowsView ? " + " : ""}${allowsView ? "ViewChannel" : ""}`);
              }
            }
          }
          if (allowsManage) {
            permHoles.push(`<#${channel.id}> — @everyone has ManageMessages`);
          }
        }

        try {
          const messages = await textChannel.messages.fetch({ limit: 1 });
          if (messages.size === 0 || (messages.first() && messages.first()!.createdTimestamp < thirtyDaysAgo)) {
            const lastActivity = messages.first()
              ? `Last: <t:${Math.floor(messages.first()!.createdTimestamp / 1000)}:R>`
              : "Never used";
            deadChannels.push(`<#${channel.id}> (${lastActivity})`);
          }
        } catch {
          deadChannels.push(`<#${channel.id}> (Cannot read messages)`);
        }
      }

      const infiniteInvites = invites.filter(inv => inv.maxAge === 0 && inv.maxUses === 0);
      const infiniteInviteList = infiniteInvites.map(inv =>
        `\`${inv.code}\` — by ${inv.inviter?.tag ?? "Unknown"} (${inv.uses ?? 0} uses)`
      );

      const uniquePermHoles = [...new Set(permHoles)];

      const embed = new EmbedBuilder()
        .setTitle(`🏥 Server Health Report — ${interaction.guild.name}`)
        .setColor(0x5865f2)
        .setTimestamp()
        .setFooter({ text: "Discord Utility Bot — Server Health Scanner" });

      embed.addFields({
        name: `💀 Dead Channels (${deadChannels.length})`,
        value: deadChannels.length > 0
          ? truncate(deadChannels.slice(0, 10).join("\n"), 1024)
          : "✅ None found",
        inline: false,
      });

      embed.addFields({
        name: `♾️ Infinite Invites (${infiniteInviteList.length})`,
        value: infiniteInviteList.length > 0
          ? truncate(infiniteInviteList.slice(0, 10).join("\n"), 1024)
          : "✅ None found",
        inline: false,
      });

      embed.addFields({
        name: `⚠️ Permission Holes (${uniquePermHoles.length})`,
        value: uniquePermHoles.length > 0
          ? truncate(uniquePermHoles.slice(0, 10).join("\n"), 1024)
          : "✅ None found",
        inline: false,
      });

      embed.addFields({
        name: `📝 Channels Missing Topics (${noTopicChannels.length})`,
        value: noTopicChannels.length > 0
          ? truncate(noTopicChannels.slice(0, 15).join(", "), 1024)
          : "✅ All channels have topics",
        inline: false,
      });

      const totalIssues = deadChannels.length + infiniteInviteList.length + uniquePermHoles.length + noTopicChannels.length;
      embed.setDescription(
        totalIssues === 0
          ? "✅ **Your server looks great! No issues found.**"
          : `⚠️ **Found ${totalIssues} issue${totalIssues === 1 ? "" : "s"} that need attention.**`
      );

      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      logger.error({ err }, "Error running server health scan");
      await interaction.editReply("Failed to run server health scan. Ensure I have the required permissions.");
    }
  },
};

export const serverStats: Command = {
  data: new SlashCommandBuilder()
    .setName("stats")
    .setDescription("View server statistics"),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply();

    try {
      await interaction.guild.members.fetch();
      const members = interaction.guild.members.cache;
      const humans = members.filter(m => !m.user.bot).size;
      const bots = members.filter(m => m.user.bot).size;
      const online = members.filter(m => m.presence?.status === "online").size;
      const channels = interaction.guild.channels.cache;
      const textChannels = channels.filter(c => c.type === ChannelType.GuildText).size;
      const voiceChannels = channels.filter(c => c.type === ChannelType.GuildVoice).size;
      const categories = channels.filter(c => c.type === ChannelType.GuildCategory).size;
      const roles = interaction.guild.roles.cache.size;
      const emojis = interaction.guild.emojis.cache.size;

      const embed = new EmbedBuilder()
        .setTitle(`📊 ${interaction.guild.name} — Server Stats`)
        .setThumbnail(interaction.guild.iconURL() ?? null)
        .setColor(0x57f287)
        .setTimestamp()
        .addFields(
          { name: "👥 Members", value: `**${interaction.guild.memberCount}** total\n${humans} humans • ${bots} bots\n${online} online`, inline: true },
          { name: "📁 Channels", value: `${categories} categories\n${textChannels} text • ${voiceChannels} voice`, inline: true },
          { name: "🎭 Roles", value: `${roles} roles`, inline: true },
          { name: "😀 Emojis", value: `${emojis} emojis`, inline: true },
          { name: "🆔 Server ID", value: interaction.guild.id, inline: true },
          { name: "📅 Created", value: `<t:${Math.floor(interaction.guild.createdTimestamp / 1000)}:D>`, inline: true }
        );

      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      logger.error({ err }, "Error fetching server stats");
      await interaction.editReply("Failed to fetch server stats.");
    }
  },
};
