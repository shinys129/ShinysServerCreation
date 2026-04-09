import { pgTable, text, boolean, timestamp, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const guildsTable = pgTable("guilds", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  iconUrl: text("icon_url"),
  addedAt: timestamp("added_at").defaultNow().notNull(),
});

export const guildSettingsTable = pgTable("guild_settings", {
  guildId: text("guild_id").primaryKey().references(() => guildsTable.id, { onDelete: "cascade" }),
  prefix: text("prefix").default("!").notNull(),
  autoRoleId: text("auto_role_id"),
  logChannelId: text("log_channel_id"),
  welcomeChannelId: text("welcome_channel_id"),
  welcomeMessage: text("welcome_message"),
  welcomeEmbedConfig: text("welcome_embed_config"),
  leaveMessage: text("leave_message"),
  leaveEmbedConfig: text("leave_embed_config"),
  birthdayChannelId: text("birthday_channel_id"),
  verificationRoleId: text("verification_role_id"),
  verificationChannelId: text("verification_channel_id"),
  verificationMode: text("verification_mode").default("button"),
  tempVcCategoryId: text("temp_vc_category_id"),
  tempVcChannelId: text("temp_vc_channel_id"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const commandLogsTable = pgTable("command_logs", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull(),
  userId: text("user_id").notNull(),
  username: text("username").notNull(),
  command: text("command").notNull(),
  options: jsonb("options"),
  channelId: text("channel_id").notNull(),
  success: boolean("success").default(true).notNull(),
  errorMessage: text("error_message"),
  executedAt: timestamp("executed_at").defaultNow().notNull(),
});

export const insertGuildSchema = createInsertSchema(guildsTable);
export type InsertGuild = z.infer<typeof insertGuildSchema>;
export type Guild = typeof guildsTable.$inferSelect;

export const insertGuildSettingsSchema = createInsertSchema(guildSettingsTable);
export type InsertGuildSettings = z.infer<typeof insertGuildSettingsSchema>;
export type GuildSettings = typeof guildSettingsTable.$inferSelect;
