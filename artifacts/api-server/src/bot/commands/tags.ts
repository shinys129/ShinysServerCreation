import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { tagsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { randomUUID } from "crypto";
import { logger } from "../../lib/logger";

export const tag: Command = {
  data: new SlashCommandBuilder()
    .setName("tag")
    .setDescription("Create and use server FAQ tags")
    .setDefaultMemberPermissions(null)
    .addSubcommand(sc =>
      sc.setName("create")
        .setDescription("Create a new tag")
        .addStringOption(o => o.setName("name").setDescription("Tag name").setRequired(true))
        .addStringOption(o => o.setName("content").setDescription("Tag content").setRequired(true))
    )
    .addSubcommand(sc =>
      sc.setName("get")
        .setDescription("Post a tag")
        .addStringOption(o => o.setName("name").setDescription("Tag name").setRequired(true))
    )
    .addSubcommand(sc =>
      sc.setName("edit")
        .setDescription("Edit a tag")
        .addStringOption(o => o.setName("name").setDescription("Tag name").setRequired(true))
        .addStringOption(o => o.setName("content").setDescription("New content").setRequired(true))
    )
    .addSubcommand(sc =>
      sc.setName("delete")
        .setDescription("Delete a tag")
        .addStringOption(o => o.setName("name").setDescription("Tag name").setRequired(true))
    )
    .addSubcommand(sc =>
      sc.setName("list")
        .setDescription("List all tags")
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();

    if (sub === "create") {
      await interaction.deferReply({ ephemeral: true });
      const name = interaction.options.getString("name", true).toLowerCase();
      const content = interaction.options.getString("content", true);

      const existing = await db.select().from(tagsTable).where(and(eq(tagsTable.guildId, interaction.guild.id), eq(tagsTable.name, name)));
      if (existing.length > 0) {
        await interaction.editReply(`A tag named **${name}** already exists.`);
        return;
      }

      await db.insert(tagsTable).values({
        id: randomUUID(),
        guildId: interaction.guild.id,
        name,
        content,
        createdBy: interaction.user.id,
      });
      await interaction.editReply(`✅ Tag **${name}** created.`);
    } else if (sub === "get") {
      const name = interaction.options.getString("name", true).toLowerCase();
      const tags = await db.select().from(tagsTable).where(and(eq(tagsTable.guildId, interaction.guild.id), eq(tagsTable.name, name)));

      if (tags.length === 0) {
        await interaction.reply({ content: `Tag **${name}** not found.`, ephemeral: true });
        return;
      }

      await db.update(tagsTable).set({ uses: (tags[0].uses ?? 0) + 1 }).where(eq(tagsTable.id, tags[0].id));
      await interaction.reply(tags[0].content);
    } else if (sub === "edit") {
      await interaction.deferReply({ ephemeral: true });
      const name = interaction.options.getString("name", true).toLowerCase();
      const content = interaction.options.getString("content", true);

      const tags = await db.select().from(tagsTable).where(and(eq(tagsTable.guildId, interaction.guild.id), eq(tagsTable.name, name)));
      if (tags.length === 0) {
        await interaction.editReply(`Tag **${name}** not found.`);
        return;
      }

      if (tags[0].createdBy !== interaction.user.id && !interaction.memberPermissions?.has("ManageMessages")) {
        await interaction.editReply("You can only edit tags you created.");
        return;
      }

      await db.update(tagsTable).set({ content, updatedAt: new Date() }).where(eq(tagsTable.id, tags[0].id));
      await interaction.editReply(`✅ Tag **${name}** updated.`);
    } else if (sub === "delete") {
      await interaction.deferReply({ ephemeral: true });
      const name = interaction.options.getString("name", true).toLowerCase();
      await db.delete(tagsTable).where(and(eq(tagsTable.guildId, interaction.guild.id), eq(tagsTable.name, name)));
      await interaction.editReply(`✅ Tag **${name}** deleted.`);
    } else if (sub === "list") {
      await interaction.deferReply({ ephemeral: true });
      const tags = await db.select().from(tagsTable).where(eq(tagsTable.guildId, interaction.guild.id));

      if (tags.length === 0) {
        await interaction.editReply("No tags found for this server.");
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle(`📚 Server Tags (${tags.length})`)
        .setDescription(tags.map(t => `• **${t.name}** — ${t.uses} uses`).join("\n").slice(0, 4096))
        .setColor(0x5865f2);

      await interaction.editReply({ embeds: [embed] });
    }
  },
};
