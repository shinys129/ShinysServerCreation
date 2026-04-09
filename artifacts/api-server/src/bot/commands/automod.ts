import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  type Message,
} from "discord.js";
import type { Command } from "../client";
import { db } from "@workspace/db";
import { automodRulesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { randomUUID } from "crypto";
import { logger } from "../../lib/logger";

const RULE_TYPES = ["bad_words", "spam", "links", "caps", "mentions", "invites"] as const;
type RuleType = typeof RULE_TYPES[number];

const ACTIONS = ["delete", "warn", "mute", "kick"] as const;
type Action = typeof ACTIONS[number];

interface AutomodConfig {
  words?: string[];
  threshold?: number;
  windowMs?: number;
  maxCaps?: number;
  maxMentions?: number;
  whitelist?: string[];
}

const rateTrackers = new Map<string, { count: number; resetAt: number }>();

export const automod: Command = {
  data: new SlashCommandBuilder()
    .setName("automod")
    .setDescription("Configure automatic moderation rules for this server")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sc =>
      sc.setName("add")
        .setDescription("Add an automod rule")
        .addStringOption(o =>
          o.setName("type")
            .setDescription("Type of rule to add")
            .setRequired(true)
            .addChoices(
              { name: "Bad Words (custom word filter)", value: "bad_words" },
              { name: "Spam (message rate limit)", value: "spam" },
              { name: "Links (block URLs)", value: "links" },
              { name: "Excessive Caps (max % uppercase)", value: "caps" },
              { name: "Mass Mentions (too many @mentions)", value: "mentions" },
              { name: "Discord Invites (block invite links)", value: "invites" },
            )
        )
        .addStringOption(o =>
          o.setName("action")
            .setDescription("What to do when rule is triggered")
            .setRequired(true)
            .addChoices(
              { name: "Delete message", value: "delete" },
              { name: "Delete + warn user", value: "warn" },
              { name: "Delete + timeout (5 min)", value: "mute" },
              { name: "Delete + kick user", value: "kick" },
            )
        )
        .addStringOption(o => o.setName("words").setDescription("For bad_words: comma-separated word list").setRequired(false))
        .addIntegerOption(o => o.setName("threshold").setDescription("For spam: max messages per window; for caps: max % uppercase; for mentions: max @mentions").setRequired(false))
    )
    .addSubcommand(sc =>
      sc.setName("list")
        .setDescription("List all active automod rules")
    )
    .addSubcommand(sc =>
      sc.setName("remove")
        .setDescription("Remove an automod rule")
        .addStringOption(o => o.setName("type")
          .setDescription("Rule type to remove")
          .setRequired(true)
          .addChoices(
            { name: "Bad Words", value: "bad_words" },
            { name: "Spam", value: "spam" },
            { name: "Links", value: "links" },
            { name: "Excessive Caps", value: "caps" },
            { name: "Mass Mentions", value: "mentions" },
            { name: "Discord Invites", value: "invites" },
          ))
    )
    .addSubcommand(sc =>
      sc.setName("enable")
        .setDescription("Enable or disable a rule without deleting it")
        .addStringOption(o => o.setName("type").setDescription("Rule type").setRequired(true)
          .addChoices(
            { name: "Bad Words", value: "bad_words" },
            { name: "Spam", value: "spam" },
            { name: "Links", value: "links" },
            { name: "Excessive Caps", value: "caps" },
            { name: "Mass Mentions", value: "mentions" },
            { name: "Discord Invites", value: "invites" },
          ))
        .addBooleanOption(o => o.setName("enabled").setDescription("Enable (true) or disable (false) this rule").setRequired(true))
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return;
    const sub = interaction.options.getSubcommand();

    if (sub === "add") {
      await interaction.deferReply({ ephemeral: true });
      const ruleType = interaction.options.getString("type", true) as RuleType;
      const action = interaction.options.getString("action", true) as Action;
      const words = interaction.options.getString("words");
      const threshold = interaction.options.getInteger("threshold");

      const config: AutomodConfig = {};
      if (ruleType === "bad_words") {
        if (!words) {
          await interaction.editReply("Please provide a comma-separated word list with the `words` option.");
          return;
        }
        config.words = words.split(",").map(w => w.trim().toLowerCase()).filter(Boolean);
      }
      if (ruleType === "spam") config.threshold = threshold ?? 5;
      if (ruleType === "caps") config.maxCaps = threshold ?? 70;
      if (ruleType === "mentions") config.maxMentions = threshold ?? 5;

      const existing = await db.select().from(automodRulesTable).where(
        and(eq(automodRulesTable.guildId, interaction.guild.id), eq(automodRulesTable.ruleType, ruleType))
      );

      if (existing.length > 0) {
        await db.update(automodRulesTable).set({ config, action, enabled: true }).where(eq(automodRulesTable.id, existing[0].id));
        await interaction.editReply(`✅ Updated **${ruleType}** rule (action: ${action}).`);
      } else {
        await db.insert(automodRulesTable).values({
          id: randomUUID(),
          guildId: interaction.guild.id,
          ruleType,
          action,
          enabled: true,
          config,
          createdBy: interaction.user.id,
        });
        await interaction.editReply(`✅ Added **${ruleType}** automod rule (action: ${action}).`);
      }
    }

    if (sub === "list") {
      await interaction.deferReply({ ephemeral: true });
      const rules = await db.select().from(automodRulesTable).where(eq(automodRulesTable.guildId, interaction.guild.id));

      if (rules.length === 0) {
        await interaction.editReply("No automod rules configured. Use `/automod add` to set up rules.");
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle("🛡️ Automod Rules")
        .setColor(0x5865f2)
        .setDescription(rules.map(r => {
          const statusEmoji = r.enabled ? "✅" : "❌";
          const cfg = r.config as AutomodConfig;
          let detail = "";
          if (cfg.words?.length) detail = ` — Words: ${cfg.words.slice(0, 5).join(", ")}${cfg.words.length > 5 ? "…" : ""}`;
          if (cfg.threshold) detail = ` — Threshold: ${cfg.threshold}`;
          if (cfg.maxCaps) detail = ` — Max caps: ${cfg.maxCaps}%`;
          if (cfg.maxMentions) detail = ` — Max mentions: ${cfg.maxMentions}`;
          return `${statusEmoji} **${r.ruleType}** → \`${r.action}\`${detail}`;
        }).join("\n"));

      await interaction.editReply({ embeds: [embed] });
    }

    if (sub === "remove") {
      await interaction.deferReply({ ephemeral: true });
      const ruleType = interaction.options.getString("type", true);
      await db.delete(automodRulesTable).where(
        and(eq(automodRulesTable.guildId, interaction.guild.id), eq(automodRulesTable.ruleType, ruleType))
      );
      await interaction.editReply(`✅ Removed **${ruleType}** automod rule.`);
    }

    if (sub === "enable") {
      await interaction.deferReply({ ephemeral: true });
      const ruleType = interaction.options.getString("type", true);
      const enabled = interaction.options.getBoolean("enabled", true);
      await db.update(automodRulesTable).set({ enabled }).where(
        and(eq(automodRulesTable.guildId, interaction.guild.id), eq(automodRulesTable.ruleType, ruleType))
      );
      await interaction.editReply(`✅ ${enabled ? "Enabled" : "Disabled"} **${ruleType}** rule.`);
    }
  },
};

export async function enforceAutomod(message: Message): Promise<boolean> {
  if (!message.guild || message.author.bot) return false;
  if (!message.member) return false;
  if (message.member.permissions.has("ManageMessages")) return false;

  try {
    const rules = await db.select().from(automodRulesTable).where(
      and(eq(automodRulesTable.guildId, message.guild.id), eq(automodRulesTable.enabled, true))
    );

    for (const rule of rules) {
      const cfg = rule.config as AutomodConfig;
      let triggered = false;
      const content = message.content;

      if (rule.ruleType === "bad_words" && cfg.words?.length) {
        const lower = content.toLowerCase();
        triggered = cfg.words.some(w => lower.includes(w));
      }

      if (rule.ruleType === "spam") {
        const key = `${message.guild.id}:${message.author.id}`;
        const threshold = cfg.threshold ?? 5;
        const windowMs = cfg.windowMs ?? 5000;
        const now = Date.now();
        const tracker = rateTrackers.get(key) ?? { count: 0, resetAt: now + windowMs };
        if (now > tracker.resetAt) {
          tracker.count = 0;
          tracker.resetAt = now + windowMs;
        }
        tracker.count++;
        rateTrackers.set(key, tracker);
        triggered = tracker.count > threshold;
      }

      if (rule.ruleType === "links") {
        triggered = /https?:\/\/\S+/i.test(content);
      }

      if (rule.ruleType === "invites") {
        triggered = /(discord\.gg|discord\.com\/invite)\//i.test(content);
      }

      if (rule.ruleType === "caps" && content.length > 10) {
        const maxPct = cfg.maxCaps ?? 70;
        const upper = content.replace(/[^a-zA-Z]/g, "");
        if (upper.length > 0) {
          const pct = (content.replace(/[^A-Z]/g, "").length / upper.length) * 100;
          triggered = pct > maxPct;
        }
      }

      if (rule.ruleType === "mentions") {
        const max = cfg.maxMentions ?? 5;
        triggered = message.mentions.users.size + message.mentions.roles.size > max;
      }

      if (triggered) {
        await message.delete().catch(() => {});
        if (rule.action === "warn") {
          if ("send" in message.channel) {
            await (message.channel as import("discord.js").TextChannel).send({ content: `⚠️ <@${message.author.id}> Your message was removed: **${rule.ruleType}** rule violation.` })
              .then((m: import("discord.js").Message) => setTimeout(() => m.delete().catch(() => {}), 8000)).catch(() => {});
          }
        }
        if (rule.action === "mute") {
          await message.member.timeout(5 * 60 * 1000, `Automod: ${rule.ruleType}`).catch(() => {});
          if ("send" in message.channel) {
            await (message.channel as import("discord.js").TextChannel).send({ content: `⚠️ <@${message.author.id}> has been timed out for 5 minutes: **${rule.ruleType}**.` })
              .then((m: import("discord.js").Message) => setTimeout(() => m.delete().catch(() => {}), 8000)).catch(() => {});
          }
        }
        if (rule.action === "kick") {
          await message.member.kick(`Automod: ${rule.ruleType}`).catch(() => {});
        }
        return true;
      }
    }
  } catch (err) {
    logger.error({ err }, "Error enforcing automod");
  }

  return false;
}
