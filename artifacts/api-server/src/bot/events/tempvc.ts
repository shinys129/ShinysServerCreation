import { Events, type Client, ChannelType } from "discord.js";
import { db } from "@workspace/db";
import { guildSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "../../lib/logger";

const tempChannels = new Set<string>();

export function registerTempVcEvents(client: Client) {
  client.on(Events.VoiceStateUpdate, async (oldState, newState) => {
    try {
      if (!newState.guild) return;
      const guildId = newState.guild.id;

      const settings = await db.select().from(guildSettingsTable).where(eq(guildSettingsTable.guildId, guildId));
      const hubChannelId = settings[0]?.tempVcChannelId;
      if (!hubChannelId) return;

      if (newState.channelId === hubChannelId && newState.member) {
        const member = newState.member;
        const guild = newState.guild;
        const categoryId = settings[0]?.tempVcCategoryId ?? oldState.channel?.parentId ?? undefined;

        const tempChannel = await guild.channels.create({
          name: `${member.displayName}'s VC`,
          type: ChannelType.GuildVoice,
          parent: categoryId,
          userLimit: 0,
          permissionOverwrites: [
            {
              id: guild.roles.everyone.id,
              deny: ["Connect", "ViewChannel"],
            },
            {
              id: member.id,
              allow: ["Connect", "ViewChannel", "ManageChannels", "MoveMembers", "MuteMembers"],
            },
          ],
        });

        tempChannels.add(tempChannel.id);

        await member.voice.setChannel(tempChannel).catch(() => {});

        logger.info({ channelId: tempChannel.id, userId: member.id }, "Created temp VC");
      }

      if (oldState.channelId && tempChannels.has(oldState.channelId)) {
        const channel = oldState.channel;
        if (channel && channel.type === ChannelType.GuildVoice && channel.members.size === 0) {
          await channel.delete("Temp VC empty").catch(() => {});
          tempChannels.delete(oldState.channelId);
          logger.info({ channelId: oldState.channelId }, "Deleted empty temp VC");
        }
      }
    } catch (err) {
      logger.error({ err }, "Error handling temp VC voice state update");
    }
  });
}
