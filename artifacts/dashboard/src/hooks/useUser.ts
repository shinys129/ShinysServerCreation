import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";

export interface DiscordUser {
  id: string;
  username: string;
  discriminator: string;
  avatar: string | null;
  guilds: DiscordGuild[];
}

export interface DiscordGuild {
  id: string;
  name: string;
  icon: string | null;
  permissions: string;
  botPresent?: boolean;
  dbInfo?: any;
}

export function useUser() {
  return useQuery<DiscordUser>({
    queryKey: ["me"],
    queryFn: () => apiGet<DiscordUser>("/auth/me"),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}

export function useGuilds() {
  return useQuery<DiscordGuild[]>({
    queryKey: ["guilds"],
    queryFn: () => apiGet<DiscordGuild[]>("/guilds"),
    retry: false,
    staleTime: 2 * 60 * 1000,
  });
}
