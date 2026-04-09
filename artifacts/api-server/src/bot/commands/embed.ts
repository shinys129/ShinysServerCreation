import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type ModalSubmitInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  type ModalActionRowComponentBuilder,
  type TextChannel,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { embedTemplatesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { randomUUID } from "crypto";
import { logger } from "../../lib/logger";

function parseColor(color: string | null | undefined): number {
  if (!color) return 0x5865f2;
  if (color.startsWith("#")) return parseInt(color.slice(1), 16);
  return parseInt(color, 16) || 0x5865f2;
}

function buildEmbedFromTemplate(tmpl: typeof embedTemplatesTable.$inferSelect): EmbedBuilder {
  const embed = new EmbedBuilder();
  if (tmpl.title) embed.setTitle(tmpl.title);
  if (tmpl.description) embed.setDescription(tmpl.description);
  if (tmpl.color) embed.setColor(parseColor(tmpl.color) as number);
  if (tmpl.imageUrl) embed.setImage(tmpl.imageUrl);
  if (tmpl.thumbnailUrl) embed.setThumbnail(tmpl.thumbnailUrl);
  if (tmpl.authorName) {
    embed.setAuthor({
      name: tmpl.authorName,
      iconURL: tmpl.authorIconUrl ?? undefined,
      url: tmpl.authorUrl ?? undefined,
    });
  }
  if (tmpl.footerText) {
    embed.setFooter({ text: tmpl.footerText, iconURL: tmpl.footerIconUrl ?? undefined });
  }
  if (tmpl.timestamp) embed.setTimestamp();
  if (Array.isArray(tmpl.fields)) {
    for (const field of tmpl.fields as Array<{ name: string; value: string; inline: boolean }>) {
      embed.addFields({ name: field.name, value: field.value, inline: field.inline ?? false });
    }
  }
  return embed;
}

export const embedCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("embed")
    .setDescription("Embed creator and manager")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addSubcommand(sc =>
      sc.setName("create")
        .setDescription("Create and send a rich embed (optionally save as template)")
        .addChannelOption(o => o.setName("channel").setDescription("Channel to send the embed to").setRequired(true))
    )
    .addSubcommand(sc =>
      sc.setName("edit")
        .setDescription("Edit an existing embed by message link or ID")
        .addStringOption(o => o.setName("message").setDescription("Message link or ID").setRequired(true))
    )
    .addSubcommand(sc =>
      sc.setName("send")
        .setDescription("Send a saved embed template to a channel")
        .addStringOption(o => o.setName("template").setDescription("Template name").setRequired(true))
        .addChannelOption(o => o.setName("channel").setDescription("Channel to send to").setRequired(true))
    )
    .addSubcommand(sc =>
      sc.setName("list")
        .setDescription("List saved embed templates")
    )
    .addSubcommand(sc =>
      sc.setName("delete")
        .setDescription("Delete a saved embed template")
        .addStringOption(o => o.setName("template").setDescription("Template name").setRequired(true))
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();

    if (sub === "create") {
      const channelOption = interaction.options.getChannel("channel", true);
      const modal = new ModalBuilder()
        .setCustomId(`embed_create_${channelOption.id}`)
        .setTitle("Create Embed");

      modal.addComponents(
        new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(
          new TextInputBuilder().setCustomId("title").setLabel("Title").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(256)
        ),
        new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(
          new TextInputBuilder().setCustomId("description").setLabel("Description").setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(4096)
        ),
        new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(
          new TextInputBuilder().setCustomId("color").setLabel("Color (hex, e.g. #5865F2)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(7)
        ),
        new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(
          new TextInputBuilder().setCustomId("image").setLabel("Image URL (optional)").setStyle(TextInputStyle.Short).setRequired(false)
        ),
        new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(
          new TextInputBuilder().setCustomId("save_name").setLabel("Save as template? (enter a name, or leave blank)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(100)
        ),
      );
      await interaction.showModal(modal);
      return;
    }

    if (sub === "edit") {
      const messageRef = interaction.options.getString("message", true);
      let channelId: string | undefined;
      let messageId: string | undefined;

      if (messageRef.includes("/")) {
        const parts = messageRef.split("/");
        messageId = parts[parts.length - 1];
        channelId = parts[parts.length - 2];
      } else {
        messageId = messageRef;
        channelId = interaction.channelId;
      }

      if (!channelId || !messageId) {
        await interaction.reply({ content: "Invalid message link or ID.", ephemeral: true });
        return;
      }

      try {
        const channel = await interaction.guild.channels.fetch(channelId) as TextChannel;
        const message = await channel.messages.fetch(messageId);
        const existingEmbed = message.embeds[0];

        const modal = new ModalBuilder()
          .setCustomId(`embed_edit_${channelId}_${messageId}`)
          .setTitle("Edit Embed");

        modal.addComponents(
          new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(
            new TextInputBuilder().setCustomId("title").setLabel("Title").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(256).setValue(existingEmbed?.title ?? "")
          ),
          new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(
            new TextInputBuilder().setCustomId("description").setLabel("Description").setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(4096).setValue(existingEmbed?.description ?? "")
          ),
          new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(
            new TextInputBuilder().setCustomId("color").setLabel("Color (hex, e.g. #5865F2)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(7).setValue(existingEmbed?.color ? `#${existingEmbed.color.toString(16).padStart(6, "0")}` : "")
          ),
          new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(
            new TextInputBuilder().setCustomId("image").setLabel("Image URL (optional)").setStyle(TextInputStyle.Short).setRequired(false).setValue(existingEmbed?.image?.url ?? "")
          ),
          new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(
            new TextInputBuilder().setCustomId("footer").setLabel("Footer text (optional)").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(2048).setValue(existingEmbed?.footer?.text ?? "")
          ),
        );
        await interaction.showModal(modal);
      } catch (err) {
        logger.error({ err }, "Error fetching message for embed edit");
        await interaction.reply({ content: "Could not find that message. Make sure I have permission to view the channel.", ephemeral: true });
      }
      return;
    }

    if (sub === "send") {
      await interaction.deferReply({ ephemeral: true });
      const templateName = interaction.options.getString("template", true);
      const channelOption = interaction.options.getChannel("channel", true);

      const templates = await db.select().from(embedTemplatesTable).where(
        and(eq(embedTemplatesTable.guildId, interaction.guild.id), eq(embedTemplatesTable.name, templateName))
      );

      if (templates.length === 0) {
        await interaction.editReply(`Template **${templateName}** not found. Use \`/embed list\` to see all templates.`);
        return;
      }

      const embed = buildEmbedFromTemplate(templates[0]);
      const targetChannel = await interaction.guild.channels.fetch(channelOption.id) as TextChannel;
      await targetChannel.send({ embeds: [embed] });
      await interaction.editReply(`✅ Sent embed **${templateName}** to <#${channelOption.id}>.`);
      return;
    }

    if (sub === "list") {
      await interaction.deferReply({ ephemeral: true });
      const templates = await db.select().from(embedTemplatesTable).where(eq(embedTemplatesTable.guildId, interaction.guild.id));

      if (templates.length === 0) {
        await interaction.editReply("No embed templates saved. Create one with `/embed create` and enter a template name.");
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle("📋 Saved Embed Templates")
        .setDescription(templates.map(t => `• **${t.name}** — by <@${t.createdBy}>`).join("\n"))
        .setColor(0x5865f2);
      await interaction.editReply({ embeds: [embed] });
      return;
    }

    if (sub === "delete") {
      await interaction.deferReply({ ephemeral: true });
      const templateName = interaction.options.getString("template", true);
      await db.delete(embedTemplatesTable).where(
        and(eq(embedTemplatesTable.guildId, interaction.guild.id), eq(embedTemplatesTable.name, templateName))
      );
      await interaction.editReply(`✅ Deleted template **${templateName}**.`);
      return;
    }
  },
};

export async function handleEmbedModal(interaction: ModalSubmitInteraction) {
  if (!interaction.guild) return;
  const customId = interaction.customId;

  const title = interaction.fields.getTextInputValue("title") || undefined;
  const description = interaction.fields.getTextInputValue("description") || undefined;
  const color = interaction.fields.getTextInputValue("color") || undefined;
  const imageUrl = interaction.fields.getTextInputValue("image") || undefined;

  const embed = new EmbedBuilder();
  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (color) {
    try { embed.setColor(parseColor(color) as number); } catch { embed.setColor(0x5865f2); }
  }
  if (imageUrl) embed.setImage(imageUrl);

  if (customId.startsWith("embed_create_")) {
    const channelId = customId.replace("embed_create_", "");
    const saveName = interaction.fields.getTextInputValue("save_name") || undefined;

    try {
      const channel = await interaction.guild.channels.fetch(channelId) as TextChannel;
      const sent = await channel.send({ embeds: [embed] });

      if (saveName) {
        const existing = await db.select().from(embedTemplatesTable).where(
          and(eq(embedTemplatesTable.guildId, interaction.guild.id), eq(embedTemplatesTable.name, saveName))
        );
        if (existing.length === 0) {
          await db.insert(embedTemplatesTable).values({
            id: randomUUID(),
            guildId: interaction.guild.id,
            name: saveName,
            createdBy: interaction.user.id,
            title: title ?? null,
            description: description ?? null,
            color: color ?? null,
            imageUrl: imageUrl ?? null,
          });
        }
      }

      const savedMsg = saveName
        ? `\nSaved as template **${saveName}** — send again with \`/embed send template:${saveName}\`.`
        : "\nTip: Enter a template name next time to save it for reuse.";

      await interaction.reply({
        content: `✅ Embed sent to <#${channelId}>! Message ID: \`${sent.id}\`${savedMsg}`,
        ephemeral: true,
      });
    } catch (err) {
      logger.error({ err }, "Error sending embed");
      await interaction.reply({ content: "Failed to send embed. Check that I have permission to post in that channel.", ephemeral: true });
    }
  } else if (customId.startsWith("embed_edit_")) {
    const editSuffix = customId.replace("embed_edit_", "");
    const underscoreIdx = editSuffix.indexOf("_");
    const channelId = editSuffix.slice(0, underscoreIdx);
    const messageId = editSuffix.slice(underscoreIdx + 1);

    const footer = interaction.fields.getTextInputValue("footer") || undefined;

    try {
      const channel = await interaction.guild.channels.fetch(channelId) as TextChannel;
      const message = await channel.messages.fetch(messageId);
      const existing = message.embeds[0];

      const merged = new EmbedBuilder();

      const newTitle = title ?? existing?.title ?? undefined;
      const newDesc = description ?? existing?.description ?? undefined;
      const newColor = color ? parseColor(color) : (existing?.color ?? 0x5865f2);
      const newImage = imageUrl ?? existing?.image?.url ?? undefined;

      if (newTitle) merged.setTitle(newTitle);
      if (newDesc) merged.setDescription(newDesc);
      merged.setColor(newColor as number);
      if (newImage) merged.setImage(newImage);

      const newFooterText = footer ?? existing?.footer?.text ?? undefined;
      const existingFooterIcon = existing?.footer?.iconURL ?? undefined;
      if (newFooterText) merged.setFooter({ text: newFooterText, iconURL: existingFooterIcon });

      if (existing?.author?.name) {
        merged.setAuthor({
          name: existing.author.name,
          iconURL: existing.author.iconURL ?? undefined,
          url: existing.author.url ?? undefined,
        });
      }

      if (existing?.thumbnail?.url) merged.setThumbnail(existing.thumbnail.url);
      if (existing?.url) merged.setURL(existing.url);
      if (existing?.timestamp) merged.setTimestamp(new Date(existing.timestamp));

      if (Array.isArray(existing?.fields) && existing.fields.length > 0) {
        merged.addFields(existing.fields.map(f => ({ name: f.name, value: f.value, inline: f.inline ?? false })));
      }

      await message.edit({ embeds: [merged] });
      await interaction.reply({ content: "✅ Embed updated — all existing fields preserved, changed fields applied.", ephemeral: true });
    } catch (err) {
      logger.error({ err }, "Error editing embed");
      await interaction.reply({ content: "Failed to edit embed. Make sure I originally sent this message and have edit permissions.", ephemeral: true });
    }
  }
}
