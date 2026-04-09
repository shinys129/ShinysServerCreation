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
  AttachmentBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from "discord.js";
import type { Command } from "../client";
import { logger } from "../../lib/logger";
import { BUILT_IN_BLUEPRINTS, findBlueprint, type Blueprint } from "../data/blueprints";
import { db, serverTemplatesTable, guildsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

async function applyBlueprint(
  interaction: ChatInputCommandInteraction,
  blueprint: Blueprint,
  options: { includeChannels: boolean; roleFilter: "all" | "none" | string[] }
) {
  const guild = interaction.guild!;
  let createdRoles = 0;
  let createdCategories = 0;
  let createdChannels = 0;

  const rolesToCreate = options.roleFilter === "none"
    ? []
    : options.roleFilter === "all"
      ? blueprint.roles
      : blueprint.roles.filter(r => (options.roleFilter as string[]).includes(r.name));

  if (rolesToCreate.length > 0) {
    await interaction.editReply({ content: "⏳ Creating roles…", embeds: [], components: [] });
    for (const roleData of [...rolesToCreate].sort((a, b) => a.position - b.position)) {
      const exists = guild.roles.cache.find(r => r.name === roleData.name);
      if (!exists) {
        await guild.roles.create({
          name: roleData.name,
          color: roleData.color as import("discord.js").ColorResolvable,
          hoist: roleData.hoist,
          mentionable: roleData.mentionable,
          reason: `Template apply: ${blueprint.name}`,
        }).catch(err => logger.warn({ err }, "Failed to create role"));
        createdRoles++;
      }
    }
  }

  if (options.includeChannels) {
    await interaction.editReply({ content: "⏳ Creating channels…", embeds: [], components: [] });

    for (const cat of blueprint.categories) {
      const existing = guild.channels.cache.find(
        c => c.name === cat.name && c.type === ChannelType.GuildCategory
      ) as import("discord.js").CategoryChannel | undefined;

      const category = existing ?? await guild.channels.create({
        name: cat.name,
        type: ChannelType.GuildCategory,
        position: cat.position,
        reason: `Template apply: ${blueprint.name}`,
      }).catch(() => null) as import("discord.js").CategoryChannel | null;

      if (!existing) createdCategories++;

      if (category) {
        for (const ch of [...cat.channels].sort((a, b) => a.position - b.position)) {
          const chExists = guild.channels.cache.find(
            c => c.name === ch.name && "parentId" in c && (c as any).parentId === category.id
          );
          if (!chExists) {
            const chOpts: Record<string, unknown> = {
              name: ch.name,
              type: ch.type,
              parent: category.id,
              reason: `Template apply: ${blueprint.name}`,
            };
            if (ch.topic) chOpts.topic = ch.topic;
            if (ch.rateLimitPerUser) chOpts.rateLimitPerUser = ch.rateLimitPerUser;
            if (ch.nsfw) chOpts.nsfw = ch.nsfw;
            if (ch.userLimit) chOpts.userLimit = ch.userLimit;
            await guild.channels.create(chOpts as any).catch(err => logger.warn({ err, name: ch.name }, "Failed to create channel"));
            createdChannels++;
          }
        }
      }
    }

    for (const ch of blueprint.standaloneChannels) {
      const chExists = guild.channels.cache.find(
        c => c.name === ch.name && !("parentId" in c && (c as any).parentId)
      );
      if (!chExists) {
        await guild.channels.create({
          name: ch.name,
          type: ch.type,
          reason: `Template apply: ${blueprint.name}`,
        }).catch(() => null);
        createdChannels++;
      }
    }
  }

  return { createdRoles, createdCategories, createdChannels };
}

export const template: Command = {
  data: new SlashCommandBuilder()
    .setName("template")
    .setDescription("Apply built-in server blueprints or save/manage custom templates")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(sc =>
      sc.setName("list")
        .setDescription("List all available built-in blueprints and your saved custom templates")
    )
    .addSubcommand(sc =>
      sc.setName("apply")
        .setDescription("Apply a built-in blueprint or saved template to this server")
        .addStringOption(o =>
          o.setName("name")
            .setDescription("Name of the blueprint/template to apply (use /template list to see options)")
            .setRequired(true)
        )
    )
    .addSubcommand(sc =>
      sc.setName("save")
        .setDescription("Save this server's current structure as a custom template")
        .addStringOption(o =>
          o.setName("name")
            .setDescription("Name for your template")
            .setRequired(true)
        )
        .addStringOption(o =>
          o.setName("description")
            .setDescription("Short description of what this template is for")
            .setRequired(false)
        )
    )
    .addSubcommand(sc =>
      sc.setName("info")
        .setDescription("Preview the contents of a blueprint or saved template")
        .addStringOption(o =>
          o.setName("name")
            .setDescription("Name of the blueprint/template")
            .setRequired(true)
        )
    )
    .addSubcommand(sc =>
      sc.setName("delete")
        .setDescription("Delete a custom template saved for this server")
        .addStringOption(o =>
          o.setName("name")
            .setDescription("Name of the custom template to delete")
            .setRequired(true)
        )
    )
    .addSubcommand(sc =>
      sc.setName("export")
        .setDescription("Export this server's structure as a blueprint JSON file (send to dev to hardcode it into the bot)")
        .addStringOption(o =>
          o.setName("id")
            .setDescription("Short ID for the blueprint, e.g. my-server (lowercase, no spaces)")
            .setRequired(true)
        )
        .addStringOption(o =>
          o.setName("name")
            .setDescription("Display name for the blueprint, e.g. My Server")
            .setRequired(true)
        )
        .addStringOption(o =>
          o.setName("description")
            .setDescription("Short description of what this blueprint is for")
            .setRequired(true)
        )
        .addStringOption(o =>
          o.setName("emoji")
            .setDescription("An emoji to represent this blueprint, e.g. 🏠")
            .setRequired(false)
        )
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();

    if (sub === "list") {
      await interaction.deferReply({ ephemeral: true });

      const savedTemplates = await db
        .select()
        .from(serverTemplatesTable)
        .where(eq(serverTemplatesTable.guildId, interaction.guild.id))
        .catch(() => []);

      const embed = new EmbedBuilder()
        .setTitle("📋 Server Templates & Blueprints")
        .setColor(0x5865f2)
        .setDescription("Use `/template apply <name>` to apply any of these to your server.\nUse `/template info <name>` to preview what it contains.");

      const builtInLines = BUILT_IN_BLUEPRINTS.map(b =>
        `${b.emoji} **${b.name}** \`${b.id}\`\n┗ ${b.description}`
      ).join("\n\n");

      embed.addFields({ name: "🏗️ Built-in Blueprints (available to anyone who uses this bot)", value: builtInLines });

      if (savedTemplates.length > 0) {
        const customLines = savedTemplates.map(t =>
          `📁 **${t.name}**\n┗ ${t.description || "No description"} — saved <t:${Math.floor(new Date(t.createdAt).getTime() / 1000)}:R>`
        ).join("\n\n");
        embed.addFields({ name: "💾 Your Custom Templates", value: customLines });
      } else {
        embed.addFields({ name: "💾 Your Custom Templates", value: "None saved yet. Use `/template save <name>` to save this server's structure." });
      }

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    if (sub === "info") {
      await interaction.deferReply({ ephemeral: true });
      const name = interaction.options.getString("name", true);

      const builtIn = findBlueprint(name);
      if (builtIn) {
        const totalChannels = builtIn.categories.reduce((s, c) => s + c.channels.length, 0) + builtIn.standaloneChannels.length;
        const embed = new EmbedBuilder()
          .setTitle(`${builtIn.emoji} ${builtIn.name}`)
          .setColor(0x5865f2)
          .setDescription(builtIn.description)
          .addFields(
            { name: "Roles", value: builtIn.roles.map(r => `\`${r.name}\``).join(", ") || "None", inline: true },
            { name: "Categories", value: `${builtIn.categories.length}`, inline: true },
            { name: "Channels", value: `${totalChannels}`, inline: true },
            {
              name: "Structure",
              value: builtIn.categories.map(cat =>
                `**${cat.name}** (${cat.channels.length} channels)\n` +
                cat.channels.map(ch => `  ${ch.type === ChannelType.GuildVoice || ch.type === ChannelType.GuildStageVoice ? "🔊" : "#"} ${ch.name}`).join("\n")
              ).join("\n\n").slice(0, 1024),
            }
          );
        await interaction.editReply({ embeds: [embed] });
        return;
      }

      const saved = await db
        .select()
        .from(serverTemplatesTable)
        .where(and(
          eq(serverTemplatesTable.guildId, interaction.guild.id),
          eq(serverTemplatesTable.name, name)
        ))
        .then(r => r[0])
        .catch(() => null);

      if (saved) {
        const data = saved.data as any;
        const totalChannels = (data.categories || []).reduce((s: number, c: any) => s + (c.channels?.length || 0), 0);
        const embed = new EmbedBuilder()
          .setTitle(`📁 ${saved.name}`)
          .setColor(0x2ecc71)
          .setDescription(saved.description || "No description")
          .addFields(
            { name: "Categories", value: `${(data.categories || []).length}`, inline: true },
            { name: "Channels", value: `${totalChannels}`, inline: true },
            { name: "Roles", value: `${(data.roles || []).length}`, inline: true },
            { name: "Saved", value: `<t:${Math.floor(new Date(saved.createdAt).getTime() / 1000)}:R>`, inline: true },
          );
        await interaction.editReply({ embeds: [embed] });
        return;
      }

      await interaction.editReply(`❌ No blueprint or template named **${name}** found. Use \`/template list\` to see available options.`);
      return;
    }

    if (sub === "apply") {
      await interaction.deferReply({ ephemeral: true });
      const name = interaction.options.getString("name", true);

      const builtIn = findBlueprint(name);
      let blueprint: Blueprint | null = builtIn ?? null;

      if (!blueprint) {
        const saved = await db
          .select()
          .from(serverTemplatesTable)
          .where(and(
            eq(serverTemplatesTable.guildId, interaction.guild.id),
            eq(serverTemplatesTable.name, name)
          ))
          .then(r => r[0])
          .catch(() => null);

        if (saved) {
          blueprint = { ...(saved.data as any), id: saved.id, name: saved.name, description: saved.description || "", emoji: "📁" };
        }
      }

      if (!blueprint) {
        await interaction.editReply(`❌ No blueprint or template named **${name}** found. Use \`/template list\` to see available options.`);
        return;
      }

      const totalChannels = blueprint.categories.reduce((s, c) => s + c.channels.length, 0) + blueprint.standaloneChannels.length;

      // ── Step 1: Scope selection ─────────────────────────────────────────────
      const scopeOptions = [
        new StringSelectMenuOptionBuilder()
          .setLabel("Channels & Categories")
          .setDescription(`${blueprint.categories.length} categories · ${totalChannels} channels`)
          .setValue("channels")
          .setEmoji("📋"),
      ];

      if (blueprint.roles.length > 0) {
        scopeOptions.push(
          new StringSelectMenuOptionBuilder()
            .setLabel("All Roles")
            .setDescription(`All ${blueprint.roles.length} roles from this template`)
            .setValue("all_roles")
            .setEmoji("🎭"),
        );
        if (blueprint.roles.length <= 25) {
          scopeOptions.push(
            new StringSelectMenuOptionBuilder()
              .setLabel("Pick Specific Roles…")
              .setDescription("Choose exactly which roles to create")
              .setValue("pick_roles")
              .setEmoji("🎯"),
          );
        }
      }

      const scopeSelect = new StringSelectMenuBuilder()
        .setCustomId("tpl_scope")
        .setPlaceholder("What would you like to apply?")
        .setMinValues(1)
        .setMaxValues(scopeOptions.length)
        .addOptions(scopeOptions);

      const cancelBtn = new ButtonBuilder()
        .setCustomId("tpl_cancel")
        .setLabel("Cancel")
        .setStyle(ButtonStyle.Secondary);

      const scopeEmbed = new EmbedBuilder()
        .setTitle(`${blueprint.emoji} Apply: ${blueprint.name}`)
        .setColor(0x5865f2)
        .setDescription(
          `${blueprint.description}\n\n` +
          `**Available in this template:**\n` +
          `• ${blueprint.roles.length} roles\n• ${blueprint.categories.length} categories\n• ${totalChannels} channels\n\n` +
          `Select what you want to apply below. Existing channels and roles are never deleted.`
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
        filter: c => c.user.id === interaction.user.id && ["tpl_scope", "tpl_cancel"].includes(c.customId),
        time: 120_000,
      }).catch(() => null);

      if (!scopeInt || scopeInt.customId === "tpl_cancel") {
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
        // ── Step 2: Role picker ───────────────────────────────────────────────
        const roleSelect = new StringSelectMenuBuilder()
          .setCustomId("tpl_roles")
          .setPlaceholder("Select roles to create…")
          .setMinValues(1)
          .setMaxValues(blueprint.roles.length)
          .addOptions(
            blueprint.roles.map(r =>
              new StringSelectMenuOptionBuilder()
                .setLabel(r.name)
                .setDescription(`Color ${r.color}${r.hoist ? " · Hoisted" : ""}${r.mentionable ? " · Mentionable" : ""}`)
                .setValue(r.name)
            )
          );

        await interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setTitle("🎯 Pick Roles to Create")
              .setColor(0x5865f2)
              .setDescription("Select one or more roles from the list. All other template content you chose will still be applied."),
          ],
          components: [
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(roleSelect),
            new ActionRowBuilder<ButtonBuilder>().addComponents(cancelBtn),
          ],
        });

        const reply2 = await interaction.fetchReply();
        const roleInt = await reply2.awaitMessageComponent({
          filter: c => c.user.id === interaction.user.id && ["tpl_roles", "tpl_cancel"].includes(c.customId),
          time: 120_000,
        }).catch(() => null);

        if (!roleInt || roleInt.customId === "tpl_cancel") {
          await interaction.editReply({ content: "Cancelled.", embeds: [], components: [] });
          if (roleInt) await roleInt.deferUpdate().catch(() => {});
          return;
        }
        await roleInt.deferUpdate();
        roleFilter = (roleInt as StringSelectMenuInteraction).values;
      }

      // ── Step 3: Final confirmation ────────────────────────────────────────
      const rolesLabel = roleFilter === "none" ? "No roles" : roleFilter === "all"
        ? `All ${blueprint.roles.length} roles`
        : `${(roleFilter as string[]).length} selected role(s): ${(roleFilter as string[]).join(", ")}`;

      const confirmEmbed = new EmbedBuilder()
        .setTitle(`✅ Confirm: Apply ${blueprint.name}`)
        .setColor(0xfee75c)
        .addFields(
          { name: "Channels & Categories", value: includeChannels ? `${blueprint.categories.length} categories · ${totalChannels} channels` : "Skipped", inline: false },
          { name: "Roles", value: rolesLabel, inline: false },
        )
        .setFooter({ text: "Existing channels and roles will not be deleted." });

      await interaction.editReply({
        embeds: [confirmEmbed],
        components: [
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder().setCustomId("tpl_confirm").setLabel("Apply Now").setStyle(ButtonStyle.Success).setEmoji("✅"),
            cancelBtn,
          ),
        ],
      });

      const reply3 = await interaction.fetchReply();
      const confirmInt = await reply3.awaitMessageComponent({
        filter: c => c.user.id === interaction.user.id && ["tpl_confirm", "tpl_cancel"].includes(c.customId),
        time: 60_000,
        componentType: ComponentType.Button,
      }).catch(() => null);

      if (!confirmInt || confirmInt.customId === "tpl_cancel") {
        await interaction.editReply({ content: "Cancelled.", embeds: [], components: [] });
        if (confirmInt) await confirmInt.deferUpdate().catch(() => {});
        return;
      }
      await confirmInt.deferUpdate();

      try {
        const { createdRoles, createdCategories, createdChannels } = await applyBlueprint(interaction, blueprint, { includeChannels, roleFilter });
        const lines = [`✅ **${blueprint.name}** applied!`];
        if (createdRoles) lines.push(`• ${createdRoles} roles created`);
        if (createdCategories) lines.push(`• ${createdCategories} categories created`);
        if (createdChannels) lines.push(`• ${createdChannels} channels created`);
        await interaction.editReply({ content: lines.join("\n"), embeds: [], components: [] });
      } catch (err) {
        logger.error({ err }, "Error applying template");
        await interaction.editReply({ content: "❌ Failed to apply template. Make sure I have Administrator permissions.", embeds: [], components: [] });
      }
      return;
    }

    if (sub === "save") {
      await interaction.deferReply({ ephemeral: true });
      const name = interaction.options.getString("name", true).trim();
      const description = interaction.options.getString("description") || null;

      const guild = interaction.guild!;

      try {
        const channels = await guild.channels.fetch();
        const roles = await guild.roles.fetch();

        const categories: any[] = [];
        for (const [, channel] of channels) {
          if (channel?.type !== ChannelType.GuildCategory) continue;
          const cat = channel as import("discord.js").CategoryChannel;
          const children: any[] = [];
          for (const [, child] of cat.children.cache) {
            children.push({
              name: child.name,
              type: child.type,
              position: child.position,
              topic: (child as any).topic ?? undefined,
              nsfw: (child as any).nsfw ?? false,
              rateLimitPerUser: (child as any).rateLimitPerUser ?? 0,
              userLimit: (child as any).userLimit ?? undefined,
            });
          }
          categories.push({
            name: channel.name,
            position: channel.position,
            channels: children.sort((a, b) => a.position - b.position),
          });
        }

        const standaloneChannels: any[] = [];
        for (const [, channel] of channels) {
          if (!channel || channel.type === ChannelType.GuildCategory) continue;
          if ((channel as any).parentId) continue;
          standaloneChannels.push({
            name: channel.name,
            type: channel.type,
            position: channel.position,
            topic: (channel as any).topic ?? undefined,
          });
        }

        const roleData: any[] = [];
        for (const [, role] of roles) {
          if (role.managed || role.name === "@everyone") continue;
          roleData.push({
            name: role.name,
            color: role.hexColor,
            hoist: role.hoist,
            mentionable: role.mentionable,
            position: role.position,
          });
        }

        const templateData = {
          roles: roleData,
          categories: categories.sort((a, b) => a.position - b.position),
          standaloneChannels: standaloneChannels.sort((a, b) => a.position - b.position),
        };

        await db.insert(guildsTable).values({
          id: guild.id,
          name: guild.name,
          iconUrl: guild.iconURL() ?? null,
        }).onConflictDoNothing();

        const existing = await db
          .select()
          .from(serverTemplatesTable)
          .where(and(
            eq(serverTemplatesTable.guildId, guild.id),
            eq(serverTemplatesTable.name, name)
          ))
          .then(r => r[0])
          .catch(() => null);

        const { randomUUID } = await import("crypto");
        if (existing) {
          await db.update(serverTemplatesTable)
            .set({ data: templateData, description, createdBy: interaction.user.id })
            .where(eq(serverTemplatesTable.id, existing.id));
          await interaction.editReply(`✅ Updated template **${name}** with the current server structure.`);
        } else {
          await db.insert(serverTemplatesTable).values({
            id: randomUUID(),
            guildId: guild.id,
            name,
            description,
            createdBy: interaction.user.id,
            data: templateData,
          });
          await interaction.editReply(
            `✅ Saved **${name}** as a custom template!\n• ${roleData.length} roles\n• ${categories.length} categories\n• ${categories.reduce((s: number, c: any) => s + c.channels.length, 0)} channels captured.\n\nUse \`/template apply ${name}\` to restore it to any server.`
          );
        }
      } catch (err) {
        logger.error({ err }, "Error saving template");
        await interaction.editReply("❌ Failed to save template. Check bot permissions.");
      }
      return;
    }

    if (sub === "delete") {
      await interaction.deferReply({ ephemeral: true });
      const name = interaction.options.getString("name", true).trim();

      const existing = await db
        .select()
        .from(serverTemplatesTable)
        .where(and(
          eq(serverTemplatesTable.guildId, interaction.guild.id),
          eq(serverTemplatesTable.name, name)
        ))
        .then(r => r[0])
        .catch(() => null);

      if (!existing) {
        await interaction.editReply(`❌ No custom template named **${name}** found for this server. Note: built-in blueprints cannot be deleted.`);
        return;
      }

      await db.delete(serverTemplatesTable).where(eq(serverTemplatesTable.id, existing.id));
      await interaction.editReply(`🗑️ Deleted custom template **${name}**.`);
    }

    if (sub === "export") {
      await interaction.deferReply({ ephemeral: true });

      const blueprintId = interaction.options.getString("id", true).toLowerCase().replace(/\s+/g, "-");
      const blueprintName = interaction.options.getString("name", true);
      const blueprintDescription = interaction.options.getString("description", true);
      const blueprintEmoji = interaction.options.getString("emoji") || "🏠";

      const guild = interaction.guild!;

      try {
        const channels = await guild.channels.fetch();
        const roles = await guild.roles.fetch();

        const categories: any[] = [];
        for (const [, channel] of channels) {
          if (channel?.type !== ChannelType.GuildCategory) continue;
          const cat = channel as import("discord.js").CategoryChannel;
          const children: any[] = [];
          for (const [, child] of cat.children.cache) {
            const entry: any = {
              name: child.name,
              type: child.type,
              position: child.position,
            };
            if ((child as any).topic) entry.topic = (child as any).topic;
            if ((child as any).nsfw) entry.nsfw = (child as any).nsfw;
            if ((child as any).rateLimitPerUser) entry.rateLimitPerUser = (child as any).rateLimitPerUser;
            if ((child as any).userLimit) entry.userLimit = (child as any).userLimit;
            children.push(entry);
          }
          categories.push({
            name: channel.name,
            position: channel.position,
            channels: children.sort((a, b) => a.position - b.position),
          });
        }

        const standaloneChannels: any[] = [];
        for (const [, channel] of channels) {
          if (!channel || channel.type === ChannelType.GuildCategory) continue;
          if ((channel as any).parentId) continue;
          const entry: any = { name: channel.name, type: channel.type, position: channel.position };
          if ((channel as any).topic) entry.topic = (channel as any).topic;
          standaloneChannels.push(entry);
        }

        const roleData: any[] = [];
        for (const [, role] of roles) {
          if (role.managed || role.name === "@everyone") continue;
          roleData.push({
            name: role.name,
            color: role.hexColor,
            hoist: role.hoist,
            mentionable: role.mentionable,
            position: role.position,
          });
        }

        const blueprint = {
          id: blueprintId,
          name: blueprintName,
          description: blueprintDescription,
          emoji: blueprintEmoji,
          roles: roleData.sort((a, b) => a.position - b.position),
          categories: categories.sort((a, b) => a.position - b.position),
          standaloneChannels: standaloneChannels.sort((a, b) => a.position - b.position),
        };

        const json = JSON.stringify(blueprint, null, 2);
        const buffer = Buffer.from(json, "utf8");
        const attachment = new AttachmentBuilder(buffer, {
          name: `blueprint-${blueprintId}.json`,
        });

        const totalChannels = categories.reduce((s, c) => s + c.channels.length, 0) + standaloneChannels.length;

        await interaction.editReply({
          content:
            `✅ **Blueprint exported: ${blueprintEmoji} ${blueprintName}**\n` +
            `• ${roleData.length} roles\n• ${categories.length} categories\n• ${totalChannels} channels captured\n\n` +
            `**To hardcode this into the bot:**\n` +
            `Share this file with your developer. They paste the JSON into \`artifacts/api-server/src/bot/data/blueprints.ts\` inside the \`BUILT_IN_BLUEPRINTS\` array — then it ships with the code for anyone who clones the repo.`,
          files: [attachment],
        });
      } catch (err) {
        logger.error({ err }, "Error exporting blueprint");
        await interaction.editReply("❌ Failed to export blueprint. Check bot permissions.");
      }
    }
  },
};
