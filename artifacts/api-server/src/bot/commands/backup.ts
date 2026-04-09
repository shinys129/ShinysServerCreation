import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  ChannelType,
  AttachmentBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} from "discord.js";
import type { Command } from "../client";
import { logger } from "../../lib/logger";

interface BackupChannel {
  id: string;
  name: string;
  type: number;
  position: number;
  topic?: string | null;
  nsfw?: boolean;
  rateLimitPerUser?: number;
  permissionOverwrites?: Array<{ id: string; type: number; allow: string; deny: string }>;
}

interface BackupCategory {
  id: string;
  name: string;
  position: number;
  permissionOverwrites?: Array<{ id: string; type: number; allow: string; deny: string }>;
  channels: BackupChannel[];
}

interface BackupRole {
  id: string;
  name: string;
  color: string;
  hoist: boolean;
  mentionable: boolean;
  position: number;
  permissions: string;
}

interface BackupData {
  version: string;
  guildName: string;
  guildId: string;
  backedUpAt: string;
  categories: BackupCategory[];
  standaloneChannels: BackupChannel[];
  roles: BackupRole[];
}

export const backup: Command = {
  data: new SlashCommandBuilder()
    .setName("backup")
    .setDescription("Backup or restore the server structure (categories, channels, roles)")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(sc =>
      sc.setName("create")
        .setDescription("Export server structure to a JSON backup file")
    )
    .addSubcommand(sc =>
      sc.setName("restore")
        .setDescription("Restore server structure from a backup JSON file (sends a safety prompt first)")
        .addAttachmentOption(o => o.setName("file").setDescription("The backup .json file").setRequired(true))
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();

    if (sub === "create") {
      await interaction.deferReply({ ephemeral: true });

      try {
        const channels = await interaction.guild.channels.fetch();
        const roles = await interaction.guild.roles.fetch();

        const categories: BackupCategory[] = [];
        for (const [, channel] of channels) {
          if (channel?.type !== ChannelType.GuildCategory) continue;
          const cat = channel as import("discord.js").CategoryChannel;
          const children: BackupChannel[] = [];
          for (const [, child] of cat.children.cache) {
            children.push({
              id: child.id,
              name: child.name,
              type: child.type,
              position: child.position,
              topic: (child as any).topic ?? null,
              nsfw: (child as any).nsfw ?? false,
              rateLimitPerUser: (child as any).rateLimitPerUser ?? 0,
              permissionOverwrites: (child as import("discord.js").TextChannel).permissionOverwrites.cache.map(p => ({
                id: p.id,
                type: p.type,
                allow: p.allow.bitfield.toString(),
                deny: p.deny.bitfield.toString(),
              })),
            });
          }
          categories.push({
            id: channel.id,
            name: channel.name,
            position: channel.position,
            permissionOverwrites: channel.permissionOverwrites.cache.map(p => ({
              id: p.id,
              type: p.type,
              allow: p.allow.bitfield.toString(),
              deny: p.deny.bitfield.toString(),
            })),
            channels: children,
          });
        }

        const standaloneChannels: BackupChannel[] = [];
        for (const [, channel] of channels) {
          if (!channel || channel.type === ChannelType.GuildCategory) continue;
          if ((channel as import("discord.js").GuildChannel).parentId) continue;
          standaloneChannels.push({
            id: channel.id,
            name: channel.name,
            type: channel.type,
            position: channel.position,
          });
        }

        const roleData: BackupRole[] = [];
        for (const [, role] of roles) {
          if (role.managed || role.name === "@everyone") continue;
          roleData.push({
            id: role.id,
            name: role.name,
            color: role.hexColor,
            hoist: role.hoist,
            mentionable: role.mentionable,
            position: role.position,
            permissions: role.permissions.bitfield.toString(),
          });
        }

        const backupData: BackupData = {
          version: "1.0",
          guildName: interaction.guild.name,
          guildId: interaction.guild.id,
          backedUpAt: new Date().toISOString(),
          categories,
          standaloneChannels,
          roles: roleData,
        };

        const json = JSON.stringify(backupData, null, 2);
        const buffer = Buffer.from(json, "utf8");
        const attachment = new AttachmentBuilder(buffer, {
          name: `backup-${interaction.guild.name.replace(/[^a-z0-9]/gi, "-")}-${Date.now()}.json`,
        });

        await interaction.editReply({
          content: `✅ Backup created — **${categories.length}** categories, **${standaloneChannels.length}** standalone channels, **${roleData.length}** roles.\n⚠️ To restore, use \`/backup restore\` and upload this file.`,
          files: [attachment],
        });
      } catch (err) {
        logger.error({ err }, "Error creating backup");
        await interaction.editReply("Failed to create backup. Make sure I have the required permissions.");
      }
    }

    if (sub === "restore") {
      await interaction.deferReply({ ephemeral: true });

      const attachment = interaction.options.getAttachment("file", true);
      if (!attachment.name.endsWith(".json")) {
        await interaction.editReply("Please upload a valid `.json` backup file.");
        return;
      }

      try {
        const response = await fetch(attachment.url);
        if (!response.ok) {
          await interaction.editReply("Failed to download the backup file.");
          return;
        }

        const raw = await response.text();
        const data = JSON.parse(raw) as BackupData;

        if (!data.version || !data.categories || !data.roles) {
          await interaction.editReply("Invalid backup file format.");
          return;
        }

        const embed = new EmbedBuilder()
          .setTitle("⚠️ Backup Restore — Confirmation Required")
          .setColor(0xfee75c)
          .setDescription(
            `You are about to restore from a backup of **${data.guildName}** (created <t:${Math.floor(new Date(data.backedUpAt).getTime() / 1000)}:R>).\n\n` +
            `**This will create:**\n` +
            `• ${data.roles.length} roles\n` +
            `• ${data.categories.length} categories\n` +
            `• ${data.categories.reduce((s, c) => s + c.channels.length, 0) + data.standaloneChannels.length} channels\n\n` +
            `**Note:** Existing channels and roles are NOT deleted. Restore only adds missing structure.\n\n` +
            `Click **Confirm** within 60 seconds to proceed, or **Cancel** to abort.`
          );

        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId("backup_restore_confirm").setLabel("Confirm Restore").setStyle(ButtonStyle.Danger).setEmoji("✅"),
          new ButtonBuilder().setCustomId("backup_restore_cancel").setLabel("Cancel").setStyle(ButtonStyle.Secondary).setEmoji("❌"),
        );

        await interaction.editReply({ embeds: [embed], components: [row] });

        const reply = await interaction.fetchReply();
        const buttonInteraction = await reply.awaitMessageComponent({
          filter: c => c.user.id === interaction.user.id && ["backup_restore_confirm", "backup_restore_cancel"].includes(c.customId),
          time: 60_000,
          componentType: ComponentType.Button,
        }).catch(() => null);

        if (!buttonInteraction || buttonInteraction.customId === "backup_restore_cancel") {
          await interaction.editReply({ content: "Restore cancelled.", embeds: [], components: [] });
          if (buttonInteraction) await buttonInteraction.deferUpdate().catch(() => {});
          return;
        }
        await buttonInteraction.deferUpdate();

        await interaction.editReply({ content: "⏳ Restoring server structure…", embeds: [], components: [] });

        let createdRoles = 0;
        let createdCategories = 0;
        let createdChannels = 0;

        for (const roleData of data.roles.sort((a, b) => a.position - b.position)) {
          const exists = interaction.guild!.roles.cache.find(r => r.name === roleData.name);
          if (!exists) {
            await interaction.guild!.roles.create({
              name: roleData.name,
              color: roleData.color as import("discord.js").ColorResolvable,
              hoist: roleData.hoist,
              mentionable: roleData.mentionable,
              reason: "Backup restore",
            }).catch(() => null);
            createdRoles++;
          }
        }

        for (const cat of data.categories) {
          const existing = interaction.guild!.channels.cache.find(c => c.name === cat.name && c.type === ChannelType.GuildCategory);
          const category = existing as import("discord.js").CategoryChannel | undefined ??
            await interaction.guild!.channels.create({
              name: cat.name,
              type: ChannelType.GuildCategory,
              reason: "Backup restore",
            }).catch(() => null) as import("discord.js").CategoryChannel | null;

          if (!existing) createdCategories++;

          if (category) {
            for (const ch of cat.channels) {
              const chExists = interaction.guild!.channels.cache.find(c => c.name === ch.name && (c as import("discord.js").GuildChannel).parentId === category.id);
              if (!chExists) {
                const safeType = [ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildAnnouncement].includes(ch.type as ChannelType)
                  ? ch.type as ChannelType.GuildText | ChannelType.GuildVoice | ChannelType.GuildAnnouncement
                  : ChannelType.GuildText;
                await interaction.guild!.channels.create({
                  name: ch.name,
                  type: safeType,
                  parent: category.id,
                  reason: "Backup restore",
                }).catch(() => null);
                createdChannels++;
              }
            }
          }
        }

        for (const ch of data.standaloneChannels) {
          const chExists = interaction.guild!.channels.cache.find(c => c.name === ch.name && !("parentId" in c && (c as any).parentId));
          if (!chExists) {
            const safeType = [ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildAnnouncement].includes(ch.type as ChannelType)
              ? ch.type as ChannelType.GuildText | ChannelType.GuildVoice | ChannelType.GuildAnnouncement
              : ChannelType.GuildText;
            await interaction.guild!.channels.create({
              name: ch.name,
              type: safeType,
              reason: "Backup restore",
            }).catch(() => null);
            createdChannels++;
          }
        }

        await interaction.editReply(
          `✅ Restore complete!\n• ${createdRoles} roles created\n• ${createdCategories} categories created\n• ${createdChannels} channels created`
        );
      } catch (err) {
        logger.error({ err }, "Error restoring backup");
        await interaction.editReply("Failed to restore backup. Check that the file is a valid backup JSON.");
      }
    }
  },
};
