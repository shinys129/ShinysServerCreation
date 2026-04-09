import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  type TextChannel,
  type GuildMember,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { buttonRoleGroupsTable, buttonRoleItemsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { randomUUID } from "crypto";
import { logger } from "../../lib/logger";

export const buttonRole: Command = {
  data: new SlashCommandBuilder()
    .setName("button-role")
    .setDescription("Button-based role assignment")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand(sc =>
      sc.setName("create")
        .setDescription("Create a button role menu")
        .addChannelOption(o => o.setName("channel").setDescription("Channel to post in").setRequired(true))
        .addStringOption(o => o.setName("title").setDescription("Menu title").setRequired(true))
        .addStringOption(o => o.setName("description").setDescription("Menu description").setRequired(false))
        .addBooleanOption(o => o.setName("exclusive").setDescription("Only allow one role at a time").setRequired(false))
    )
    .addSubcommand(sc =>
      sc.setName("add")
        .setDescription("Add a button to an existing role menu")
        .addStringOption(o => o.setName("id").setDescription("Role menu ID").setRequired(true))
        .addRoleOption(o => o.setName("role").setDescription("Role to assign").setRequired(true))
        .addStringOption(o => o.setName("label").setDescription("Button label").setRequired(true))
        .addStringOption(o => o.setName("emoji").setDescription("Button emoji").setRequired(false))
    )
    .addSubcommand(sc =>
      sc.setName("list")
        .setDescription("List role menus")
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();

    if (sub === "create") {
      await interaction.deferReply({ ephemeral: true });
      const channelOption = interaction.options.getChannel("channel", true);
      const title = interaction.options.getString("title", true);
      const description = interaction.options.getString("description");
      const exclusive = interaction.options.getBoolean("exclusive") ?? false;

      const id = randomUUID();
      await db.insert(buttonRoleGroupsTable).values({
        id,
        guildId: interaction.guild.id,
        channelId: channelOption.id,
        title,
        description: description ?? null,
        exclusive,
        createdBy: interaction.user.id,
      });

      await interaction.editReply(
        `✅ Role menu created with ID: \`${id}\`\nAdd buttons using \`/button-role add id:${id} role:@role label:Click me\``
      );
    } else if (sub === "add") {
      await interaction.deferReply({ ephemeral: true });
      const groupId = interaction.options.getString("id", true);
      const role = interaction.options.getRole("role", true);
      const label = interaction.options.getString("label", true);
      const emoji = interaction.options.getString("emoji");

      const groups = await db.select().from(buttonRoleGroupsTable).where(and(eq(buttonRoleGroupsTable.id, groupId), eq(buttonRoleGroupsTable.guildId, interaction.guild.id)));
      if (groups.length === 0) {
        await interaction.editReply("Role menu not found.");
        return;
      }
      const group = groups[0];

      const itemId = randomUUID();
      await db.insert(buttonRoleItemsTable).values({
        id: itemId,
        groupId,
        roleId: role.id,
        label,
        emoji: emoji ?? null,
        style: "PRIMARY",
      });

      const items = await db.select().from(buttonRoleItemsTable).where(eq(buttonRoleItemsTable.groupId, groupId));
      const embed = new EmbedBuilder()
        .setTitle(group.title)
        .setDescription(group.description ?? "Click a button to get or remove a role.")
        .setColor(0x5865f2);

      const rows: ActionRowBuilder<ButtonBuilder>[] = [];
      let currentRow = new ActionRowBuilder<ButtonBuilder>();
      let buttonCount = 0;

      for (const item of items) {
        if (buttonCount === 5) {
          rows.push(currentRow);
          currentRow = new ActionRowBuilder<ButtonBuilder>();
          buttonCount = 0;
        }
        const btn = new ButtonBuilder()
          .setCustomId(`btn_role_${item.id}`)
          .setLabel(item.label)
          .setStyle(ButtonStyle.Primary);
        if (item.emoji) btn.setEmoji(item.emoji);
        currentRow.addComponents(btn);
        buttonCount++;
      }
      if (buttonCount > 0) rows.push(currentRow);

      const channel = await interaction.guild.channels.fetch(group.channelId) as TextChannel;
      if (group.messageId) {
        try {
          const existing = await channel.messages.fetch(group.messageId);
          await existing.edit({ embeds: [embed], components: rows });
        } catch {
          const msg = await channel.send({ embeds: [embed], components: rows });
          await db.update(buttonRoleGroupsTable).set({ messageId: msg.id }).where(eq(buttonRoleGroupsTable.id, groupId));
        }
      } else {
        const msg = await channel.send({ embeds: [embed], components: rows });
        await db.update(buttonRoleGroupsTable).set({ messageId: msg.id }).where(eq(buttonRoleGroupsTable.id, groupId));
      }

      await interaction.editReply(`✅ Button for <@&${role.id}> added.`);
    } else if (sub === "list") {
      await interaction.deferReply({ ephemeral: true });
      const groups = await db.select().from(buttonRoleGroupsTable).where(eq(buttonRoleGroupsTable.guildId, interaction.guild.id));
      if (groups.length === 0) {
        await interaction.editReply("No role menus configured.");
        return;
      }
      const lines = groups.map(g => `• **${g.title}** — ID: \`${g.id}\` — <#${g.channelId}>`);
      await interaction.editReply(lines.join("\n"));
    }
  },
};

export async function handleButtonRoleInteraction(interaction: import("discord.js").ButtonInteraction) {
  const itemId = interaction.customId.replace("btn_role_", "");
  const items = await db.select().from(buttonRoleItemsTable).where(eq(buttonRoleItemsTable.id, itemId));
  if (items.length === 0) {
    await interaction.reply({ content: "This button is no longer valid.", ephemeral: true });
    return;
  }

  const item = items[0];
  const member = interaction.member as GuildMember;
  const group = await db.select().from(buttonRoleGroupsTable).where(eq(buttonRoleGroupsTable.id, item.groupId));
  const isExclusive = group[0]?.exclusive ?? false;

  if (member.roles.cache.has(item.roleId)) {
    await member.roles.remove(item.roleId).catch(() => {});
    await interaction.reply({ content: `✅ Removed <@&${item.roleId}>.`, ephemeral: true });
  } else {
    if (isExclusive) {
      const groupItems = await db.select().from(buttonRoleItemsTable).where(eq(buttonRoleItemsTable.groupId, item.groupId));
      for (const gi of groupItems) {
        if (gi.roleId !== item.roleId && member.roles.cache.has(gi.roleId)) {
          await member.roles.remove(gi.roleId).catch(() => {});
        }
      }
    }
    await member.roles.add(item.roleId).catch(() => {});
    await interaction.reply({ content: `✅ Given <@&${item.roleId}>.`, ephemeral: true });
  }
}
