import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  ChannelType,
  type CategoryChannel,
} from "discord.js";
import type { Command } from "../client";
import { logger } from "../../lib/logger";

export const createCategory: Command = {
  data: new SlashCommandBuilder()
    .setName("create-category")
    .setDescription("Create a category with numbered channels")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addStringOption(o => o.setName("name").setDescription("Category name").setRequired(true))
    .addIntegerOption(o => o.setName("start").setDescription("Start number").setRequired(true).setMinValue(1))
    .addIntegerOption(o => o.setName("end").setDescription("End number").setRequired(true).setMinValue(1))
    .addStringOption(o => o.setName("prefix").setDescription("Prefix before number (e.g. 'ticket-')").setRequired(false))
    .addStringOption(o => o.setName("suffix").setDescription("Suffix after number (e.g. '-chat')").setRequired(false))
    .addStringOption(o => o.setName("type").setDescription("Channel type").setRequired(false)
      .addChoices({ name: "Text", value: "text" }, { name: "Voice", value: "voice" })),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });

    const name = interaction.options.getString("name", true);
    const start = interaction.options.getInteger("start", true);
    const end = interaction.options.getInteger("end", true);
    const prefix = interaction.options.getString("prefix") ?? "";
    const suffix = interaction.options.getString("suffix") ?? "";
    const type = interaction.options.getString("type") ?? "text";
    const channelType = type === "voice" ? ChannelType.GuildVoice : ChannelType.GuildText;

    if (end < start) {
      await interaction.editReply("End number must be greater than or equal to start number.");
      return;
    }
    const count = end - start + 1;
    if (count > 50) {
      await interaction.editReply("Maximum 50 channels per category.");
      return;
    }

    try {
      const category = await interaction.guild.channels.create({
        name,
        type: ChannelType.GuildCategory,
      });

      const created: string[] = [];
      for (let i = start; i <= end; i++) {
        const channelName = `${prefix}${i}${suffix}`;
        await interaction.guild.channels.create({
          name: channelName,
          type: channelType,
          parent: category.id,
          permissionOverwrites: category.permissionOverwrites.cache.map(perm => ({
            id: perm.id,
            allow: perm.allow,
            deny: perm.deny,
          })),
        });
        created.push(channelName);
      }

      await interaction.editReply(
        `✅ Created category **${name}** with ${created.length} channels (${prefix}${start}${suffix} → ${prefix}${end}${suffix}).`
      );
    } catch (err) {
      logger.error({ err }, "Error creating category");
      await interaction.editReply("Failed to create category. Check bot permissions.");
    }
  },
};

export const deleteCategory: Command = {
  data: new SlashCommandBuilder()
    .setName("delete-category")
    .setDescription("Delete a category and all its channels")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addStringOption(o => o.setName("category").setDescription("Category name or ID").setRequired(true)),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });

    const input = interaction.options.getString("category", true);
    const category = interaction.guild.channels.cache.find(
      c => c.type === ChannelType.GuildCategory && (c.id === input || c.name.toLowerCase() === input.toLowerCase())
    ) as CategoryChannel | undefined;

    if (!category) {
      await interaction.editReply("Category not found.");
      return;
    }

    try {
      const children = category.children.cache;
      let deleted = 0;
      for (const [, channel] of children) {
        await channel.delete(`Deleted by ${interaction.user.tag} via /delete-category`);
        deleted++;
      }
      await category.delete(`Deleted by ${interaction.user.tag} via /delete-category`);
      await interaction.editReply(`✅ Deleted category **${category.name}** and ${deleted} channels.`);
    } catch (err) {
      logger.error({ err }, "Error deleting category");
      await interaction.editReply("Failed to delete category. Check bot permissions.");
    }
  },
};

export const syncCategory: Command = {
  data: new SlashCommandBuilder()
    .setName("sync-category")
    .setDescription("Sync all channels in a category to the category's permissions")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addStringOption(o => o.setName("category").setDescription("Category name or ID").setRequired(true)),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });

    const input = interaction.options.getString("category", true);
    const category = interaction.guild.channels.cache.find(
      c => c.type === ChannelType.GuildCategory && (c.id === input || c.name.toLowerCase() === input.toLowerCase())
    ) as CategoryChannel | undefined;

    if (!category) {
      await interaction.editReply("Category not found.");
      return;
    }

    try {
      const children = category.children.cache;
      let synced = 0;
      for (const [, channel] of children) {
        await channel.lockPermissions();
        synced++;
      }
      await interaction.editReply(`✅ Synced permissions for ${synced} channels in **${category.name}**.`);
    } catch (err) {
      logger.error({ err }, "Error syncing category permissions");
      await interaction.editReply("Failed to sync permissions. Check bot permissions.");
    }
  },
};

export const cloneCategory: Command = {
  data: new SlashCommandBuilder()
    .setName("clone-category")
    .setDescription("Clone a category and all its channels")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addStringOption(o => o.setName("category").setDescription("Category name or ID").setRequired(true))
    .addStringOption(o => o.setName("newname").setDescription("New category name (optional)").setRequired(false)),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });

    const input = interaction.options.getString("category", true);
    const newName = interaction.options.getString("newname");
    const category = interaction.guild.channels.cache.find(
      c => c.type === ChannelType.GuildCategory && (c.id === input || c.name.toLowerCase() === input.toLowerCase())
    ) as CategoryChannel | undefined;

    if (!category) {
      await interaction.editReply("Category not found.");
      return;
    }

    try {
      const newCategory = await category.clone({ name: newName ?? `${category.name} (clone)` });
      const children = category.children.cache;
      let cloned = 0;
      for (const [, channel] of children) {
        await channel.clone({ parent: newCategory.id });
        cloned++;
      }
      await interaction.editReply(`✅ Cloned **${category.name}** → **${newCategory.name}** with ${cloned} channels.`);
    } catch (err) {
      logger.error({ err }, "Error cloning category");
      await interaction.editReply("Failed to clone category. Check bot permissions.");
    }
  },
};

export const lockdown: Command = {
  data: new SlashCommandBuilder()
    .setName("lockdown")
    .setDescription("Deny Send Messages for @everyone in all channels of a category")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addStringOption(o => o.setName("category").setDescription("Category name or ID").setRequired(true))
    .addStringOption(o => o.setName("reason").setDescription("Reason for lockdown").setRequired(false)),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });

    const input = interaction.options.getString("category", true);
    const reason = interaction.options.getString("reason") ?? "Lockdown initiated";
    const category = interaction.guild.channels.cache.find(
      c => c.type === ChannelType.GuildCategory && (c.id === input || c.name.toLowerCase() === input.toLowerCase())
    ) as CategoryChannel | undefined;

    if (!category) {
      await interaction.editReply("Category not found.");
      return;
    }

    const everyoneRole = interaction.guild.roles.everyone;
    try {
      const children = category.children.cache;
      let locked = 0;
      for (const [, channel] of children) {
        if (channel.type === ChannelType.GuildText) {
          await channel.permissionOverwrites.edit(everyoneRole, { SendMessages: false }, { reason });
          locked++;
        }
      }
      await interaction.editReply(`🔒 Locked ${locked} channels in **${category.name}**. Reason: ${reason}`);
    } catch (err) {
      logger.error({ err }, "Error locking category");
      await interaction.editReply("Failed to lockdown. Check bot permissions.");
    }
  },
};

export const unlock: Command = {
  data: new SlashCommandBuilder()
    .setName("unlock")
    .setDescription("Restore Send Messages for @everyone in all channels of a category")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addStringOption(o => o.setName("category").setDescription("Category name or ID").setRequired(true)),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });

    const input = interaction.options.getString("category", true);
    const category = interaction.guild.channels.cache.find(
      c => c.type === ChannelType.GuildCategory && (c.id === input || c.name.toLowerCase() === input.toLowerCase())
    ) as CategoryChannel | undefined;

    if (!category) {
      await interaction.editReply("Category not found.");
      return;
    }

    const everyoneRole = interaction.guild.roles.everyone;
    try {
      const children = category.children.cache;
      let unlocked = 0;
      for (const [, channel] of children) {
        if (channel.type === ChannelType.GuildText) {
          await channel.permissionOverwrites.edit(everyoneRole, { SendMessages: null });
          unlocked++;
        }
      }
      await interaction.editReply(`🔓 Unlocked ${unlocked} channels in **${category.name}**.`);
    } catch (err) {
      logger.error({ err }, "Error unlocking category");
      await interaction.editReply("Failed to unlock. Check bot permissions.");
    }
  },
};

export const slowmodeCategory: Command = {
  data: new SlashCommandBuilder()
    .setName("slowmode-category")
    .setDescription("Set slowmode on all text channels in a category")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addStringOption(o => o.setName("category").setDescription("Category name or ID").setRequired(true))
    .addIntegerOption(o => o.setName("seconds").setDescription("Slowmode seconds (0 to disable)").setRequired(true).setMinValue(0).setMaxValue(21600)),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });

    const input = interaction.options.getString("category", true);
    const seconds = interaction.options.getInteger("seconds", true);
    const category = interaction.guild.channels.cache.find(
      c => c.type === ChannelType.GuildCategory && (c.id === input || c.name.toLowerCase() === input.toLowerCase())
    ) as CategoryChannel | undefined;

    if (!category) {
      await interaction.editReply("Category not found.");
      return;
    }

    try {
      const children = category.children.cache;
      let count = 0;
      for (const [, channel] of children) {
        if (channel.type === ChannelType.GuildText) {
          await channel.setRateLimitPerUser(seconds);
          count++;
        }
      }
      const msg = seconds === 0 ? "disabled slowmode on" : `set ${seconds}s slowmode on`;
      await interaction.editReply(`✅ Successfully ${msg} ${count} channels in **${category.name}**.`);
    } catch (err) {
      logger.error({ err }, "Error setting slowmode");
      await interaction.editReply("Failed to set slowmode. Check bot permissions.");
    }
  },
};
