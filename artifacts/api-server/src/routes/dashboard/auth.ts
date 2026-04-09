import { Router, type Request, type Response } from "express";
import { randomBytes } from "crypto";
import { logger } from "../../lib/logger";
import type { SessionUser } from "../../types";

const router = Router();

const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID!;
const DISCORD_CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET!;

interface DiscordTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  scope: string;
}

interface DiscordUser {
  id: string;
  username: string;
  discriminator: string;
  avatar: string | null;
}

interface DiscordGuild {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  permissions: string;
}

function getRedirectUri(): string {
  const host = process.env.APP_URL ?? `http://localhost:${process.env.PORT}`;
  return `${host}/api/dashboard/auth/callback`;
}

router.get("/auth/login", (req: Request, res: Response) => {
  const state = randomBytes(16).toString("hex");
  req.session.oauthState = state;

  const redirectUri = getRedirectUri();
  const params = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "identify guilds",
    state,
  });
  res.redirect(`https://discord.com/api/oauth2/authorize?${params}`);
});

router.get("/auth/callback", async (req: Request, res: Response) => {
  const code = req.query.code as string;
  const returnedState = req.query.state as string;
  const expectedState = req.session?.oauthState;

  if (!code) {
    res.status(400).json({ error: "No code provided" });
    return;
  }

  if (!expectedState || returnedState !== expectedState) {
    logger.warn("OAuth state mismatch — possible CSRF attempt");
    res.redirect("/?error=state_mismatch");
    return;
  }

  delete req.session.oauthState;

  try {
    const redirectUri = getRedirectUri();
    const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        client_secret: DISCORD_CLIENT_SECRET,
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenRes.ok) {
      logger.error({ status: tokenRes.status }, "Discord token exchange failed");
      res.redirect("/?error=auth_failed");
      return;
    }

    const tokens = await tokenRes.json() as DiscordTokenResponse;
    const userRes = await fetch("https://discord.com/api/users/@me", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const user = await userRes.json() as DiscordUser;

    const guildsRes = await fetch("https://discord.com/api/users/@me/guilds", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const userGuilds = await guildsRes.json() as DiscordGuild[];

    const sessionUser: SessionUser = {
      id: user.id,
      username: user.username,
      discriminator: user.discriminator,
      avatar: user.avatar,
      accessToken: tokens.access_token,
      guilds: userGuilds,
    };
    req.session.user = sessionUser;

    res.redirect("/?logged_in=1");
  } catch (err) {
    logger.error({ err }, "OAuth callback error");
    res.redirect("/?error=auth_failed");
  }
});

router.get("/auth/logout", (req: Request, res: Response) => {
  req.session.destroy(() => {
    res.redirect("/");
  });
});

router.get("/auth/me", (req: Request, res: Response) => {
  if (!req.session?.user) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  res.json(req.session.user);
});

export default router;
