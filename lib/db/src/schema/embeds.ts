import { pgTable, text, timestamp, jsonb, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { guildsTable } from "./guilds";

export const embedTemplatesTable = pgTable("embed_templates", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guildsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdBy: text("created_by").notNull(),
  title: text("title"),
  description: text("description"),
  color: text("color"),
  authorName: text("author_name"),
  authorIconUrl: text("author_icon_url"),
  authorUrl: text("author_url"),
  footerText: text("footer_text"),
  footerIconUrl: text("footer_icon_url"),
  imageUrl: text("image_url"),
  thumbnailUrl: text("thumbnail_url"),
  fields: jsonb("fields").$type<Array<{ name: string; value: string; inline: boolean }>>(),
  timestamp: boolean("timestamp").default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertEmbedTemplateSchema = createInsertSchema(embedTemplatesTable);
export type InsertEmbedTemplate = z.infer<typeof insertEmbedTemplateSchema>;
export type EmbedTemplate = typeof embedTemplatesTable.$inferSelect;
