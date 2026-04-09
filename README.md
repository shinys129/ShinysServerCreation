# Discord Utility Bot

A feature-rich, self-hosted Discord bot with a web dashboard. A free alternative to MEE6, Carl-bot, Dyno, and YAGPDB — all features included at no cost.

## Features

- **Moderation** — Automod (bad words, spam, links, caps, mentions, invites), logging, verification
- **Roles** — Button roles, reaction roles, timed roles
- **Messages** — Scheduled messages, sticky messages, welcome messages, embeds, tags
- **Fun & Utility** — Polls, giveaways, birthdays, reminders, counters
- **Voice** — Temporary voice channels (per-user)
- **Server Management** — Backup & restore, server cloning, server templates, category creation
- **Web Dashboard** — Manage all settings via a React web UI with Discord OAuth login

34 slash commands deployed globally.

## Requirements

- Node.js 20+
- pnpm (`npm install -g pnpm`)
- PostgreSQL database

## Setup

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd <repo-name>
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Create a Discord application

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications)
2. Create a new application
3. Under **Bot**, create a bot and copy the token
4. Under **OAuth2 > General**, copy the Client ID and Client Secret
5. Add your redirect URI under **OAuth2 > Redirects**: `http://your-domain/api/dashboard/auth/callback`

### 4. Configure environment variables

Create a `.env` file or set the following environment variables:

```env
# Discord
DISCORD_TOKEN=your_bot_token
DISCORD_CLIENT_ID=your_client_id
DISCORD_CLIENT_SECRET=your_client_secret

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/dbname

# App
PORT=8080
BASE_PATH=/
APP_URL=http://your-domain-or-ip

# Session (generate a random string)
SESSION_SECRET=some_long_random_secret
```

### 5. Push the database schema

```bash
pnpm --filter @workspace/db run push
```

### 6. Run the bot and API server

```bash
# Development
pnpm --filter @workspace/api-server run dev

# Production (build first, then start)
pnpm --filter @workspace/api-server run build
pnpm --filter @workspace/api-server run start
```

### 7. Run the dashboard (optional)

The dashboard is a React SPA. In production, build it and serve the static files:

```bash
PORT=3000 BASE_PATH=/ pnpm --filter @workspace/dashboard run build
```

The built files will be in `artifacts/dashboard/dist/public/`. Serve them with nginx, Caddy, or any static file server alongside the API.

For development:

```bash
PORT=3000 BASE_PATH=/ pnpm --filter @workspace/dashboard run dev
```

## Inviting the bot

Generate an invite link from the Discord Developer Portal under **OAuth2 > URL Generator**. Select the `bot` and `applications.commands` scopes, and grant the permissions your use case requires.

## Project Structure

```
artifacts/
  api-server/     # Express API + Discord.js bot
  dashboard/      # React + Vite web dashboard
lib/
  db/             # PostgreSQL schema + Drizzle ORM
  api-spec/       # OpenAPI spec + code generation
  api-client-react/ # Generated React Query API client
```

## Tech Stack

- **Bot/API**: Node.js, Discord.js v14, Express 5, TypeScript
- **Database**: PostgreSQL, Drizzle ORM
- **Dashboard**: React 19, Vite, Tailwind CSS v4, TanStack Query
- **Package manager**: pnpm workspaces
