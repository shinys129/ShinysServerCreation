import { Router, type Request, type Response, type NextFunction } from "express";
import { db } from "@workspace/db";
import {
  guildsTable,
  guildSettingsTable,
  commandLogsTable,
  embedTemplatesTable,
  tagsTable,
  giveawaysTable,
  pollsTable,
  pollOptionsTable,
  pollVotesTable,
  automodRulesTable,
  reactionRolesTable,
  stickyMessagesTable,
  scheduledMessagesTable,
} from "@workspace/db";
import { eq, desc, and } from "drizzle-orm";
import { getClient } from "../../bot/client";
import { logger } from "../../lib/logger";

const router = Router();

function str(v: string | string[] | undefined): string {
  if (Array.isArray(v)) return v[0] ?? "";
  return v ?? "";
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session?.user) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  next();
}

function requireGuildAccess(req: Request, res: Response, next: NextFunction) {
  if (!req.session?.user) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const guildId = str(req.params.guildId);
  const userGuilds = req.session.user!.guilds ?? [];
  const hasAdminAccess = userGuilds.some(
    (g: { id: string; permissions: string }) => g.id === guildId && (BigInt(g.permissions) & BigInt(0x8)) !== BigInt(0)
  );
  if (!hasAdminAccess) {
    res.status(403).json({ error: "You do not have administrator access to this server" });
    return;
  }
  next();
}

router.get("/guilds", requireAuth, async (req: Request, res: Response) => {
  try {
    const userGuilds: any[] = req.session.user!.guilds ?? [];
    const client = getClient();
    const botGuildIds = new Set(client.guilds.cache.keys());

    const managedGuilds = userGuilds.filter(g => {
      const isAdmin = (BigInt(g.permissions) & BigInt(0x8)) !== BigInt(0);
      return isAdmin && botGuildIds.has(g.id);
    });

    const dbGuilds = await db.select().from(guildsTable);
    const dbMap = new Map(dbGuilds.map(g => [g.id, g]));

    const result = managedGuilds.map(g => ({
      id: g.id,
      name: g.name,
      icon: g.icon,
      botPresent: botGuildIds.has(g.id),
      dbInfo: dbMap.get(g.id) ?? null,
    }));

    res.json(result);
  } catch (err) {
    logger.error({ err }, "Error fetching guilds");
    res.status(500).json({ error: "Failed to fetch guilds" });
  }
});

router.get("/guilds/:guildId/health", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);

  try {
    const client = getClient();
    const guild = client.guilds.cache.get(guildId);
    if (!guild) {
      res.status(404).json({ error: "Bot is not in this server" });
      return;
    }

    const channels = await guild.channels.fetch();
    const invites = await guild.invites.fetch();

    const deadChannels: { id: string; name: string; lastActive: string | null }[] = [];
    const noTopicChannels: { id: string; name: string }[] = [];
    const permHoles: { id: string; name: string; issue: string }[] = [];

    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;

    for (const [, channel] of channels) {
      if (!channel || channel.type !== 0) continue;
      const tc = channel as import("discord.js").TextChannel;

      if (!tc.topic || tc.topic.trim() === "") noTopicChannels.push({ id: channel.id, name: tc.name });

      const everyonePerms = tc.permissionOverwrites?.cache?.get(guild.roles.everyone.id);
      if (everyonePerms?.allow?.has("ManageMessages")) {
        permHoles.push({ id: channel.id, name: tc.name, issue: "@everyone has ManageMessages" });
      }

      try {
        const lastMessages = await tc.messages.fetch({ limit: 1 }).catch(() => null);
        const lastMessage = lastMessages?.first();
        if (!lastMessage || lastMessage.createdTimestamp < thirtyDaysAgo) {
          deadChannels.push({
            id: channel.id,
            name: tc.name,
            lastActive: lastMessage ? new Date(lastMessage.createdTimestamp).toISOString() : null,
          });
        }
      } catch {
      }
    }

    const infiniteInvites = invites
      .filter(inv => inv.maxAge === 0 && inv.maxUses === 0)
      .map(inv => ({
        code: inv.code,
        inviter: inv.inviter?.tag ?? "Unknown",
        uses: inv.uses ?? 0,
        channelId: inv.channelId,
      }));

    res.json({
      deadChannels,
      noTopicChannels,
      permHoles,
      infiniteInvites,
      scannedAt: new Date().toISOString(),
    });
  } catch (err) {
    logger.error({ err }, "Error running health scan");
    res.status(500).json({ error: "Health scan failed" });
  }
});

router.get("/guilds/:guildId/settings", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);
  try {
    const settings = await db.select().from(guildSettingsTable).where(eq(guildSettingsTable.guildId, guildId));
    res.json(settings[0] ?? { guildId });
  } catch (err) {
    logger.error({ err }, "Error fetching settings");
    res.status(500).json({ error: "Failed to fetch settings" });
  }
});

router.patch("/guilds/:guildId/settings", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);
  const updates = req.body;
  const allowedKeys = [
    "logChannelId", "welcomeChannelId", "welcomeMessage", "welcomeEmbedConfig",
    "leaveMessage", "leaveEmbedConfig", "autoRoleId", "birthdayChannelId",
    "verificationRoleId", "verificationChannelId", "verificationMode",
    "tempVcCategoryId", "tempVcChannelId", "prefix",
  ];
  type SettingsUpdate = Partial<Omit<typeof guildSettingsTable.$inferInsert, "guildId">>;
  const safeUpdates: SettingsUpdate = {};
  for (const key of allowedKeys) {
    if (key in updates) (safeUpdates as Record<string, unknown>)[key] = updates[key];
  }
  try {
    await db.insert(guildSettingsTable)
      .values({ guildId, ...safeUpdates, updatedAt: new Date() })
      .onConflictDoUpdate({ target: guildSettingsTable.guildId, set: { ...safeUpdates, updatedAt: new Date() } });
    const settings = await db.select().from(guildSettingsTable).where(eq(guildSettingsTable.guildId, guildId));
    res.json(settings[0]);
  } catch (err) {
    logger.error({ err }, "Error updating settings");
    res.status(500).json({ error: "Failed to update settings" });
  }
});

router.get("/guilds/:guildId/logs", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);
  const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
  try {
    const logs = await db.select().from(commandLogsTable)
      .where(eq(commandLogsTable.guildId, guildId))
      .orderBy(desc(commandLogsTable.executedAt))
      .limit(limit);
    res.json(logs);
  } catch (err) {
    logger.error({ err }, "Error fetching logs");
    res.status(500).json({ error: "Failed to fetch logs" });
  }
});

router.get("/guilds/:guildId/embeds", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);
  try {
    const templates = await db.select().from(embedTemplatesTable).where(eq(embedTemplatesTable.guildId, guildId));
    res.json(templates);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch embed templates" });
  }
});

router.post("/guilds/:guildId/embeds", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);
  const { randomUUID } = await import("crypto");
  try {
    const id = randomUUID();
    const { name, title, description, color, imageUrl, thumbnailUrl, authorName, footerText, timestamp } = req.body;
    if (!name || typeof name !== "string") { res.status(400).json({ error: "name is required" }); return; }
    await db.insert(embedTemplatesTable).values({
      id, guildId, createdBy: req.session.user!.id, name,
      title: title ?? null, description: description ?? null,
      color: color ?? null, imageUrl: imageUrl ?? null,
      thumbnailUrl: thumbnailUrl ?? null, authorName: authorName ?? null,
      footerText: footerText ?? null, timestamp: timestamp ?? false,
    });
    const templates = await db.select().from(embedTemplatesTable).where(eq(embedTemplatesTable.guildId, guildId));
    res.json(templates.find(t => t.id === id));
  } catch (err) {
    logger.error({ err }, "Error creating embed template");
    res.status(500).json({ error: "Failed to create embed template" });
  }
});

router.delete("/guilds/:guildId/embeds/:id", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId); const id = str(req.params.id);
  try {
    await db.delete(embedTemplatesTable).where(and(eq(embedTemplatesTable.id, id), eq(embedTemplatesTable.guildId, guildId)));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete template" });
  }
});

router.post("/guilds/:guildId/embeds/:id/send", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId); const id = str(req.params.id);
  const { channelId } = req.body;
  if (!channelId) { res.status(400).json({ error: "channelId is required" }); return; }
  try {
    const templates = await db.select().from(embedTemplatesTable).where(
      and(eq(embedTemplatesTable.id, id), eq(embedTemplatesTable.guildId, guildId))
    );
    if (templates.length === 0) { res.status(404).json({ error: "Template not found" }); return; }
    const tmpl = templates[0];
    const { EmbedBuilder } = await import("discord.js");
    const client = getClient();
    const guild = client.guilds.cache.get(guildId);
    if (!guild) { res.status(404).json({ error: "Bot is not in this server" }); return; }
    const fetchedChannel = await guild.channels.fetch(channelId).catch(() => null);
    if (!fetchedChannel || !("send" in fetchedChannel)) { res.status(404).json({ error: "Channel not found or not a text channel" }); return; }
    const channel = fetchedChannel as import("discord.js").TextChannel;
    const embed = new EmbedBuilder();
    if (tmpl.title) embed.setTitle(tmpl.title);
    if (tmpl.description) embed.setDescription(tmpl.description);
    if (tmpl.color) embed.setColor(parseInt(tmpl.color.replace("#", ""), 16) as number);
    if (tmpl.imageUrl) embed.setImage(tmpl.imageUrl);
    if (tmpl.thumbnailUrl) embed.setThumbnail(tmpl.thumbnailUrl);
    if (tmpl.authorName) embed.setAuthor({ name: tmpl.authorName, iconURL: tmpl.authorIconUrl ?? undefined });
    if (tmpl.footerText) embed.setFooter({ text: tmpl.footerText, iconURL: tmpl.footerIconUrl ?? undefined });
    const msg = await channel.send({ embeds: [embed] });
    res.json({ messageId: msg.id });
  } catch (err) {
    logger.error({ err }, "Error sending embed");
    res.status(500).json({ error: "Failed to send embed" });
  }
});

router.get("/guilds/:guildId/tags", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);
  try {
    const tags = await db.select().from(tagsTable).where(eq(tagsTable.guildId, guildId));
    res.json(tags);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch tags" });
  }
});

router.get("/guilds/:guildId/giveaways", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);
  try {
    const items = await db.select().from(giveawaysTable)
      .where(eq(giveawaysTable.guildId, guildId))
      .orderBy(desc(giveawaysTable.createdAt));
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch giveaways" });
  }
});

router.get("/guilds/:guildId/automod", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);
  try {
    const rules = await db.select().from(automodRulesTable).where(eq(automodRulesTable.guildId, guildId));
    res.json(rules);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch automod rules" });
  }
});

router.get("/guilds/:guildId/reaction-roles", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);
  try {
    const rows = await db.select().from(reactionRolesTable).where(eq(reactionRolesTable.guildId, guildId));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch reaction roles" });
  }
});

router.get("/guilds/:guildId/sticky", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);
  try {
    const rows = await db.select().from(stickyMessagesTable).where(eq(stickyMessagesTable.guildId, guildId));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch sticky messages" });
  }
});

router.get("/guilds/:guildId/channels", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);
  try {
    const client = getClient();
    const guild = client.guilds.cache.get(guildId);
    if (!guild) { res.json([]); return; }
    const channels = guild.channels.cache
      .filter(c => c.type === 0)
      .map(c => {
        const gc = c as import("discord.js").GuildChannel;
        return { id: gc.id, name: gc.name, parentId: (gc as import("discord.js").TextChannel).parentId ?? null };
      });
    res.json(channels);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch channels" });
  }
});

router.put("/guilds/:guildId/automod/:ruleType", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId); const ruleType = str(req.params.ruleType);
  const { action, config, enabled } = req.body;
  if (!action || !config) { res.status(400).json({ error: "action and config are required" }); return; }
  try {
    const existing = await db.select().from(automodRulesTable).where(and(eq(automodRulesTable.guildId, guildId), eq(automodRulesTable.ruleType, ruleType)));
    if (existing.length > 0) {
      await db.update(automodRulesTable).set({ action, config, enabled: enabled ?? true }).where(eq(automodRulesTable.id, existing[0].id));
      res.json({ id: existing[0].id, ruleType, action, config, enabled: enabled ?? true });
    } else {
      const { randomUUID } = await import("crypto");
      const id = randomUUID();
      await db.insert(automodRulesTable).values({ id, guildId, ruleType, action, config, enabled: enabled ?? true, createdBy: req.session.user!.id });
      res.status(201).json({ id, ruleType, action, config, enabled: enabled ?? true });
    }
  } catch (err) {
    logger.error({ err }, "Failed to upsert automod rule");
    res.status(500).json({ error: "Failed to save automod rule" });
  }
});

router.patch("/guilds/:guildId/automod/:ruleType/toggle", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId); const ruleType = str(req.params.ruleType);
  const { enabled } = req.body;
  if (typeof enabled !== "boolean") { res.status(400).json({ error: "enabled (boolean) is required" }); return; }
  try {
    await db.update(automodRulesTable).set({ enabled }).where(and(eq(automodRulesTable.guildId, guildId), eq(automodRulesTable.ruleType, ruleType)));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to toggle automod rule" });
  }
});

router.delete("/guilds/:guildId/automod/:ruleType", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId); const ruleType = str(req.params.ruleType);
  try {
    await db.delete(automodRulesTable).where(and(eq(automodRulesTable.guildId, guildId), eq(automodRulesTable.ruleType, ruleType)));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete automod rule" });
  }
});

router.get("/guilds/:guildId/polls", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);
  try {
    const polls = await db.select().from(pollsTable).where(eq(pollsTable.guildId, guildId)).orderBy(desc(pollsTable.createdAt));
    const result = await Promise.all(polls.map(async p => {
      const options = await db.select().from(pollOptionsTable).where(eq(pollOptionsTable.pollId, p.id));
      const votes = await db.select().from(pollVotesTable).where(eq(pollVotesTable.pollId, p.id));
      return { ...p, options: options.map(o => ({ ...o, votes: votes.filter(v => v.optionId === o.id).length })) };
    }));
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch polls" });
  }
});

router.post("/guilds/:guildId/polls/:pollId/end", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId); const pollId = str(req.params.pollId);
  try {
    const polls = await db.select().from(pollsTable).where(and(eq(pollsTable.id, pollId), eq(pollsTable.guildId, guildId)));
    if (polls.length === 0) { res.status(404).json({ error: "Poll not found" }); return; }
    await db.update(pollsTable).set({ ended: true }).where(eq(pollsTable.id, pollId));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to end poll" });
  }
});

router.delete("/guilds/:guildId/polls/:pollId", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId); const pollId = str(req.params.pollId);
  try {
    const polls = await db.select().from(pollsTable).where(and(eq(pollsTable.id, pollId), eq(pollsTable.guildId, guildId)));
    if (polls.length === 0) { res.status(404).json({ error: "Poll not found" }); return; }
    await db.delete(pollsTable).where(eq(pollsTable.id, pollId));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete poll" });
  }
});

router.get("/guilds/:guildId/schedules", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);
  try {
    const rows = await db.select().from(scheduledMessagesTable).where(eq(scheduledMessagesTable.guildId, guildId)).orderBy(desc(scheduledMessagesTable.nextRunAt));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch scheduled messages" });
  }
});

router.post("/guilds/:guildId/schedules", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId);
  const { channelId, content, nextRunAt, recurring, cronExpression } = req.body;
  if (!channelId || !content || !nextRunAt) { res.status(400).json({ error: "channelId, content, nextRunAt are required" }); return; }
  try {
    const { randomUUID } = await import("crypto");
    const id = randomUUID();
    await db.insert(scheduledMessagesTable).values({
      id,
      guildId,
      channelId,
      content,
      nextRunAt: new Date(nextRunAt),
      recurring: recurring ?? false,
      cronExpression: cronExpression ?? null,
      createdBy: req.session.user!.id,
    });
    res.status(201).json({ id });
  } catch (err) {
    logger.error({ err }, "Failed to create scheduled message");
    res.status(500).json({ error: "Failed to create scheduled message" });
  }
});

router.put("/guilds/:guildId/schedules/:scheduleId", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId); const scheduleId = str(req.params.scheduleId);
  const { channelId, content, nextRunAt, recurring, cronExpression } = req.body;
  try {
    const rows = await db.select().from(scheduledMessagesTable).where(and(eq(scheduledMessagesTable.id, scheduleId), eq(scheduledMessagesTable.guildId, guildId)));
    if (rows.length === 0) { res.status(404).json({ error: "Scheduled message not found" }); return; }
    await db.update(scheduledMessagesTable).set({
      ...(channelId && { channelId }),
      ...(content && { content }),
      ...(nextRunAt && { nextRunAt: new Date(nextRunAt) }),
      ...(typeof recurring === "boolean" && { recurring }),
      ...(cronExpression !== undefined && { cronExpression }),
    }).where(eq(scheduledMessagesTable.id, scheduleId));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to update scheduled message" });
  }
});

router.delete("/guilds/:guildId/schedules/:scheduleId", requireGuildAccess, async (req: Request, res: Response) => {
  const guildId = str(req.params.guildId); const scheduleId = str(req.params.scheduleId);
  try {
    const rows = await db.select().from(scheduledMessagesTable).where(and(eq(scheduledMessagesTable.id, scheduleId), eq(scheduledMessagesTable.guildId, guildId)));
    if (rows.length === 0) { res.status(404).json({ error: "Scheduled message not found" }); return; }
    await db.delete(scheduledMessagesTable).where(eq(scheduledMessagesTable.id, scheduleId));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete scheduled message" });
  }
});

export default router;
