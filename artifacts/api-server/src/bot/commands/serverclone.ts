import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type StringSelectMenuInteraction,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from "discord.js";
import type { Command } from "../client";
import { client } from "../client";
import { logger } from "../../lib/logger";

export const serverClone: Command = {
  data: new SlashCommandBuilder()
    .setName("clone-server")
    .setDescription("Clone the structure from another server the bot is in — choose exactly what to copy")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(o =>
      o.setName("server_id")
        .setDescription("The ID of the server to clone from (the bot must be in that server too)")
        .setRequired(true)
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;

    const sourceId = interaction.options.getString("server_id", true).trim();

    if (sourceId === interaction.guild.id) {
      await interaction.reply({ content: "❌ You can't clone a server into itself.", ephemeral: true });
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    const sourceGuild = client.guilds.cache.get(sourceId);
    if (!sourceGuild) {
      await interaction.editReply(
        `❌ The bot is not in server \`${sourceId}\`, or that ID is invalid.\n\nThe bot must be a member of both servers to clone between them.`
      );
      return;
    }

    try {
      const channels = await sourceGuild.channels.fetch();
      const allRoles = await sourceGuild.roles.fetch();

      const categories: Array<{
        name: string;
        position: number;
        channels: Array<{ name: string; type: number; position: number; topic?: string | null; nsfw?: boolean; rateLimitPerUser?: number; userLimit?: number }>;
      }> = [];

      for (const [, channel] of channels) {
        if (channel?.type !== ChannelType.GuildCategory) continue;
        const cat = channel as import("discord.js").CategoryChannel;
        const children: any[] = [];
        for (const [, child] of cat.children.cache) {
          children.push({
            name: child.name,
            type: child.type,
            position: child.position,
            topic: (child as any).topic ?? null,
            nsfw: (child as any).nsfw ?? false,
            rateLimitPerUser: (child as any).rateLimitPerUser ?? 0,
            userLimit: (child as any).userLimit ?? undefined,
          });
        }
        categories.push({ name: channel.name, position: channel.position, channels: children.sort((a, b) => a.position - b.position) });
      }
      categories.sort((a, b) => a.position - b.position);

      const standaloneChannels: any[] = [];
      for (const [, channel] of channels) {
        if (!channel || channel.type === ChannelType.GuildCategory) continue;
        if ((channel as any).parentId) continue;
        standaloneChannels.push({ name: channel.name, type: channel.type, position: channel.position });
      }

      const roleData: Array<{ name: string; color: string; hoist: boolean; mentionable: boolean; position: number }> = [];
      for (const [, role] of allRoles) {
        if (role.managed || role.name === "@everyone") continue;
        roleData.push({ name: role.name, color: role.hexColor, hoist: role.hoist, mentionable: role.mentionable, position: role.position });
      }
      roleData.sort((a, b) => a.position - b.position);

      const totalChannels = categories.reduce((s, c) => s + c.channels.length, 0) + standaloneChannels.length;

      // ── Step 1: Scope selection ───────────────────────────────────────────
      const scopeOptions = [
        new StringSelectMenuOptionBuilder()
          .setLabel("Channels & Categories")
          .setDescription(`${categories.length} categories · ${totalChannels} channels`)
          .setValue("channels")
          .setEmoji("📋"),
      ];

      if (roleData.length > 0) {
        scopeOptions.push(
          new StringSelectMenuOptionBuilder()
            .setLabel("All Roles")
            .setDescription(`All ${roleData.length} roles from ${sourceGuild.name}`)
            .setValue("all_roles")
            .setEmoji("🎭"),
        );
        if (roleData.length <= 25) {
          scopeOptions.push(
            new StringSelectMenuOptionBuilder()
              .setLabel("Pick Specific Roles…")
              .setDescription("Choose exactly which roles to copy")
              .setValue("pick_roles")
              .setEmoji("🎯"),
          );
        }
      }

      const scopeSelect = new StringSelectMenuBuilder()
        .setCustomId("clone_scope")
        .setPlaceholder("What would you like to copy?")
        .setMinValues(1)
        .setMaxValues(scopeOptions.length)
        .addOptions(scopeOptions);

      const cancelBtn = new ButtonBuilder()
        .setCustomId("clone_cancel")
        .setLabel("Cancel")
        .setStyle(ButtonStyle.Secondary);

      const scopeEmbed = new EmbedBuilder()
        .setTitle(`🔁 Clone from: ${sourceGuild.name}`)
        .setColor(0x5865f2)
        .setDescription(
          `**Found in ${sourceGuild.name}:**\n` +
          `• ${roleData.length} roles\n• ${categories.length} categories\n• ${totalChannels} channels\n\n` +
          `Select what you want to copy. Nothing in this server will be deleted.`
        );

      await interaction.editReply({
        embeds: [scopeEmbed],
        components: [
          new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(scopeSelect),
          new ActionRowBuilder<ButtonBuilder>().addComponents(cancelBtn),
        ],
      });

      const reply = await interaction.fetchReply();
      const scopeInt = await reply.awaitMessageComponent({
        filter: c => c.user.id === interaction.user.id && ["clone_scope", "clone_cancel"].includes(c.customId),
        time: 120_000,
      }).catch(() => null);

      if (!scopeInt || scopeInt.customId === "clone_cancel") {
        await interaction.editReply({ content: "Cancelled.", embeds: [], components: [] });
        if (scopeInt) await scopeInt.deferUpdate().catch(() => {});
        return;
      }
      await scopeInt.deferUpdate();

      const selectedScope = (scopeInt as StringSelectMenuInteraction).values;
      const includeChannels = selectedScope.includes("channels");
      let roleFilter: "all" | "none" | string[] = "none";

      if (selectedScope.includes("all_roles")) {
        roleFilter = "all";
      } else if (selectedScope.includes("pick_roles")) {
        // ── Step 2: Role picker ─────────────────────────────────────────────
        const roleSelect = new StringSelectMenuBuilder()
          .setCustomId("clone_roles")
          .setPlaceholder("Select roles to copy…")
          .setMinValues(1)
          .setMaxValues(roleData.length)
          .addOptions(
            roleData.slice(0, 25).map(r =>
              new StringSelectMenuOptionBuilder()
                .setLabel(r.name)
                .setDescription(`Color ${r.color}${r.hoist ? " · Hoisted" : ""}${r.mentionable ? " · Mentionable" : ""}`)
                .setValue(r.name)
            )
          );

        await interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setTitle("🎯 Pick Roles to Copy")
              .setColor(0x5865f2)
              .setDescription(`Select which roles from **${sourceGuild.name}** to create in this server.`),
          ],
          components: [
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(roleSelect),
            new ActionRowBuilder<ButtonBuilder>().addComponents(cancelBtn),
          ],
        });

        const reply2 = await interaction.fetchReply();
        const roleInt = await reply2.awaitMessageComponent({
          filter: c => c.user.id === interaction.user.id && ["clone_roles", "clone_cancel"].includes(c.customId),
          time: 120_000,
        }).catch(() => null);

        if (!roleInt || roleInt.customId === "clone_cancel") {
          await interaction.editReply({ content: "Cancelled.", embeds: [], components: [] });
          if (roleInt) await roleInt.deferUpdate().catch(() => {});
          return;
        }
        await roleInt.deferUpdate();
        roleFilter = (roleInt as StringSelectMenuInteraction).values;
      }

      // ── Step 3: Final confirmation ────────────────────────────────────────
      const rolesLabel = roleFilter === "none" ? "None" : roleFilter === "all"
        ? `All ${roleData.length} roles`
        : `${(roleFilter as string[]).length} selected: ${(roleFilter as string[]).join(", ")}`;

      const confirmEmbed = new EmbedBuilder()
        .setTitle(`✅ Confirm Clone from ${sourceGuild.name}`)
        .setColor(0xfee75c)
        .addFields(
          { name: "Channels & Categories", value: includeChannels ? `${categories.length} categories · ${totalChannels} channels` : "Skipped", inline: false },
          { name: "Roles", value: rolesLabel, inline: false },
        )
        .setFooter({ text: "Nothing in this server will be deleted — only missing items are created." });

      await interaction.editReply({
        embeds: [confirmEmbed],
        components: [
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder().setCustomId("clone_confirm").setLabel("Clone Now").setStyle(ButtonStyle.Success).setEmoji("🔁"),
            cancelBtn,
          ),
        ],
      });

      const reply3 = await interaction.fetchReply();
      const confirmInt = await reply3.awaitMessageComponent({
        filter: c => c.user.id === interaction.user.id && ["clone_confirm", "clone_cancel"].includes(c.customId),
        time: 60_000,
        componentType: ComponentType.Button,
      }).catch(() => null);

      if (!confirmInt || confirmInt.customId === "clone_cancel") {
        await interaction.editReply({ content: "Cancelled.", embeds: [], components: [] });
        if (confirmInt) await confirmInt.deferUpdate().catch(() => {});
        return;
      }
      await confirmInt.deferUpdate();

      await interaction.editReply({ content: `⏳ Cloning from **${sourceGuild.name}**…`, embeds: [], components: [] });

      const targetGuild = interaction.guild!;
      let createdRoles = 0;
      let createdCategories = 0;
      let createdChannels = 0;

      // Create roles
      const rolesToCreate = roleFilter === "none" ? []
        : roleFilter === "all" ? roleData
        : roleData.filter(r => (roleFilter as string[]).includes(r.name));

      for (const role of rolesToCreate) {
        const exists = targetGuild.roles.cache.find(r => r.name === role.name);
        if (!exists) {
          await targetGuild.roles.create({
            name: role.name,
            color: role.color as import("discord.js").ColorResolvable,
            hoist: role.hoist,
            mentionable: role.mentionable,
            reason: `Clone from ${sourceGuild.name}`,
          }).catch(() => null);
          createdRoles++;
        }
      }

      // Create channels
      if (includeChannels) {
        for (const cat of categories) {
          const existing = targetGuild.channels.cache.find(
            c => c.name === cat.name && c.type === ChannelType.GuildCategory
          ) as import("discord.js").CategoryChannel | undefined;

          const category = existing ?? await targetGuild.channels.create({
            name: cat.name,
            type: ChannelType.GuildCategory,
            reason: `Clone from ${sourceGuild.name}`,
          }).catch(() => null) as import("discord.js").CategoryChannel | null;

          if (!existing) createdCategories++;

          if (category) {
            for (const ch of cat.channels) {
              const chExists = targetGuild.channels.cache.find(
                c => c.name === ch.name && "parentId" in c && (c as any).parentId === category.id
              );
              if (!chExists) {
                const safeType = [
                  ChannelType.GuildText, ChannelType.GuildVoice,
                  ChannelType.GuildAnnouncement, ChannelType.GuildForum, ChannelType.GuildStageVoice,
                ].includes(ch.type) ? ch.type : ChannelType.GuildText;

                const chOpts: Record<string, unknown> = {
                  name: ch.name, type: safeType, parent: category.id,
                  reason: `Clone from ${sourceGuild.name}`,
                };
                if (ch.topic) chOpts.topic = ch.topic;
                if (ch.rateLimitPerUser) chOpts.rateLimitPerUser = ch.rateLimitPerUser;
                if (ch.nsfw) chOpts.nsfw = ch.nsfw;
                if (ch.userLimit) chOpts.userLimit = ch.userLimit;

                await targetGuild.channels.create(chOpts as any).catch(err => logger.warn({ err, name: ch.name }, "Failed to clone channel"));
                createdChannels++;
              }
            }
          }
        }

        for (const ch of standaloneChannels) {
          const chExists = targetGuild.channels.cache.find(
            c => c.name === ch.name && !("parentId" in c && (c as any).parentId)
          );
          if (!chExists) {
            const safeType = [ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildAnnouncement].includes(ch.type)
              ? ch.type : ChannelType.GuildText;
            await targetGuild.channels.create({ name: ch.name, type: safeType, reason: `Clone from ${sourceGuild.name}` }).catch(() => null);
            createdChannels++;
          }
        }
      }

      const lines = [`✅ Clone from **${sourceGuild.name}** complete!`];
      if (createdRoles) lines.push(`• ${createdRoles} roles created`);
      if (createdCategories) lines.push(`• ${createdCategories} categories created`);
      if (createdChannels) lines.push(`• ${createdChannels} channels created`);
      if (!createdRoles && !createdCategories && !createdChannels) {
        lines.push("• Nothing new to create — this server already has everything from the source.");
      }

      await interaction.editReply({ content: lines.join("\n"), embeds: [], components: [] });
    } catch (err) {
      logger.error({ err }, "Error cloning server");
      await interaction.editReply({ content: "❌ Failed to clone server. Make sure I have Administrator permissions in both servers.", embeds: [], components: [] });
    }
  },
};
