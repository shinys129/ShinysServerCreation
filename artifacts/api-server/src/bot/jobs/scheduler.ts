import { type Client, ChannelType, type TextChannel, EmbedBuilder } from "discord.js";
import { db } from "@workspace/db";
import {
  giveawaysTable,
  giveawayEntriesTable,
  remindersTable,
  birthdaysTable,
  guildSettingsTable,
  timedRolesTable,
  channelCountersTable,
  stickyMessagesTable,
  scheduledMessagesTable,
} from "@workspace/db";
import { eq, and, lte, lt } from "drizzle-orm";
import { logger } from "../../lib/logger";
import cron from "node-cron";

export function startScheduler(client: Client) {
  cron.schedule("* * * * *", async () => {
    await checkGiveaways(client);
    await checkReminders(client);
    await checkTimedRoles(client);
    await sendScheduledMessages(client);
  });

  cron.schedule("*/10 * * * *", async () => {
    await updateCounters(client);
  });

  cron.schedule("0 0 * * *", async () => {
    await checkBirthdays(client);
  });
}

async function checkGiveaways(client: Client) {
  try {
    const now = new Date();
    const expiredGiveaways = await db.select()
      .from(giveawaysTable)
      .where(and(eq(giveawaysTable.ended, false), lte(giveawaysTable.endsAt, now)));

    for (const g of expiredGiveaways) {
      try {
        const entries = await db.select().from(giveawayEntriesTable).where(eq(giveawayEntriesTable.giveawayId, g.id));
        const shuffled = entries.sort(() => Math.random() - 0.5);
        const winnerIds = shuffled.slice(0, g.winnersCount).map(e => e.userId);

        await db.update(giveawaysTable).set({ ended: true, winners: winnerIds }).where(eq(giveawaysTable.id, g.id));

        const guild = client.guilds.cache.get(g.guildId);
        if (!guild) continue;
        const channel = await guild.channels.fetch(g.channelId).catch(() => null) as TextChannel | null;
        if (!channel) continue;

        const winnerMentions = winnerIds.length > 0 ? winnerIds.map(w => `<@${w}>`).join(", ") : "No valid entries";
        const embed = new EmbedBuilder()
          .setTitle(`🎉 GIVEAWAY ENDED — ${g.prize}`)
          .setDescription(`**Winners:** ${winnerMentions}\n**Hosted by:** <@${g.hostId}>`)
          .setColor(0x57f287)
          .setTimestamp();

        if (g.messageId) {
          const message = await channel.messages.fetch(g.messageId).catch(() => null);
          if (message) await message.edit({ embeds: [embed], components: [] }).catch(() => {});
        }

        await channel.send(`🎊 Congratulations ${winnerMentions}! You won **${g.prize}**!`);
      } catch (err) {
        logger.error({ err, giveawayId: g.id }, "Error ending giveaway");
      }
    }
  } catch (err) {
    logger.error({ err }, "Error checking giveaways");
  }
}

async function checkReminders(client: Client) {
  try {
    const now = new Date();
    const dueReminders = await db.select()
      .from(remindersTable)
      .where(and(eq(remindersTable.sent, false), lte(remindersTable.remindAt, now)));

    for (const reminder of dueReminders) {
      try {
        const guild = client.guilds.cache.get(reminder.guildId);
        if (!guild) continue;
        const channel = await guild.channels.fetch(reminder.channelId).catch(() => null) as TextChannel | null;
        if (!channel) continue;

        await channel.send(`⏰ <@${reminder.userId}> Reminder: **${reminder.message}**`);
        await db.update(remindersTable).set({ sent: true }).where(eq(remindersTable.id, reminder.id));
      } catch (err) {
        logger.error({ err, reminderId: reminder.id }, "Error sending reminder");
      }
    }
  } catch (err) {
    logger.error({ err }, "Error checking reminders");
  }
}

async function checkTimedRoles(client: Client) {
  try {
    const now = new Date();
    const expiredRoles = await db.select()
      .from(timedRolesTable)
      .where(lte(timedRolesTable.expiresAt, now));

    for (const timedRole of expiredRoles) {
      try {
        const guild = client.guilds.cache.get(timedRole.guildId);
        if (!guild) continue;
        const member = await guild.members.fetch(timedRole.userId).catch(() => null);
        if (member) {
          await member.roles.remove(timedRole.roleId, "Timed role expired").catch(() => {});
        }
        await db.delete(timedRolesTable).where(eq(timedRolesTable.id, timedRole.id));
      } catch (err) {
        logger.error({ err, timedRoleId: timedRole.id }, "Error removing timed role");
      }
    }
  } catch (err) {
    logger.error({ err }, "Error checking timed roles");
  }
}

async function updateCounters(client: Client) {
  try {
    const counters = await db.select().from(channelCountersTable);
    for (const counter of counters) {
      try {
        const guild = client.guilds.cache.get(counter.guildId);
        if (!guild) continue;
        await guild.members.fetch();

        let value = 0;
        switch (counter.counterType) {
          case "total":
          case "members": value = guild.memberCount; break;
          case "humans": value = guild.members.cache.filter(m => !m.user.bot).size; break;
          case "online": value = guild.members.cache.filter(m => m.presence?.status === "online").size; break;
          case "bots": value = guild.members.cache.filter(m => m.user.bot).size; break;
          case "channels": value = guild.channels.cache.size; break;
          case "roles": value = guild.roles.cache.size; break;
          case "role": {
            if (counter.roleId) value = guild.members.cache.filter(m => m.roles.cache.has(counter.roleId!)).size;
            break;
          }
        }

        const newName = counter.nameTemplate.replace("{count}", String(value));
        const channel = await guild.channels.fetch(counter.channelId).catch(() => null);
        if (channel && channel.name !== newName) {
          await channel.setName(newName).catch(() => {});
        }
      } catch (err) {
        logger.error({ err, counterId: counter.id }, "Error updating counter");
      }
    }
  } catch (err) {
    logger.error({ err }, "Error updating counters");
  }
}

async function sendScheduledMessages(client: Client) {
  try {
    const now = new Date();
    const due = await db.select().from(scheduledMessagesTable).where(
      and(eq(scheduledMessagesTable.active, true), lte(scheduledMessagesTable.nextRunAt, now))
    );

    for (const msg of due) {
      try {
        const guild = client.guilds.cache.get(msg.guildId);
        if (!guild) continue;
        const channel = await guild.channels.fetch(msg.channelId).catch(() => null) as TextChannel | null;
        if (!channel) continue;

        if (msg.content) await channel.send(msg.content);

        if (msg.recurring && msg.cronExpression) {
          const intervalMatch = msg.cronExpression.match(/\*\/(\d+)/);
          const hours = msg.cronExpression.match(/^0 \*\/(\d+)/);
          const days = msg.cronExpression.match(/^0 0 \*\/(\d+)/);
          let nextRun: Date;
          if (days) {
            nextRun = new Date(now.getTime() + parseInt(days[1]) * 86400000);
          } else if (hours) {
            nextRun = new Date(now.getTime() + parseInt(hours[1]) * 3600000);
          } else if (intervalMatch) {
            nextRun = new Date(now.getTime() + parseInt(intervalMatch[1]) * 60000);
          } else {
            nextRun = new Date(now.getTime() + 3600000);
          }
          await db.update(scheduledMessagesTable).set({ nextRunAt: nextRun }).where(eq(scheduledMessagesTable.id, msg.id));
        } else {
          await db.update(scheduledMessagesTable).set({ active: false }).where(eq(scheduledMessagesTable.id, msg.id));
        }
      } catch (err) {
        logger.error({ err, scheduleId: msg.id }, "Error sending scheduled message");
      }
    }
  } catch (err) {
    logger.error({ err }, "Error processing scheduled messages");
  }
}

async function checkBirthdays(client: Client) {
  try {
    const today = new Date();
    const month = today.getUTCMonth() + 1;
    const day = today.getUTCDate();

    const birthdays = await db.select()
      .from(birthdaysTable)
      .where(and(eq(birthdaysTable.month, month), eq(birthdaysTable.day, day)));

    for (const birthday of birthdays) {
      try {
        const settings = await db.select().from(guildSettingsTable).where(eq(guildSettingsTable.guildId, birthday.guildId));
        const channelId = settings[0]?.birthdayChannelId;
        if (!channelId) continue;

        const guild = client.guilds.cache.get(birthday.guildId);
        if (!guild) continue;
        const channel = await guild.channels.fetch(channelId).catch(() => null) as TextChannel | null;
        if (!channel) continue;

        const embed = new EmbedBuilder()
          .setTitle("🎂 Happy Birthday!")
          .setDescription(`Let's celebrate <@${birthday.userId}>'s birthday today! 🎉`)
          .setColor(0xff6b6b)
          .setTimestamp();

        await channel.send({ embeds: [embed] });
      } catch (err) {
        logger.error({ err, birthdayId: birthday.id }, "Error posting birthday");
      }
    }
  } catch (err) {
    logger.error({ err }, "Error checking birthdays");
  }
}
