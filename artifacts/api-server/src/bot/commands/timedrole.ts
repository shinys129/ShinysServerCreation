import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { timedRolesTable } from "@workspace/db";
import { eq, and, gt } from "drizzle-orm";
import { randomUUID } from "crypto";

function parseDurationMs(str: string): number | null {
  const match = str.match(/^(\d+)([smhd])$/);
  if (!match) return null;
  const num = parseInt(match[1]);
  const unit = match[2];
  return unit === "s" ? num * 1000 : unit === "m" ? num * 60000 : unit === "h" ? num * 3600000 : num * 86400000;
}

export const timedRole: Command = {
  data: new SlashCommandBuilder()
    .setName("timed-role")
    .setDescription("Give a member a role for a limited time, auto-removed on expiry")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand(sc =>
      sc.setName("add")
        .setDescription("Assign a role to a user for a specified duration")
        .addUserOption(o => o.setName("user").setDescription("The member to give the role to").setRequired(true))
        .addRoleOption(o => o.setName("role").setDescription("The role to assign").setRequired(true))
        .addStringOption(o => o.setName("duration").setDescription("Duration (e.g. 1h, 30m, 7d)").setRequired(true))
        .addStringOption(o => o.setName("reason").setDescription("Reason for the timed role").setRequired(false))
    )
    .addSubcommand(sc =>
      sc.setName("list")
        .setDescription("List all active timed roles in this server")
    )
    .addSubcommand(sc =>
      sc.setName("remove")
        .setDescription("Remove a timed role from a user early")
        .addUserOption(o => o.setName("user").setDescription("The member whose timed role to remove").setRequired(true))
        .addRoleOption(o => o.setName("role").setDescription("The role to remove").setRequired(true))
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();

    if (sub === "add") {
      await interaction.deferReply({ ephemeral: true });
      const user = interaction.options.getUser("user", true);
      const role = interaction.options.getRole("role", true);
      const durationStr = interaction.options.getString("duration", true);
      const reason = interaction.options.getString("reason") ?? "Timed role assigned by moderator";

      const durationMs = parseDurationMs(durationStr);
      if (!durationMs) {
        await interaction.editReply("Invalid duration. Use e.g. `30m`, `2h`, `7d`.");
        return;
      }

      const expiresAt = new Date(Date.now() + durationMs);

      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) {
        await interaction.editReply("Member not found in this server.");
        return;
      }

      try {
        await member.roles.add(role.id, reason);
      } catch {
        await interaction.editReply("Failed to add the role. Make sure I have a higher role than the target role and have Manage Roles permission.");
        return;
      }

      const existing = await db.select().from(timedRolesTable).where(
        and(
          eq(timedRolesTable.guildId, interaction.guild.id),
          eq(timedRolesTable.userId, user.id),
          eq(timedRolesTable.roleId, role.id)
        )
      );

      if (existing.length > 0) {
        await db.update(timedRolesTable).set({ expiresAt }).where(eq(timedRolesTable.id, existing[0].id));
      } else {
        await db.insert(timedRolesTable).values({
          id: randomUUID(),
          guildId: interaction.guild.id,
          userId: user.id,
          roleId: role.id,
          expiresAt,
          createdBy: interaction.user.id,
        });
      }

      const timeStr = `<t:${Math.floor(expiresAt.getTime() / 1000)}:R>`;
      await interaction.editReply(`✅ Gave <@${user.id}> the <@&${role.id}> role until ${timeStr}.`);
    }

    if (sub === "list") {
      await interaction.deferReply({ ephemeral: true });
      const now = new Date();
      const rows = await db.select().from(timedRolesTable).where(
        and(eq(timedRolesTable.guildId, interaction.guild.id), gt(timedRolesTable.expiresAt, now))
      );

      if (rows.length === 0) {
        await interaction.editReply("No active timed roles.");
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle("⏰ Active Timed Roles")
        .setColor(0x5865f2)
        .setDescription(rows.map(r => {
          const exp = `<t:${Math.floor(new Date(r.expiresAt).getTime() / 1000)}:R>`;
          return `• <@${r.userId}> → <@&${r.roleId}> expires ${exp}`;
        }).join("\n"));

      await interaction.editReply({ embeds: [embed] });
    }

    if (sub === "remove") {
      await interaction.deferReply({ ephemeral: true });
      const user = interaction.options.getUser("user", true);
      const role = interaction.options.getRole("role", true);

      const rows = await db.select().from(timedRolesTable).where(
        and(
          eq(timedRolesTable.guildId, interaction.guild.id),
          eq(timedRolesTable.userId, user.id),
          eq(timedRolesTable.roleId, role.id)
        )
      );

      if (rows.length === 0) {
        await interaction.editReply("No timed role found for that user and role.");
        return;
      }

      await db.delete(timedRolesTable).where(eq(timedRolesTable.id, rows[0].id));

      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (member) {
        await member.roles.remove(role.id, "Timed role removed early by moderator").catch(() => {});
      }

      await interaction.editReply(`✅ Removed timed role <@&${role.id}> from <@${user.id}>.`);
    }
  },
};
