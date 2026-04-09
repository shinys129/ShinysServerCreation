import type { Request, Response, NextFunction } from "express";
import type { SessionData } from "express-session";

export interface SessionUser {
  id: string;
  username: string;
  discriminator: string;
  avatar: string | null;
  accessToken: string;
  guilds?: Array<{
    id: string;
    name: string;
    icon: string | null;
    owner: boolean;
    permissions: string;
  }>;
}

declare module "express-session" {
  interface SessionData {
    user?: SessionUser;
    oauthState?: string;
  }
}

export interface AuthRequest extends Request {
  session: Request["session"] & { user?: SessionUser; oauthState?: string };
}

export type RouteHandler = (req: AuthRequest, res: Response, next?: NextFunction) => void | Promise<void>;
