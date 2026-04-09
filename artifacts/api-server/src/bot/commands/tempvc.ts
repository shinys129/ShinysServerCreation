import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  ChannelType,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { guildSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export const tempVc: Command = {
  data: new SlashCommandBuilder()
    .setName("tempvc")
    .setDescription("Configure temp voice channels — auto-creates a private VC when someone joins a hub channel")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addSubcommand(sc =>
      sc.setName("setup")
        .setDescription("Set the join-to-create channel and category for temp VCs")
        .addChannelOption(o => o.setName("hub").setDescription("Voice channel users join to create a temp VC").setRequired(true))
        .addChannelOption(o => o.setName("category").setDescription("Category where temp VCs will be created").setRequired(false))
    )
    .addSubcommand(sc =>
      sc.setName("disable")
        .setDescription("Disable the temp voice channel system")
    )
    .addSubcommand(sc =>
      sc.setName("status")
        .setDescription("Show current temp VC configuration")
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();

    if (sub === "setup") {
      await interaction.deferReply({ ephemeral: true });
      const hub = interaction.options.getChannel("hub", true);
      const category = interaction.options.getChannel("category");

      if (hub.type !== ChannelType.GuildVoice) {
        await interaction.editReply("The hub channel must be a voice channel.");
        return;
      }

      await db.insert(guildSettingsTable)
        .values({
          guildId: interaction.guild.id,
          tempVcChannelId: hub.id,
          tempVcCategoryId: category?.id ?? null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: guildSettingsTable.guildId,
          set: { tempVcChannelId: hub.id, tempVcCategoryId: category?.id ?? null, updatedAt: new Date() },
        });

      await interaction.editReply(
        `✅ Temp VC setup complete!\nHub channel: <#${hub.id}>\nCategory: ${category ? `<#${category.id}>` : "same as hub"}\n\nMembers who join <#${hub.id}> will get a private voice channel created automatically.`
      );
    }

    if (sub === "disable") {
      await interaction.deferReply({ ephemeral: true });
      await db.insert(guildSettingsTable)
        .values({ guildId: interaction.guild.id, tempVcChannelId: null, updatedAt: new Date() })
        .onConflictDoUpdate({ target: guildSettingsTable.guildId, set: { tempVcChannelId: null, updatedAt: new Date() } });
      await interaction.editReply("✅ Temp VC system disabled.");
    }

    if (sub === "status") {
      await interaction.deferReply({ ephemeral: true });
      const settings = await db.select().from(guildSettingsTable).where(eq(guildSettingsTable.guildId, interaction.guild.id));
      const s = settings[0];

      if (!s?.tempVcChannelId) {
        await interaction.editReply("Temp VC is not set up. Use `/tempvc setup` to configure it.");
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle("🔊 Temp VC Configuration")
        .setColor(0x5865f2)
        .addFields(
          { name: "Hub Channel", value: `<#${s.tempVcChannelId}>`, inline: true },
          { name: "Category", value: s.tempVcCategoryId ? `<#${s.tempVcCategoryId}>` : "Same as hub", inline: true },
        );

      await interaction.editReply({ embeds: [embed] });
    }
  },
};
