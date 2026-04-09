import { type Client, Events, type MessageReaction, type PartialMessageReaction, type User, type PartialUser, type GuildMember } from "discord.js";
import { db } from "@workspace/db";
import { reactionRolesTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { logger } from "../../lib/logger";

function normalizeEmoji(emoji: MessageReaction["emoji"]): string {
  if (emoji.id) return `<:${emoji.name}:${emoji.id}>`;
  return emoji.name ?? "";
}

async function resolveReaction(reaction: MessageReaction | PartialMessageReaction) {
  if (reaction.partial) {
    try { return await reaction.fetch(); } catch { return null; }
  }
  return reaction;
}

async function resolveUser(user: User | PartialUser) {
  if (user.partial) {
    try { return await user.fetch(); } catch { return null; }
  }
  return user;
}

export function registerReactionRoleEvents(client: Client) {
  client.on(Events.MessageReactionAdd, async (rawReaction, rawUser) => {
    const reaction = await resolveReaction(rawReaction);
    const user = await resolveUser(rawUser);
    if (!reaction || !user || user.bot) return;

    const message = reaction.message;
    if (!message.guild) return;

    const emojiStr = normalizeEmoji(reaction.emoji);

    const rows = await db.select().from(reactionRolesTable).where(
      and(
        eq(reactionRolesTable.messageId, message.id),
        eq(reactionRolesTable.emoji, emojiStr)
      )
    );

    if (rows.length === 0) return;

    const row = rows[0];
    try {
      const member = await message.guild.members.fetch(user.id);
      if (!member.roles.cache.has(row.roleId)) {
        await member.roles.add(row.roleId, "Reaction role");
      }
    } catch (err) {
      logger.error({ err, messageId: message.id, emoji: emojiStr }, "Error assigning reaction role");
    }
  });

  client.on(Events.MessageReactionRemove, async (rawReaction, rawUser) => {
    const reaction = await resolveReaction(rawReaction);
    const user = await resolveUser(rawUser);
    if (!reaction || !user || user.bot) return;

    const message = reaction.message;
    if (!message.guild) return;

    const emojiStr = normalizeEmoji(reaction.emoji);

    const rows = await db.select().from(reactionRolesTable).where(
      and(
        eq(reactionRolesTable.messageId, message.id),
        eq(reactionRolesTable.emoji, emojiStr)
      )
    );

    if (rows.length === 0) return;

    const row = rows[0];
    try {
      const member = await message.guild.members.fetch(user.id);
      if (member.roles.cache.has(row.roleId)) {
        await member.roles.remove(row.roleId, "Reaction role removed");
      }
    } catch (err) {
      logger.error({ err, messageId: message.id, emoji: emojiStr }, "Error removing reaction role");
    }
  });
}
