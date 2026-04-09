import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  ChannelType,
  type TextChannel,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { reactionRolesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { randomUUID } from "crypto";
import { logger } from "../../lib/logger";

export const reactionRole: Command = {
  data: new SlashCommandBuilder()
    .setName("reaction-role")
    .setDescription("Set up emoji reaction roles on any message")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand(sc =>
      sc.setName("add")
        .setDescription("Add a reaction role to a message")
        .addStringOption(o =>
          o.setName("message-link")
            .setDescription("Message link or ID (right-click a message → Copy Message Link)")
            .setRequired(true)
        )
        .addStringOption(o =>
          o.setName("emoji")
            .setDescription("Emoji to react with (e.g. 🎮 or custom :emoji:)")
            .setRequired(true)
        )
        .addRoleOption(o =>
          o.setName("role")
            .setDescription("Role to give when reacted")
            .setRequired(true)
        )
    )
    .addSubcommand(sc =>
      sc.setName("remove")
        .setDescription("Remove a reaction role from a message")
        .addStringOption(o =>
          o.setName("message-link")
            .setDescription("Message link or ID")
            .setRequired(true)
        )
        .addStringOption(o =>
          o.setName("emoji")
            .setDescription("Emoji to remove")
            .setRequired(true)
        )
    )
    .addSubcommand(sc =>
      sc.setName("list")
        .setDescription("List all reaction roles in this server")
    )
    .addSubcommand(sc =>
      sc.setName("create")
        .setDescription("Create a new embed message with reaction roles built in")
        .addChannelOption(o =>
          o.setName("channel")
            .setDescription("Channel to post the role menu in")
            .setRequired(true)
        )
        .addStringOption(o =>
          o.setName("title")
            .setDescription("Title of the role menu embed")
            .setRequired(true)
        )
        .addStringOption(o =>
          o.setName("description")
            .setDescription("Description / instructions text")
            .setRequired(true)
        )
        .addStringOption(o =>
          o.setName("color")
            .setDescription("Embed color (hex, e.g. #5865F2)")
            .setRequired(false)
        )
        .addStringOption(o =>
          o.setName("roles")
            .setDescription("Comma-separated pairs: emoji=@role, emoji2=@role2 (e.g. 🎮=GamersRole,🎵=MusicRole)")
            .setRequired(false)
        )
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();

    if (sub === "add") {
      await interaction.deferReply({ ephemeral: true });

      const messageRef = interaction.options.getString("message-link", true);
      const emoji = interaction.options.getString("emoji", true).trim();
      const role = interaction.options.getRole("role", true);

      const { channelId, messageId } = parseMessageRef(messageRef, interaction.channelId);
      if (!channelId || !messageId) {
        await interaction.editReply("Invalid message link. Right-click a message → Copy Message Link.");
        return;
      }

      try {
        const channel = await interaction.guild.channels.fetch(channelId) as TextChannel;
        const message = await channel.messages.fetch(messageId);

        const existing = await db.select().from(reactionRolesTable).where(
          and(
            eq(reactionRolesTable.messageId, messageId),
            eq(reactionRolesTable.emoji, emoji)
          )
        );
        if (existing.length > 0) {
          await interaction.editReply(`That emoji already has a reaction role on that message. Remove it first.`);
          return;
        }

        await db.insert(reactionRolesTable).values({
          id: randomUUID(),
          guildId: interaction.guild.id,
          channelId,
          messageId,
          emoji,
          roleId: role.id,
        });

        await message.react(emoji);

        await interaction.editReply(
          `✅ Done! When members react with **${emoji}** on [that message](${message.url}), they'll receive <@&${role.id}>.`
        );
      } catch (err) {
        logger.error({ err }, "Error adding reaction role");
        await interaction.editReply("Failed to set up reaction role. Make sure I can see the channel and react to messages.");
      }
    }

    else if (sub === "remove") {
      await interaction.deferReply({ ephemeral: true });

      const messageRef = interaction.options.getString("message-link", true);
      const emoji = interaction.options.getString("emoji", true).trim();

      const { channelId, messageId } = parseMessageRef(messageRef, interaction.channelId);
      if (!channelId || !messageId) {
        await interaction.editReply("Invalid message link.");
        return;
      }

      const deleted = await db.delete(reactionRolesTable).where(
        and(
          eq(reactionRolesTable.messageId, messageId),
          eq(reactionRolesTable.emoji, emoji)
        )
      );

      try {
        const channel = await interaction.guild.channels.fetch(channelId) as TextChannel;
        const message = await channel.messages.fetch(messageId);
        await message.reactions.cache.get(emoji)?.remove();
      } catch {}

      await interaction.editReply(`✅ Removed the **${emoji}** reaction role from that message.`);
    }

    else if (sub === "list") {
      await interaction.deferReply({ ephemeral: true });

      const rows = await db.select().from(reactionRolesTable)
        .where(eq(reactionRolesTable.guildId, interaction.guild.id));

      if (rows.length === 0) {
        await interaction.editReply("No reaction roles configured in this server.");
        return;
      }

      const grouped = new Map<string, typeof rows>();
      for (const row of rows) {
        const key = `${row.channelId}/${row.messageId}`;
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key)!.push(row);
      }

      const embed = new EmbedBuilder()
        .setTitle(`🎭 Reaction Roles (${rows.length} total)`)
        .setColor(0x5865f2)
        .setTimestamp();

      for (const [key, items] of grouped) {
        const [chId, msgId] = key.split("/");
        const msgLink = `https://discord.com/channels/${interaction.guild.id}/${chId}/${msgId}`;
        const lines = items.map(i => `${i.emoji} → <@&${i.roleId}>`).join("\n");
        embed.addFields({
          name: `<#${chId}> — [message](${msgLink})`,
          value: lines,
          inline: false,
        });
      }

      await interaction.editReply({ embeds: [embed] });
    }

    else if (sub === "create") {
      await interaction.deferReply({ ephemeral: true });

      const channelOption = interaction.options.getChannel("channel", true);
      const title = interaction.options.getString("title", true);
      const description = interaction.options.getString("description", true);
      const colorStr = interaction.options.getString("color") ?? "#5865F2";
      const rolesStr = interaction.options.getString("roles");

      let colorNum = 0x5865f2;
      try { colorNum = parseInt(colorStr.replace("#", ""), 16); } catch {}

      const embed = new EmbedBuilder()
        .setTitle(title)
        .setDescription(description)
        .setColor(colorNum as number)
        .setFooter({ text: "React with an emoji below to receive a role" });

      if (rolesStr) {
        const pairs = rolesStr.split(",").map(s => s.trim()).filter(Boolean);
        const fieldLines: string[] = [];
        for (const pair of pairs) {
          const [emojiPart, rolePart] = pair.split("=").map(s => s.trim());
          if (emojiPart && rolePart) {
            const roleName = rolePart.replace(/^@/, "");
            const role = interaction.guild.roles.cache.find(
              r => r.name.toLowerCase() === roleName.toLowerCase()
            );
            if (role) {
              fieldLines.push(`${emojiPart} — <@&${role.id}>`);
            }
          }
        }
        if (fieldLines.length > 0) {
          embed.addFields({ name: "Available Roles", value: fieldLines.join("\n") });
        }
      }

      const channel = await interaction.guild.channels.fetch(channelOption.id) as TextChannel;
      const message = await channel.send({ embeds: [embed] });

      if (rolesStr) {
        const pairs = rolesStr.split(",").map(s => s.trim()).filter(Boolean);
        const added: string[] = [];
        for (const pair of pairs) {
          const [emojiPart, rolePart] = pair.split("=").map(s => s.trim());
          if (!emojiPart || !rolePart) continue;
          const roleName = rolePart.replace(/^@/, "");
          const role = interaction.guild.roles.cache.find(
            r => r.name.toLowerCase() === roleName.toLowerCase()
          );
          if (!role) continue;

          try {
            await message.react(emojiPart);
            await db.insert(reactionRolesTable).values({
              id: randomUUID(),
              guildId: interaction.guild.id,
              channelId: channel.id,
              messageId: message.id,
              emoji: emojiPart,
              roleId: role.id,
            });
            added.push(`${emojiPart} → ${role.name}`);
          } catch (err) {
            logger.error({ err }, `Failed to add reaction ${emojiPart}`);
          }
        }

        await interaction.editReply(
          `✅ Role menu posted in <#${channel.id}>!\n\nReaction roles configured:\n${added.map(a => `• ${a}`).join("\n")}\n\nYou can add more with \`/reaction-role add\`.`
        );
      } else {
        await interaction.editReply(
          `✅ Role menu posted in <#${channel.id}>!\n\nNow add reaction roles to it using:\n\`/reaction-role add message-link:${message.url} emoji:🎮 role:@YourRole\``
        );
      }
    }
  },
};

function parseMessageRef(ref: string, fallbackChannelId: string): { channelId: string; messageId: string } {
  if (ref.includes("/")) {
    const parts = ref.split("/");
    return {
      channelId: parts[parts.length - 2] ?? fallbackChannelId,
      messageId: parts[parts.length - 1] ?? "",
    };
  }
  return { channelId: fallbackChannelId, messageId: ref };
}
