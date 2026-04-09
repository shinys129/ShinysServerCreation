import { pgTable, text, timestamp, integer, boolean, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { guildsTable } from "./guilds";

export const tagsTable = pgTable("tags", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guildsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  content: text("content").notNull(),
  embedData: jsonb("embed_data"),
  createdBy: text("created_by").notNull(),
  uses: integer("uses").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const scheduledMessagesTable = pgTable("scheduled_messages", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guildsTable.id, { onDelete: "cascade" }),
  channelId: text("channel_id").notNull(),
  content: text("content"),
  embedTemplateId: text("embed_template_id"),
  cronExpression: text("cron_expression"),
  nextRunAt: timestamp("next_run_at").notNull(),
  recurring: boolean("recurring").default(false).notNull(),
  createdBy: text("created_by").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const stickyMessagesTable = pgTable("sticky_messages", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guildsTable.id, { onDelete: "cascade" }),
  channelId: text("channel_id").notNull().unique(),
  content: text("content").notNull(),
  title: text("title"),
  color: text("color"),
  lastMessageId: text("last_message_id"),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const channelCountersTable = pgTable("channel_counters", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guildsTable.id, { onDelete: "cascade" }),
  channelId: text("channel_id").notNull(),
  counterType: text("counter_type").notNull(),
  roleId: text("role_id"),
  nameTemplate: text("name_template").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const buttonRoleGroupsTable = pgTable("button_role_groups", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guildsTable.id, { onDelete: "cascade" }),
  channelId: text("channel_id").notNull(),
  messageId: text("message_id"),
  title: text("title").notNull(),
  description: text("description"),
  exclusive: boolean("exclusive").default(false).notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const buttonRoleItemsTable = pgTable("button_role_items", {
  id: text("id").primaryKey(),
  groupId: text("group_id").notNull().references(() => buttonRoleGroupsTable.id, { onDelete: "cascade" }),
  roleId: text("role_id").notNull(),
  label: text("label").notNull(),
  emoji: text("emoji"),
  style: text("style").default("PRIMARY").notNull(),
});

export const timedRolesTable = pgTable("timed_roles", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guildsTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  roleId: text("role_id").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const birthdaysTable = pgTable("birthdays", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guildsTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  month: integer("month").notNull(),
  day: integer("day").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const remindersTable = pgTable("reminders", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull(),
  userId: text("user_id").notNull(),
  channelId: text("channel_id").notNull(),
  message: text("message").notNull(),
  remindAt: timestamp("remind_at").notNull(),
  sent: boolean("sent").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const automodRulesTable = pgTable("automod_rules", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guildsTable.id, { onDelete: "cascade" }),
  ruleType: text("rule_type").notNull(),
  enabled: boolean("enabled").default(true).notNull(),
  config: jsonb("config").notNull(),
  action: text("action").notNull(),
  actionConfig: jsonb("action_config"),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const giveawaysTable = pgTable("giveaways", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guildsTable.id, { onDelete: "cascade" }),
  channelId: text("channel_id").notNull(),
  messageId: text("message_id"),
  prize: text("prize").notNull(),
  winnersCount: integer("winners_count").default(1).notNull(),
  hostId: text("host_id").notNull(),
  requiredRoleId: text("required_role_id"),
  minAccountAgeDays: integer("min_account_age_days").default(0).notNull(),
  endsAt: timestamp("ends_at").notNull(),
  ended: boolean("ended").default(false).notNull(),
  winners: jsonb("winners").$type<string[]>(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const giveawayEntriesTable = pgTable("giveaway_entries", {
  id: text("id").primaryKey(),
  giveawayId: text("giveaway_id").notNull().references(() => giveawaysTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  enteredAt: timestamp("entered_at").defaultNow().notNull(),
});

export const pollsTable = pgTable("polls", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guildsTable.id, { onDelete: "cascade" }),
  channelId: text("channel_id").notNull(),
  messageId: text("message_id"),
  question: text("question").notNull(),
  anonymous: boolean("anonymous").default(false).notNull(),
  multipleChoice: boolean("multiple_choice").default(false).notNull(),
  createdBy: text("created_by").notNull(),
  endsAt: timestamp("ends_at"),
  ended: boolean("ended").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const pollOptionsTable = pgTable("poll_options", {
  id: text("id").primaryKey(),
  pollId: text("poll_id").notNull().references(() => pollsTable.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  emoji: text("emoji"),
  position: integer("position").notNull(),
});

export const pollVotesTable = pgTable("poll_votes", {
  id: text("id").primaryKey(),
  pollId: text("poll_id").notNull().references(() => pollsTable.id, { onDelete: "cascade" }),
  optionId: text("option_id").notNull().references(() => pollOptionsTable.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  votedAt: timestamp("voted_at").defaultNow().notNull(),
});

export const reactionRolesTable = pgTable("reaction_roles", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guildsTable.id, { onDelete: "cascade" }),
  channelId: text("channel_id").notNull(),
  messageId: text("message_id").notNull(),
  emoji: text("emoji").notNull(),
  roleId: text("role_id").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const serverTemplatesTable = pgTable("server_templates", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guildsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  createdBy: text("created_by").notNull(),
  data: jsonb("data").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertTagSchema = createInsertSchema(tagsTable);
export type InsertTag = z.infer<typeof insertTagSchema>;
export type Tag = typeof tagsTable.$inferSelect;

export const insertGiveawaySchema = createInsertSchema(giveawaysTable);
export type InsertGiveaway = z.infer<typeof insertGiveawaySchema>;
export type Giveaway = typeof giveawaysTable.$inferSelect;
