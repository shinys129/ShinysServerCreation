import { ChannelType } from "discord.js";

export interface BlueprintChannel {
  name: string;
  type: ChannelType.GuildText | ChannelType.GuildVoice | ChannelType.GuildAnnouncement | ChannelType.GuildForum | ChannelType.GuildStageVoice;
  topic?: string;
  nsfw?: boolean;
  rateLimitPerUser?: number;
  userLimit?: number;
  position: number;
}

export interface BlueprintCategory {
  name: string;
  position: number;
  channels: BlueprintChannel[];
}

export interface BlueprintRole {
  name: string;
  color: string;
  hoist: boolean;
  mentionable: boolean;
  position: number;
}

export interface Blueprint {
  id: string;
  name: string;
  description: string;
  emoji: string;
  roles: BlueprintRole[];
  categories: BlueprintCategory[];
  standaloneChannels: BlueprintChannel[];
}

export const BUILT_IN_BLUEPRINTS: Blueprint[] = [
  {
    id: "gaming",
    name: "Gaming Community",
    description: "A full-featured gaming server with LFG, game channels, and voice rooms",
    emoji: "🎮",
    roles: [
      { name: "Admin", color: "#e74c3c", hoist: true, mentionable: false, position: 5 },
      { name: "Moderator", color: "#e67e22", hoist: true, mentionable: true, position: 4 },
      { name: "Verified", color: "#2ecc71", hoist: false, mentionable: false, position: 3 },
      { name: "Member", color: "#3498db", hoist: false, mentionable: false, position: 2 },
      { name: "Bot", color: "#95a5a6", hoist: true, mentionable: false, position: 1 },
    ],
    standaloneChannels: [],
    categories: [
      {
        name: "📋 INFORMATION",
        position: 0,
        channels: [
          { name: "rules", type: ChannelType.GuildText, topic: "Server rules — read before participating", position: 0 },
          { name: "announcements", type: ChannelType.GuildAnnouncement, topic: "Important server announcements", position: 1 },
          { name: "welcome", type: ChannelType.GuildText, topic: "Welcome new members!", position: 2 },
          { name: "roles", type: ChannelType.GuildText, topic: "Pick up your roles here", position: 3 },
        ],
      },
      {
        name: "💬 GENERAL",
        position: 1,
        channels: [
          { name: "general", type: ChannelType.GuildText, topic: "General chat for everything", position: 0 },
          { name: "memes", type: ChannelType.GuildText, topic: "Drop your best memes here", position: 1 },
          { name: "off-topic", type: ChannelType.GuildText, topic: "Anything goes (within reason)", position: 2 },
          { name: "bot-commands", type: ChannelType.GuildText, topic: "Use bot commands here", position: 3 },
          { name: "🔊 Lounge", type: ChannelType.GuildVoice, userLimit: 0, position: 4 },
        ],
      },
      {
        name: "🎮 GAMING",
        position: 2,
        channels: [
          { name: "looking-for-group", type: ChannelType.GuildText, topic: "Find teammates here — mention the game and platform", position: 0 },
          { name: "game-clips", type: ChannelType.GuildText, topic: "Share your best clips and highlights", position: 1 },
          { name: "gaming-discussion", type: ChannelType.GuildText, topic: "Talk about any game", position: 2 },
          { name: "game-news", type: ChannelType.GuildText, topic: "Latest news and updates from the gaming world", position: 3 },
          { name: "🔊 Gaming 1", type: ChannelType.GuildVoice, userLimit: 5, position: 4 },
          { name: "🔊 Gaming 2", type: ChannelType.GuildVoice, userLimit: 5, position: 5 },
          { name: "🔊 Gaming 3", type: ChannelType.GuildVoice, userLimit: 5, position: 6 },
        ],
      },
      {
        name: "🏆 COMPETITIVE",
        position: 3,
        channels: [
          { name: "team-chat", type: ChannelType.GuildText, topic: "Competitive team coordination", position: 0 },
          { name: "results", type: ChannelType.GuildText, topic: "Post match results and scores", position: 1 },
          { name: "strategies", type: ChannelType.GuildText, topic: "Share and discuss strategies", position: 2 },
          { name: "🔊 Scrim Room 1", type: ChannelType.GuildVoice, userLimit: 6, position: 3 },
          { name: "🔊 Scrim Room 2", type: ChannelType.GuildVoice, userLimit: 6, position: 4 },
        ],
      },
      {
        name: "🛠️ STAFF",
        position: 4,
        channels: [
          { name: "staff-chat", type: ChannelType.GuildText, topic: "Staff-only discussion", position: 0 },
          { name: "mod-log", type: ChannelType.GuildText, topic: "Moderation action log", position: 1 },
          { name: "🔊 Staff Room", type: ChannelType.GuildVoice, position: 2 },
        ],
      },
    ],
  },

  {
    id: "community",
    name: "General Community",
    description: "A welcoming community server for any topic with all the essentials",
    emoji: "🌐",
    roles: [
      { name: "Admin", color: "#9b59b6", hoist: true, mentionable: false, position: 5 },
      { name: "Moderator", color: "#3498db", hoist: true, mentionable: true, position: 4 },
      { name: "Regular", color: "#2ecc71", hoist: true, mentionable: false, position: 3 },
      { name: "Member", color: "#95a5a6", hoist: false, mentionable: false, position: 2 },
      { name: "Newcomer", color: "#607d8b", hoist: false, mentionable: false, position: 1 },
    ],
    standaloneChannels: [],
    categories: [
      {
        name: "📋 INFO",
        position: 0,
        channels: [
          { name: "rules", type: ChannelType.GuildText, topic: "Community rules and guidelines", position: 0 },
          { name: "announcements", type: ChannelType.GuildAnnouncement, topic: "Server news and announcements", position: 1 },
          { name: "faq", type: ChannelType.GuildText, topic: "Frequently asked questions", position: 2 },
          { name: "roles", type: ChannelType.GuildText, topic: "Assign yourself roles here", position: 3 },
        ],
      },
      {
        name: "👋 INTRODUCTIONS",
        position: 1,
        channels: [
          { name: "introduce-yourself", type: ChannelType.GuildText, topic: "Tell the community a bit about yourself!", position: 0 },
          { name: "welcome", type: ChannelType.GuildText, topic: "Welcome new members", position: 1 },
        ],
      },
      {
        name: "💬 GENERAL",
        position: 2,
        channels: [
          { name: "general", type: ChannelType.GuildText, topic: "General conversation", position: 0 },
          { name: "off-topic", type: ChannelType.GuildText, topic: "Anything goes (keep it friendly)", position: 1 },
          { name: "memes", type: ChannelType.GuildText, topic: "Post your memes here", position: 2 },
          { name: "bot-commands", type: ChannelType.GuildText, topic: "Bot commands go here", position: 3 },
          { name: "🔊 General Voice", type: ChannelType.GuildVoice, position: 4 },
          { name: "🔊 Chill", type: ChannelType.GuildVoice, position: 5 },
        ],
      },
      {
        name: "🎨 MEDIA",
        position: 3,
        channels: [
          { name: "photos", type: ChannelType.GuildText, topic: "Share photos and images", position: 0 },
          { name: "art", type: ChannelType.GuildText, topic: "Share your artwork and creative work", position: 1 },
          { name: "music", type: ChannelType.GuildText, topic: "Share music recommendations", position: 2 },
          { name: "videos", type: ChannelType.GuildText, topic: "Share interesting videos", position: 3 },
        ],
      },
      {
        name: "🎉 EVENTS",
        position: 4,
        channels: [
          { name: "events", type: ChannelType.GuildText, topic: "Upcoming events and activities", position: 0 },
          { name: "giveaways", type: ChannelType.GuildText, topic: "Giveaway announcements and entries", position: 1 },
          { name: "polls", type: ChannelType.GuildText, topic: "Community polls and votes", position: 2 },
        ],
      },
      {
        name: "🛡️ STAFF",
        position: 5,
        channels: [
          { name: "staff-chat", type: ChannelType.GuildText, topic: "Staff-only channel", position: 0 },
          { name: "mod-log", type: ChannelType.GuildText, topic: "Moderation logs", position: 1 },
          { name: "🔊 Staff Voice", type: ChannelType.GuildVoice, position: 2 },
        ],
      },
    ],
  },

  {
    id: "study",
    name: "Study Group",
    description: "A focused learning server with subject channels and quiet study rooms",
    emoji: "📚",
    roles: [
      { name: "Admin", color: "#e74c3c", hoist: true, mentionable: false, position: 5 },
      { name: "Tutor", color: "#f39c12", hoist: true, mentionable: true, position: 4 },
      { name: "Graduate", color: "#27ae60", hoist: true, mentionable: false, position: 3 },
      { name: "Student", color: "#2980b9", hoist: false, mentionable: false, position: 2 },
      { name: "Bot", color: "#95a5a6", hoist: false, mentionable: false, position: 1 },
    ],
    standaloneChannels: [],
    categories: [
      {
        name: "📋 INFORMATION",
        position: 0,
        channels: [
          { name: "rules", type: ChannelType.GuildText, topic: "Community guidelines and code of conduct", position: 0 },
          { name: "announcements", type: ChannelType.GuildAnnouncement, topic: "Important announcements", position: 1 },
          { name: "resources", type: ChannelType.GuildText, topic: "Useful study resources and links", position: 2 },
          { name: "introductions", type: ChannelType.GuildText, topic: "Introduce yourself and what you're studying", position: 3 },
        ],
      },
      {
        name: "💬 GENERAL",
        position: 1,
        channels: [
          { name: "general", type: ChannelType.GuildText, topic: "General chat", position: 0 },
          { name: "off-topic", type: ChannelType.GuildText, topic: "Non-study chat", position: 1 },
          { name: "motivation", type: ChannelType.GuildText, topic: "Share motivational content and study wins", position: 2 },
          { name: "🔊 Chill Lounge", type: ChannelType.GuildVoice, position: 3 },
        ],
      },
      {
        name: "📝 STUDY HUB",
        position: 2,
        channels: [
          { name: "study-chat", type: ChannelType.GuildText, topic: "Study-related discussion", position: 0 },
          { name: "homework-help", type: ChannelType.GuildText, topic: "Ask for help with homework and assignments", position: 1 },
          { name: "study-resources", type: ChannelType.GuildText, topic: "Share helpful notes, links, and materials", position: 2 },
          { name: "🔊 Study Room 1", type: ChannelType.GuildVoice, userLimit: 10, position: 3 },
          { name: "🔊 Study Room 2", type: ChannelType.GuildVoice, userLimit: 10, position: 4 },
          { name: "🔊 Study Room 3", type: ChannelType.GuildVoice, userLimit: 10, position: 5 },
        ],
      },
      {
        name: "📖 SUBJECTS",
        position: 3,
        channels: [
          { name: "math", type: ChannelType.GuildText, topic: "Math discussion and help", position: 0 },
          { name: "science", type: ChannelType.GuildText, topic: "Science topics and questions", position: 1 },
          { name: "english-writing", type: ChannelType.GuildText, topic: "Writing, grammar, and literature", position: 2 },
          { name: "history", type: ChannelType.GuildText, topic: "History and social studies", position: 3 },
          { name: "programming", type: ChannelType.GuildText, topic: "Computer science and coding", position: 4 },
          { name: "languages", type: ChannelType.GuildText, topic: "Foreign language learning", position: 5 },
        ],
      },
      {
        name: "🛠️ STAFF",
        position: 4,
        channels: [
          { name: "tutor-chat", type: ChannelType.GuildText, topic: "Tutor and admin discussion", position: 0 },
          { name: "🔊 Tutor Voice", type: ChannelType.GuildVoice, position: 1 },
        ],
      },
    ],
  },

  {
    id: "business",
    name: "Business / Professional",
    description: "A clean professional workspace server for teams and organizations",
    emoji: "💼",
    roles: [
      { name: "Owner", color: "#e74c3c", hoist: true, mentionable: false, position: 6 },
      { name: "Manager", color: "#e67e22", hoist: true, mentionable: true, position: 5 },
      { name: "Team Lead", color: "#f1c40f", hoist: true, mentionable: true, position: 4 },
      { name: "Employee", color: "#2ecc71", hoist: false, mentionable: false, position: 3 },
      { name: "Client", color: "#3498db", hoist: true, mentionable: false, position: 2 },
      { name: "Bot", color: "#95a5a6", hoist: false, mentionable: false, position: 1 },
    ],
    standaloneChannels: [],
    categories: [
      {
        name: "🏢 COMPANY",
        position: 0,
        channels: [
          { name: "announcements", type: ChannelType.GuildAnnouncement, topic: "Company-wide announcements", position: 0 },
          { name: "general", type: ChannelType.GuildText, topic: "General team communication", position: 1 },
          { name: "resources", type: ChannelType.GuildText, topic: "Useful documents, links and resources", position: 2 },
          { name: "onboarding", type: ChannelType.GuildText, topic: "New employee information and guides", position: 3 },
        ],
      },
      {
        name: "📁 PROJECTS",
        position: 1,
        channels: [
          { name: "project-updates", type: ChannelType.GuildText, topic: "Cross-project updates and milestones", position: 0 },
          { name: "project-alpha", type: ChannelType.GuildText, topic: "Project Alpha discussion", position: 1 },
          { name: "project-beta", type: ChannelType.GuildText, topic: "Project Beta discussion", position: 2 },
          { name: "deadlines", type: ChannelType.GuildText, topic: "Deadline tracking and reminders", position: 3 },
          { name: "🔊 Meeting Room", type: ChannelType.GuildVoice, position: 4 },
          { name: "🔊 Meeting Room 2", type: ChannelType.GuildVoice, position: 5 },
        ],
      },
      {
        name: "🏗️ DEPARTMENTS",
        position: 2,
        channels: [
          { name: "marketing", type: ChannelType.GuildText, topic: "Marketing team channel", position: 0 },
          { name: "development", type: ChannelType.GuildText, topic: "Development team channel", position: 1 },
          { name: "design", type: ChannelType.GuildText, topic: "Design team channel", position: 2 },
          { name: "sales", type: ChannelType.GuildText, topic: "Sales team channel", position: 3 },
          { name: "support", type: ChannelType.GuildText, topic: "Support team channel", position: 4 },
        ],
      },
      {
        name: "🤝 CLIENTS",
        position: 3,
        channels: [
          { name: "client-announcements", type: ChannelType.GuildText, topic: "Updates for clients", position: 0 },
          { name: "client-support", type: ChannelType.GuildText, topic: "Client support and inquiries", position: 1 },
          { name: "🔊 Client Call Room", type: ChannelType.GuildVoice, position: 2 },
        ],
      },
      {
        name: "🔒 MANAGEMENT",
        position: 4,
        channels: [
          { name: "management-chat", type: ChannelType.GuildText, topic: "Management team discussion", position: 0 },
          { name: "hr-policies", type: ChannelType.GuildText, topic: "HR policies and documentation", position: 1 },
          { name: "🔊 Executive Room", type: ChannelType.GuildVoice, position: 2 },
        ],
      },
    ],
  },

  {
    id: "creator",
    name: "Content Creator",
    description: "A community hub for content creators with fan, media, and exclusive channels",
    emoji: "🎬",
    roles: [
      { name: "Admin", color: "#e74c3c", hoist: true, mentionable: false, position: 6 },
      { name: "Moderator", color: "#e67e22", hoist: true, mentionable: true, position: 5 },
      { name: "VIP", color: "#f1c40f", hoist: true, mentionable: false, position: 4 },
      { name: "Subscriber", color: "#9b59b6", hoist: true, mentionable: false, position: 3 },
      { name: "Member", color: "#3498db", hoist: false, mentionable: false, position: 2 },
      { name: "Bot", color: "#95a5a6", hoist: false, mentionable: false, position: 1 },
    ],
    standaloneChannels: [],
    categories: [
      {
        name: "📢 UPDATES",
        position: 0,
        channels: [
          { name: "announcements", type: ChannelType.GuildAnnouncement, topic: "Creator announcements and updates", position: 0 },
          { name: "new-content", type: ChannelType.GuildAnnouncement, topic: "New videos, streams, and posts", position: 1 },
          { name: "rules", type: ChannelType.GuildText, topic: "Community rules", position: 2 },
        ],
      },
      {
        name: "💬 COMMUNITY",
        position: 1,
        channels: [
          { name: "general", type: ChannelType.GuildText, topic: "General community chat", position: 0 },
          { name: "introductions", type: ChannelType.GuildText, topic: "Introduce yourself to the community", position: 1 },
          { name: "off-topic", type: ChannelType.GuildText, topic: "Off-topic chat", position: 2 },
          { name: "fan-art", type: ChannelType.GuildText, topic: "Share your fan art and creations", position: 3 },
          { name: "clips-highlights", type: ChannelType.GuildText, topic: "Share content clips and highlights", position: 4 },
          { name: "🔊 Community Voice", type: ChannelType.GuildVoice, position: 5 },
        ],
      },
      {
        name: "⭐ VIP LOUNGE",
        position: 2,
        channels: [
          { name: "vip-chat", type: ChannelType.GuildText, topic: "Exclusive VIP discussion", position: 0 },
          { name: "early-access", type: ChannelType.GuildText, topic: "Early access content and sneak peeks", position: 1 },
          { name: "🔊 VIP Voice", type: ChannelType.GuildVoice, userLimit: 15, position: 2 },
        ],
      },
      {
        name: "🎙️ STREAMS",
        position: 3,
        channels: [
          { name: "stream-schedule", type: ChannelType.GuildText, topic: "Upcoming stream schedule", position: 0 },
          { name: "stream-chat", type: ChannelType.GuildText, topic: "Chat during streams", position: 1 },
          { name: "stream-clips", type: ChannelType.GuildText, topic: "Post your stream clips here", position: 2 },
          { name: "🔊 Watch Party", type: ChannelType.GuildStageVoice, position: 3 },
        ],
      },
      {
        name: "🛡️ STAFF",
        position: 4,
        channels: [
          { name: "staff-chat", type: ChannelType.GuildText, topic: "Staff-only communication", position: 0 },
          { name: "mod-log", type: ChannelType.GuildText, topic: "Moderation action log", position: 1 },
          { name: "🔊 Staff Room", type: ChannelType.GuildVoice, position: 2 },
        ],
      },
    ],
  },

  {
    id: "mass-inc",
    name: "OP Dex Mass Inc",
    description: "A Pokémon mass incense server with spawn zones, coliseum, marketplace, and 200 numbered incense channels",
    emoji: "🌍",
    roles: [
      { name: "Staff", color: "#e74c3c", hoist: false, mentionable: false, position: 2 },
      { name: "Pokémon Trainer", color: "#3498db", hoist: false, mentionable: false, position: 4 },
      { name: "Admin", color: "#9b59b6", hoist: false, mentionable: false, position: 6 },
      { name: "Founder", color: "#fcff00", hoist: false, mentionable: false, position: 22 },
    ],
    standaloneChannels: [],
    categories: [
      {
        name: "── .✦ 𝚂𝚝𝚊𝚏𝚏 𝙲𝚑𝚊𝚗𝚗𝚎𝚕𝚜 ✦.──",
        position: 0,
        channels: [
          { name: "『💖』welcomeㆍlogs", type: ChannelType.GuildText, position: 0 },
          { name: "『💎』adminㆍchat", type: ChannelType.GuildText, position: 1 },
          { name: "『💻』staffㆍchat", type: ChannelType.GuildText, position: 2 },
          { name: "『📖』staffㆍcommands", type: ChannelType.GuildText, position: 3 },
          { name: "『🪵』modㆍlogs", type: ChannelType.GuildText, position: 4 },
          { name: "ticket-logs", type: ChannelType.GuildText, position: 5 },
        ],
      },
      {
        name: "── .✦ 𝚂𝚞𝚙𝚙𝚘𝚛𝚝 𝚃𝚒𝚌𝚔𝚎𝚝𝚜 ✦.──",
        position: 1,
        channels: [],
      },
      {
        name: "── .✦ 𝙾𝙿 𝙷𝚎𝚊𝚍𝚚𝚞𝚊𝚛𝚝𝚎𝚛𝚜 ✦.──",
        position: 2,
        channels: [
          { name: "『📣』announcements", type: ChannelType.GuildText, position: 0 },
          { name: "『📖』rulesㆍandㆍaccess", type: ChannelType.GuildText, position: 1 },
          { name: "『📝』changeㆍlogs", type: ChannelType.GuildText, position: 2 },
          { name: "『🎨』colorㆍroles", type: ChannelType.GuildText, position: 3 },
          { name: "『🧍』identityㆍroles", type: ChannelType.GuildText, position: 4 },
          { name: "『📨』tickets", type: ChannelType.GuildText, position: 5, topic: "Please be sure to send forward the adequate screenshots and information and then @staff so that we can get to you as soon as possible❤️" },
        ],
      },
      {
        name: "── .✦ 𝙲𝚘𝚖𝚖𝚞𝚗𝚒𝚝𝚢 𝙷𝚞𝚋 ✦.──",
        position: 3,
        channels: [
          { name: "『💭』general", type: ChannelType.GuildText, position: 0 },
          { name: "『🔩』botㆍcommands", type: ChannelType.GuildText, position: 1 },
          { name: "『🪛』botㆍcommandsㆍ2", type: ChannelType.GuildText, position: 2 },
          { name: "『✨』redeemㆍshack", type: ChannelType.GuildText, position: 3 },
          { name: "『🌅』mediaㆍroom", type: ChannelType.GuildText, position: 4 },
          { name: "『🌟』serverㆍstarboard", type: ChannelType.GuildText, position: 5 },
        ],
      },
      {
        name: "── .✦ Spawn 𝚉𝚘𝚗𝚎 ✦.──",
        position: 4,
        channels: [
          { name: "『🏵️』ffaㆍspawnsㆍ1", type: ChannelType.GuildText, position: 0 },
          { name: "『💮』ffaㆍspawnsㆍ2", type: ChannelType.GuildText, position: 1 },
          { name: "『🏵️』ffaㆍspawnsㆍ3", type: ChannelType.GuildText, position: 2 },
          { name: "『💮』ffaㆍspawnsㆍ4", type: ChannelType.GuildText, position: 3 },
          { name: "『🧪』infiniteㆍincenseㆍ1", type: ChannelType.GuildText, position: 4 },
          { name: "『🧪』infiniteㆍincenseㆍ2", type: ChannelType.GuildText, position: 5 },
        ],
      },
      {
        name: "── .✦ Colliseum ✦.──",
        position: 5,
        channels: [
          { name: "『✍️』tournamentㆍrules", type: ChannelType.GuildText, position: 0 },
          { name: "『🏆』tournamentㆍsignup", type: ChannelType.GuildText, position: 1 },
          { name: "『🏛️』indigoㆍplateau", type: ChannelType.GuildText, position: 2 },
          { name: "『🪽』hallㆍofㆍchampions", type: ChannelType.GuildText, position: 3 },
          { name: "『🤖』tournamentㆍcommands", type: ChannelType.GuildText, position: 4 },
          { name: "『🥊』trainingㆍgrounds", type: ChannelType.GuildText, position: 5 },
          { name: "『🔔』tournamentㆍnews", type: ChannelType.GuildText, position: 6 },
          { name: "『🥊』trainingㆍgrounds2", type: ChannelType.GuildText, position: 7 },
        ],
      },
      {
        name: "── .✦ 𝙼𝚊𝚛𝚔𝚎𝚝𝚙𝚕𝚊𝚌𝚎 ✦.──",
        position: 6,
        channels: [
          { name: "『📈』wantㆍtoㆍsell", type: ChannelType.GuildText, position: 0 },
          { name: "『💰』wantㆍtoㆍbuy", type: ChannelType.GuildText, position: 1 },
          { name: "『🤝🏼』tradingㆍroomㆍ1", type: ChannelType.GuildText, position: 2 },
          { name: "『🔂』tradingㆍroomㆍ2", type: ChannelType.GuildText, position: 3 },
        ],
      },
      {
        name: "── .✦ Mass 𝙸𝚗𝚌𝚎𝚗𝚜𝚎 ✦.──",
        position: 7,
        channels: [
          { name: "『👍🏼』rulesㆍandㆍaccess", type: ChannelType.GuildText, position: 0 },
          { name: "『🔔』incenseㆍannouncements", type: ChannelType.GuildText, position: 1 },
          { name: "『📅』orgㆍroom", type: ChannelType.GuildText, position: 2 },
          { name: "『🎙️』incenseㆍchat", type: ChannelType.GuildText, position: 3 },
          { name: "『👨🏻‍💻』incenseㆍcommands", type: ChannelType.GuildText, position: 4 },
          { name: "『👩🏼‍💻』incenseㆍcommandsㆍ2", type: ChannelType.GuildText, position: 5 },
          { name: "『💿』incenseㆍinfo", type: ChannelType.GuildText, position: 6 },
        ],
      },
      {
        name: "╔═ ❀•°❀°•❀ Incense Chaos ❀•°❀°•❀ ═╗",
        position: 8,
        channels: Array.from({ length: 50 }, (_, i) => ({
          name: `๋࣭⭑│${i + 1}`,
          type: ChannelType.GuildText as const,
          position: i,
        })),
      },
      {
        name: "╔═ ❀•°❀°• Incense Frenzy •°❀°•❀ ═╗",
        position: 9,
        channels: Array.from({ length: 50 }, (_, i) => ({
          name: `⋆˚✿˖°│${i + 51}`,
          type: ChannelType.GuildText as const,
          position: i,
        })),
      },
      {
        name: "── .✦ 𝙿𝚘𝚔𝚎́𝚝𝚠𝚘 𝙻𝚘𝚌𝚔𝚜 𝟹 ✦.──",
        position: 10,
        channels: Array.from({ length: 50 }, (_, i) => ({
          name: `๋࣭⭑│${i + 101}`,
          type: ChannelType.GuildText as const,
          position: i,
        })),
      },
      {
        name: "── .✦ 𝙿𝚘𝚔𝚎́𝚝𝚠𝚘 𝙻𝚘𝚌𝚔𝚜 𝟺 ✦.──",
        position: 11,
        channels: Array.from({ length: 50 }, (_, i) => ({
          name: `⋆˚✿˖°│${i + 151}`,
          type: ChannelType.GuildText as const,
          position: i,
        })),
      },
      {
        name: "── .✦ 𝙻𝚘𝚐𝚜 ✦.──",
        position: 12,
        channels: [
          { name: "level-up", type: ChannelType.GuildText, position: 0 },
          { name: "message-log", type: ChannelType.GuildText, position: 1 },
          { name: "member-log", type: ChannelType.GuildText, position: 2 },
        ],
      },
    ],
  },
];

export function findBlueprint(nameOrId: string): Blueprint | undefined {
  const lower = nameOrId.toLowerCase();
  return BUILT_IN_BLUEPRINTS.find(
    b => b.id === lower || b.name.toLowerCase() === lower
  );
}
