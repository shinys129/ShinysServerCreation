import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  ChannelType,
  type TextChannel,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { stickyMessagesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { randomUUID } from "crypto";
import { logger } from "../../lib/logger";

export const sticky: Command = {
  data: new SlashCommandBuilder()
    .setName("sticky")
    .setDescription("Set a sticky message that stays at the bottom of a channel")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addSubcommand(sc =>
      sc.setName("set")
        .setDescription("Set a sticky message in a channel")
        .addChannelOption(o =>
          o.setName("channel")
            .setDescription("Channel to add the sticky message to")
            .setRequired(true)
        )
        .addStringOption(o =>
          o.setName("content")
            .setDescription("The message content to keep pinned at the bottom")
            .setRequired(true)
        )
        .addStringOption(o =>
          o.setName("title")
            .setDescription("Optional embed title (makes the sticky an embed)")
            .setRequired(false)
        )
        .addStringOption(o =>
          o.setName("color")
            .setDescription("Embed color (hex, e.g. #5865F2). Only applies when title is set.")
            .setRequired(false)
        )
    )
    .addSubcommand(sc =>
      sc.setName("remove")
        .setDescription("Remove the sticky message from a channel")
        .addChannelOption(o =>
          o.setName("channel")
            .setDescription("Channel to remove the sticky from")
            .setRequired(true)
        )
    )
    .addSubcommand(sc =>
      sc.setName("list")
        .setDescription("List all sticky messages in this server")
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    await interaction.deferReply({ ephemeral: true });
    const sub = interaction.options.getSubcommand();

    if (sub === "set") {
      const channelOption = interaction.options.getChannel("channel", true);
      const content = interaction.options.getString("content", true);
      const title = interaction.options.getString("title");
      const color = interaction.options.getString("color") ?? "#fee75c";

      const channel = await interaction.guild.channels.fetch(channelOption.id).catch(() => null) as TextChannel | null;
      if (!channel || channel.type !== ChannelType.GuildText) {
        await interaction.editReply("Please select a text channel.");
        return;
      }

      const existing = await db.select().from(stickyMessagesTable)
        .where(and(
          eq(stickyMessagesTable.guildId, interaction.guild.id),
          eq(stickyMessagesTable.channelId, channel.id)
        ));

      if (existing.length > 0 && existing[0].lastMessageId) {
        try {
          const old = await channel.messages.fetch(existing[0].lastMessageId);
          await old.delete();
        } catch {}
      }

      const stickyContent = buildStickyContent(content, title, color);
      const sent = typeof stickyContent === "string"
        ? await channel.send(stickyContent)
        : await channel.send({ embeds: [stickyContent] });

      if (existing.length > 0) {
        await db.update(stickyMessagesTable).set({
          content,
          lastMessageId: sent.id,
          title: title ?? null,
          color,
          updatedAt: new Date(),
        }).where(eq(stickyMessagesTable.id, existing[0].id));
      } else {
        await db.insert(stickyMessagesTable).values({
          id: randomUUID(),
          guildId: interaction.guild.id,
          channelId: channel.id,
          content,
          title: title ?? null,
          color,
          lastMessageId: sent.id,
          createdBy: interaction.user.id,
        });
      }

      await interaction.editReply(`✅ Sticky message set in <#${channel.id}>. It will re-post itself at the bottom whenever someone sends a message.`);
    }

    else if (sub === "remove") {
      const channelOption = interaction.options.getChannel("channel", true);

      const existing = await db.select().from(stickyMessagesTable)
        .where(and(
          eq(stickyMessagesTable.guildId, interaction.guild.id),
          eq(stickyMessagesTable.channelId, channelOption.id)
        ));

      if (existing.length === 0) {
        await interaction.editReply("No sticky message found in that channel.");
        return;
      }

      if (existing[0].lastMessageId) {
        try {
          const channel = await interaction.guild.channels.fetch(channelOption.id) as TextChannel;
          const old = await channel.messages.fetch(existing[0].lastMessageId);
          await old.delete();
        } catch {}
      }

      await db.delete(stickyMessagesTable).where(eq(stickyMessagesTable.id, existing[0].id));
      await interaction.editReply(`✅ Sticky message removed from <#${channelOption.id}>.`);
    }

    else if (sub === "list") {
      const stickies = await db.select().from(stickyMessagesTable)
        .where(eq(stickyMessagesTable.guildId, interaction.guild.id));

      if (stickies.length === 0) {
        await interaction.editReply("No sticky messages configured in this server.");
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle(`📌 Sticky Messages (${stickies.length})`)
        .setColor(0x5865f2)
        .setDescription(stickies.map(s =>
          `• <#${s.channelId}> — "${s.content.slice(0, 60)}${s.content.length > 60 ? "..." : ""}"`
        ).join("\n"));

      await interaction.editReply({ embeds: [embed] });
    }
  },
};

export function buildStickyContent(content: string, title: string | null | undefined, color: string | null | undefined): EmbedBuilder | string {
  if (title) {
    let colorNum = 0xfee75c;
    try { colorNum = parseInt((color ?? "#fee75c").replace("#", ""), 16); } catch {}
    return new EmbedBuilder()
      .setTitle(`📌 ${title}`)
      .setDescription(content)
      .setColor(colorNum as number);
  }
  return `📌 **Sticky:** ${content}`;
}
