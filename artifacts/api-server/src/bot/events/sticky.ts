import { type Client, Events, ChannelType, type TextChannel, type Message } from "discord.js";
import { db } from "@workspace/db";
import { stickyMessagesTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { buildStickyContent } from "../commands/sticky";
import { logger } from "../../lib/logger";

const repostCooldowns = new Map<string, NodeJS.Timeout>();

export function registerStickyEvents(client: Client) {
  client.on(Events.MessageCreate, async (message: Message) => {
    if (!message.guild || message.author.bot) return;
    if (message.channel.type !== ChannelType.GuildText) return;

    const channelId = message.channel.id;

    if (repostCooldowns.has(channelId)) return;

    const rows = await db.select().from(stickyMessagesTable).where(
      and(
        eq(stickyMessagesTable.guildId, message.guild.id),
        eq(stickyMessagesTable.channelId, channelId)
      )
    );

    if (rows.length === 0) return;

    const sticky = rows[0];

    repostCooldowns.set(channelId, setTimeout(async () => {
      repostCooldowns.delete(channelId);

      try {
        if (sticky.lastMessageId) {
          const old = await (message.channel as TextChannel).messages.fetch(sticky.lastMessageId).catch(() => null);
          if (old) await old.delete().catch(() => {});
        }

        const content = buildStickyContent(sticky.content, sticky.title, sticky.color);
        const sent = typeof content === "string"
          ? await (message.channel as TextChannel).send(content)
          : await (message.channel as TextChannel).send({ embeds: [content] });

        await db.update(stickyMessagesTable)
          .set({ lastMessageId: sent.id })
          .where(eq(stickyMessagesTable.id, sticky.id));
      } catch (err) {
        logger.error({ err, channelId }, "Error reposting sticky message");
      }
    }, 1500));
  });
}
