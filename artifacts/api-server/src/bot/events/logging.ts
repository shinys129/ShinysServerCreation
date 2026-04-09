import {
  type Client,
  Events,
  EmbedBuilder,
  type Message,
  type GuildMember,
  type PartialGuildMember,
  type GuildChannel,
  type Invite,
  type VoiceState,
  ChannelType,
  type TextChannel,
} from "discord.js";
import { db } from "@workspace/db";
import { guildSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "../../lib/logger";
import { sendWelcomeOrLeave } from "../commands/welcome";

async function getLogChannel(client: Client, guildId: string): Promise<TextChannel | null> {
  try {
    const settings = await db.select().from(guildSettingsTable).where(eq(guildSettingsTable.guildId, guildId));
    const channelId = settings[0]?.logChannelId;
    if (!channelId) return null;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return null;
    const channel = await guild.channels.fetch(channelId);
    if (!channel || channel.type !== ChannelType.GuildText) return null;
    return channel as TextChannel;
  } catch {
    return null;
  }
}

export function registerLoggingEvents(client: Client) {
  client.on(Events.MessageDelete, async (message) => {
    if (!message.guild || message.author?.bot) return;
    const logChannel = await getLogChannel(client, message.guild.id);
    if (!logChannel) return;
    const embed = new EmbedBuilder()
      .setTitle("🗑️ Message Deleted")
      .setColor(0xed4245)
      .addFields(
        { name: "Author", value: message.author ? `${message.author.tag} (<@${message.author.id}>)` : "Unknown", inline: true },
        { name: "Channel", value: `<#${message.channelId}>`, inline: true },
        { name: "Content", value: message.content?.slice(0, 1024) || "*No text content*", inline: false }
      )
      .setTimestamp();
    await logChannel.send({ embeds: [embed] }).catch(() => {});
  });

  client.on(Events.MessageUpdate, async (oldMessage, newMessage) => {
    if (!newMessage.guild || newMessage.author?.bot) return;
    if (oldMessage.content === newMessage.content) return;
    const logChannel = await getLogChannel(client, newMessage.guild.id);
    if (!logChannel) return;
    const embed = new EmbedBuilder()
      .setTitle("✏️ Message Edited")
      .setColor(0xfee75c)
      .setURL(newMessage.url)
      .addFields(
        { name: "Author", value: `${newMessage.author?.tag} (<@${newMessage.author?.id}>)`, inline: true },
        { name: "Channel", value: `<#${newMessage.channelId}>`, inline: true },
        { name: "Before", value: oldMessage.content?.slice(0, 512) || "*Unknown*", inline: false },
        { name: "After", value: newMessage.content?.slice(0, 512) || "*Unknown*", inline: false }
      )
      .setTimestamp();
    await logChannel.send({ embeds: [embed] }).catch(() => {});
  });

  client.on(Events.GuildMemberAdd, async (member: GuildMember) => {
    const settings = await db.select().from(guildSettingsTable).where(eq(guildSettingsTable.guildId, member.guild.id));
    const s = settings[0];

    const logChannel = await getLogChannel(client, member.guild.id);
    if (logChannel) {
      const embed = new EmbedBuilder()
        .setTitle("📥 Member Joined")
        .setColor(0x57f287)
        .setThumbnail(member.user.displayAvatarURL())
        .addFields(
          { name: "User", value: `${member.user.tag} (<@${member.id}>)`, inline: true },
          { name: "Account Created", value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
          { name: "Member Count", value: `${member.guild.memberCount}`, inline: true }
        )
        .setTimestamp();
      await logChannel.send({ embeds: [embed] }).catch(() => {});
    }

    if (s?.autoRoleId) {
      try {
        await member.roles.add(s.autoRoleId, "Auto-role on join");
      } catch (err) {
        logger.error({ err, guildId: member.guild.id }, "Failed to assign auto-role");
      }
    }

    if (s?.welcomeChannelId && (s.welcomeMessage || s.welcomeEmbedConfig)) {
      try {
        const welcomeChannel = await member.guild.channels.fetch(s.welcomeChannelId).catch(() => null) as TextChannel | null;
        if (welcomeChannel) {
          await sendWelcomeOrLeave(welcomeChannel, "welcome", member.user, member.guild);
        }
      } catch (err) {
        logger.error({ err }, "Failed to send welcome message");
      }
    }
  });

  client.on(Events.GuildMemberRemove, async (member: GuildMember | PartialGuildMember) => {
    const settings = await db.select().from(guildSettingsTable).where(eq(guildSettingsTable.guildId, member.guild.id));
    const s = settings[0];

    const logChannel = await getLogChannel(client, member.guild.id);
    if (logChannel) {
      const embed = new EmbedBuilder()
        .setTitle("📤 Member Left")
        .setColor(0xed4245)
        .setThumbnail(member.user?.displayAvatarURL() ?? null)
        .addFields(
          { name: "User", value: member.user ? `${member.user.tag} (<@${member.id}>)` : `<@${member.id}>`, inline: true },
          { name: "Joined", value: member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : "Unknown", inline: true }
        )
        .setTimestamp();
      await logChannel.send({ embeds: [embed] }).catch(() => {});
    }

    if (s?.welcomeChannelId && (s.leaveMessage || s.leaveEmbedConfig) && member.user) {
      try {
        const welcomeChannel = await member.guild.channels.fetch(s.welcomeChannelId).catch(() => null) as TextChannel | null;
        if (welcomeChannel) {
          await sendWelcomeOrLeave(welcomeChannel, "leave", member.user, member.guild);
        }
      } catch (err) {
        logger.error({ err }, "Failed to send leave message");
      }
    }
  });

  client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
    const logChannel = await getLogChannel(client, newMember.guild.id);
    if (!logChannel) return;

    if (oldMember.nickname !== newMember.nickname) {
      const embed = new EmbedBuilder()
        .setTitle("📝 Nickname Changed")
        .setColor(0xfee75c)
        .addFields(
          { name: "User", value: `${newMember.user.tag} (<@${newMember.id}>)`, inline: false },
          { name: "Before", value: oldMember.nickname ?? "*None*", inline: true },
          { name: "After", value: newMember.nickname ?? "*None*", inline: true }
        )
        .setTimestamp();
      await logChannel.send({ embeds: [embed] }).catch(() => {});
    }

    const addedRoles = newMember.roles.cache.filter(r => !oldMember.roles.cache.has(r.id));
    const removedRoles = oldMember.roles.cache.filter(r => !newMember.roles.cache.has(r.id));
    if (addedRoles.size > 0 || removedRoles.size > 0) {
      const embed = new EmbedBuilder()
        .setTitle("🎭 Roles Updated")
        .setColor(0x5865f2)
        .addFields(
          { name: "User", value: `${newMember.user.tag} (<@${newMember.id}>)`, inline: false },
          ...(addedRoles.size > 0 ? [{ name: "Added", value: addedRoles.map(r => `<@&${r.id}>`).join(", "), inline: true }] : []),
          ...(removedRoles.size > 0 ? [{ name: "Removed", value: removedRoles.map(r => `<@&${r.id}>`).join(", "), inline: true }] : []),
        )
        .setTimestamp();
      await logChannel.send({ embeds: [embed] }).catch(() => {});
    }
  });

  client.on(Events.ChannelCreate, async (channel: GuildChannel) => {
    if (!channel.guild) return;
    const logChannel = await getLogChannel(client, channel.guild.id);
    if (!logChannel) return;
    const embed = new EmbedBuilder()
      .setTitle("📁 Channel Created")
      .setColor(0x57f287)
      .addFields({ name: "Channel", value: `${channel.name} (<#${channel.id}>)`, inline: true })
      .setTimestamp();
    await logChannel.send({ embeds: [embed] }).catch(() => {});
  });

  client.on(Events.ChannelDelete, async (channel) => {
    if (channel.isDMBased() || !channel.guild) return;
    const logChannel = await getLogChannel(client, channel.guild.id);
    if (!logChannel) return;
    const embed = new EmbedBuilder()
      .setTitle("🗑️ Channel Deleted")
      .setColor(0xed4245)
      .addFields({ name: "Channel", value: channel.name, inline: true })
      .setTimestamp();
    await logChannel.send({ embeds: [embed] }).catch(() => {});
  });

  client.on(Events.GuildBanAdd, async (ban) => {
    const logChannel = await getLogChannel(client, ban.guild.id);
    if (!logChannel) return;
    const embed = new EmbedBuilder()
      .setTitle("🔨 Member Banned")
      .setColor(0xed4245)
      .addFields(
        { name: "User", value: `${ban.user.tag} (<@${ban.user.id}>)`, inline: true },
        { name: "Reason", value: ban.reason ?? "No reason provided", inline: true }
      )
      .setTimestamp();
    await logChannel.send({ embeds: [embed] }).catch(() => {});
  });

  client.on(Events.GuildBanRemove, async (ban) => {
    const logChannel = await getLogChannel(client, ban.guild.id);
    if (!logChannel) return;
    const embed = new EmbedBuilder()
      .setTitle("✅ Member Unbanned")
      .setColor(0x57f287)
      .addFields({ name: "User", value: `${ban.user.tag} (<@${ban.user.id}>)`, inline: true })
      .setTimestamp();
    await logChannel.send({ embeds: [embed] }).catch(() => {});
  });

  client.on(Events.VoiceStateUpdate, async (oldState: VoiceState, newState: VoiceState) => {
    if (!newState.guild) return;
    const logChannel = await getLogChannel(client, newState.guild.id);
    if (!logChannel) return;
    if (!newState.member) return;

    if (!oldState.channel && newState.channel) {
      const embed = new EmbedBuilder()
        .setTitle("🎤 Joined Voice")
        .setColor(0x57f287)
        .addFields(
          { name: "User", value: `${newState.member.user.tag}`, inline: true },
          { name: "Channel", value: `${newState.channel.name}`, inline: true }
        )
        .setTimestamp();
      await logChannel.send({ embeds: [embed] }).catch(() => {});
    } else if (oldState.channel && !newState.channel) {
      const embed = new EmbedBuilder()
        .setTitle("🔇 Left Voice")
        .setColor(0xed4245)
        .addFields(
          { name: "User", value: `${newState.member.user.tag}`, inline: true },
          { name: "Channel", value: `${oldState.channel.name}`, inline: true }
        )
        .setTimestamp();
      await logChannel.send({ embeds: [embed] }).catch(() => {});
    } else if (oldState.channel && newState.channel && oldState.channel.id !== newState.channel.id) {
      const embed = new EmbedBuilder()
        .setTitle("🔀 Moved Voice Channel")
        .setColor(0xfee75c)
        .addFields(
          { name: "User", value: `${newState.member.user.tag}`, inline: true },
          { name: "From", value: oldState.channel.name, inline: true },
          { name: "To", value: newState.channel.name, inline: true }
        )
        .setTimestamp();
      await logChannel.send({ embeds: [embed] }).catch(() => {});
    }
  });
}
