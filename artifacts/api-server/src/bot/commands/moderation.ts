import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  type TextChannel,
  type GuildMember,
} from "discord.js";
import type { Command } from "../client";
import { logger } from "../../lib/logger";
import { db } from "@workspace/db";
import { guildsTable, guildSettingsTable, commandLogsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";

export const purge: Command = {
  data: new SlashCommandBuilder()
    .setName("purge")
    .setDescription("Bulk delete messages with filters")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(o => o.setName("count").setDescription("Number of messages to delete (1-100)").setRequired(true).setMinValue(1).setMaxValue(100))
    .addUserOption(o => o.setName("user").setDescription("Only delete messages from this user").setRequired(false))
    .addStringOption(o => o.setName("keyword").setDescription("Only delete messages containing this keyword").setRequired(false))
    .addStringOption(o => o.setName("type").setDescription("Filter by message type").setRequired(false).addChoices(
      { name: "All", value: "all" },
      { name: "Bots only", value: "bots" },
      { name: "Humans only", value: "humans" }
    )),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild || !interaction.channel) return;
    await interaction.deferReply({ ephemeral: true });

    const count = interaction.options.getInteger("count", true);
    const user = interaction.options.getUser("user");
    const keyword = interaction.options.getString("keyword");
    const type = interaction.options.getString("type") ?? "all";

    try {
      const channel = interaction.channel as TextChannel;
      const fetched = await channel.messages.fetch({ limit: Math.min(count + 10, 100) });
      const twoWeeksAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;

      let messages = fetched.filter(m => m.createdTimestamp > twoWeeksAgo);
      if (user) messages = messages.filter(m => m.author.id === user.id);
      if (keyword) messages = messages.filter(m => m.content.toLowerCase().includes(keyword.toLowerCase()));
      if (type === "bots") messages = messages.filter(m => m.author.bot);
      if (type === "humans") messages = messages.filter(m => !m.author.bot);

      const toDelete = messages.first(count);
      if (toDelete.length === 0) {
        await interaction.editReply("No messages found matching your filters (messages must be less than 14 days old).");
        return;
      }

      const deleted = await channel.bulkDelete(toDelete, true);
      await interaction.editReply(`✅ Deleted ${deleted.size} message${deleted.size === 1 ? "" : "s"}.`);
    } catch (err) {
      logger.error({ err }, "Error purging messages");
      await interaction.editReply("Failed to delete messages. Check bot permissions.");
    }
  },
};

export const auditLog: Command = {
  data: new SlashCommandBuilder()
    .setName("audit-log")
    .setDescription("View recent audit log entries")
    .setDefaultMemberPermissions(PermissionFlagsBits.ViewAuditLog)
    .addIntegerOption(o => o.setName("limit").setDescription("Number of entries to show (1-25)").setRequired(false).setMinValue(1).setMaxValue(25)),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });

    const limit = interaction.options.getInteger("limit") ?? 10;

    try {
      const auditLogs = await interaction.guild.fetchAuditLogs({ limit });
      const entries = auditLogs.entries;

      if (entries.size === 0) {
        await interaction.editReply("No audit log entries found.");
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle(`📋 Audit Log — Last ${entries.size} entries`)
        .setColor(0x5865f2)
        .setTimestamp();

      const lines: string[] = [];
      for (const [, entry] of entries) {
        const user = entry.executor ? `**${entry.executor.tag}**` : "Unknown";
        const target = entry.targetId ? `\`${entry.targetId}\`` : "N/A";
        const time = `<t:${Math.floor(entry.createdTimestamp / 1000)}:R>`;
        lines.push(`${time} ${user} — \`${entry.action}\` on ${target}`);
      }

      embed.setDescription(lines.join("\n"));
      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      logger.error({ err }, "Error fetching audit log");
      await interaction.editReply("Failed to fetch audit log. Check bot permissions.");
    }
  },
};

export const invites: Command = {
  data: new SlashCommandBuilder()
    .setName("invites")
    .setDescription("List all active server invites")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });

    try {
      const guildInvites = await interaction.guild.invites.fetch();

      if (guildInvites.size === 0) {
        await interaction.editReply("No active invites found.");
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle(`🔗 Active Invites (${guildInvites.size})`)
        .setColor(0x5865f2);

      const lines: string[] = [];
      for (const [, inv] of guildInvites) {
        const expiry = inv.maxAge === 0 ? "**∞ Never**" : `<t:${Math.floor((inv.createdTimestamp! + inv.maxAge! * 1000) / 1000)}:R>`;
        const uses = inv.maxUses === 0 ? `${inv.uses ?? 0}/∞` : `${inv.uses ?? 0}/${inv.maxUses}`;
        const creator = inv.inviter?.tag ?? "Unknown";
        lines.push(`\`${inv.code}\` — by **${creator}** — ${uses} uses — expires ${expiry} — <#${inv.channelId}>`);
      }

      embed.setDescription(lines.join("\n").slice(0, 4096));
      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      logger.error({ err }, "Error fetching invites");
      await interaction.editReply("Failed to fetch invites. Check bot permissions.");
    }
  },
};

export const bulkCreateRoles: Command = {
  data: new SlashCommandBuilder()
    .setName("bulk-create-roles")
    .setDescription("Create multiple roles at once")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addStringOption(o => o.setName("roles").setDescription("Comma-separated list of role names").setRequired(true))
    .addStringOption(o => o.setName("color").setDescription("Color for all roles (hex, e.g. #ff0000)").setRequired(false)),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });

    const rolesInput = interaction.options.getString("roles", true);
    const color = interaction.options.getString("color");
    const roleNames = rolesInput.split(",").map(r => r.trim()).filter(Boolean);

    if (roleNames.length === 0) {
      await interaction.editReply("Please provide at least one role name.");
      return;
    }

    if (roleNames.length > 20) {
      await interaction.editReply("Maximum 20 roles at a time.");
      return;
    }

    const created: string[] = [];
    const failed: string[] = [];

    for (const name of roleNames) {
      try {
        const role = await interaction.guild.roles.create({
          name,
          color: color ? (parseInt(color.replace("#", ""), 16) as number) : undefined,
          reason: `Bulk created by ${interaction.user.tag}`,
        });
        created.push(`<@&${role.id}>`);
      } catch {
        failed.push(name);
      }
    }

    let reply = `✅ Created ${created.length} roles: ${created.join(", ")}`;
    if (failed.length > 0) {
      reply += `\n❌ Failed to create: ${failed.join(", ")}`;
    }
    await interaction.editReply(reply);
  },
};

export const autorole: Command = {
  data: new SlashCommandBuilder()
    .setName("autorole")
    .setDescription("Configure automatic role assignment on join")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand(sc =>
      sc.setName("set")
        .setDescription("Set the role to automatically assign to new members")
        .addRoleOption(o => o.setName("role").setDescription("Role to assign").setRequired(true))
    )
    .addSubcommand(sc =>
      sc.setName("remove")
        .setDescription("Remove auto-role assignment")
    )
    .addSubcommand(sc =>
      sc.setName("view")
        .setDescription("View current auto-role setting")
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });
    const sub = interaction.options.getSubcommand();

    if (sub === "set") {
      const role = interaction.options.getRole("role", true);
      await db.insert(guildSettingsTable).values({
        guildId: interaction.guild.id,
        autoRoleId: role.id,
        updatedAt: new Date(),
      }).onConflictDoUpdate({
        target: guildSettingsTable.guildId,
        set: { autoRoleId: role.id, updatedAt: new Date() },
      });
      await interaction.editReply(`✅ Auto-role set to <@&${role.id}>. New members will receive this role.`);
    } else if (sub === "remove") {
      await db.insert(guildSettingsTable).values({
        guildId: interaction.guild.id,
        autoRoleId: null,
        updatedAt: new Date(),
      }).onConflictDoUpdate({
        target: guildSettingsTable.guildId,
        set: { autoRoleId: null, updatedAt: new Date() },
      });
      await interaction.editReply("✅ Auto-role removed.");
    } else if (sub === "view") {
      const settings = await db.select().from(guildSettingsTable).where(eq(guildSettingsTable.guildId, interaction.guild.id));
      const roleId = settings[0]?.autoRoleId;
      if (!roleId) {
        await interaction.editReply("No auto-role is set.");
      } else {
        await interaction.editReply(`Current auto-role: <@&${roleId}>`);
      }
    }
  },
};
