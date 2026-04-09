import { useGuilds, useUser } from "@/hooks/useUser";
import { loginUrl } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link, useLocation } from "wouter";

function GuildIcon({ guild }: { guild: any }) {
  if (guild.icon) {
    return (
      <img
        src={`https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=64`}
        alt={guild.name}
        className="w-12 h-12 rounded-full"
      />
    );
  }
  return (
    <div className="w-12 h-12 rounded-full bg-[#5865f2] flex items-center justify-center font-bold text-white text-lg">
      {guild.name.charAt(0).toUpperCase()}
    </div>
  );
}

export default function GuildSelect() {
  const { data: user, isLoading: userLoading } = useUser();
  const { data: guilds, isLoading: guildsLoading } = useGuilds();
  const [, setLocation] = useLocation();

  if (userLoading) {
    return (
      <div className="min-h-screen bg-[#1a1b2e] flex items-center justify-center">
        <div className="text-white text-lg">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#1a1b2e] flex items-center justify-center">
        <div className="text-center">
          <p className="text-white text-xl mb-4">You need to log in first</p>
          <a href={loginUrl}>
            <Button className="bg-[#5865f2] hover:bg-[#4752c4]">Login with Discord</Button>
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#1a1b2e] to-[#16213e] text-white">
      <nav className="border-b border-white/10 bg-[#1a1b2e]/80 sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/">
            <span className="flex items-center gap-2 cursor-pointer">
              <span className="text-2xl">🤖</span>
              <span className="font-bold text-xl">UtilityBot</span>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            {user.avatar ? (
              <img
                src={`https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=32`}
                alt={user.username}
                className="w-8 h-8 rounded-full"
              />
            ) : null}
            <span className="text-white/70 text-sm">{user.username}</span>
            <a href="/api/dashboard/auth/logout">
              <Button variant="outline" size="sm" className="border-white/20 text-white/70 hover:text-white hover:bg-white/10">
                Logout
              </Button>
            </a>
          </div>
        </div>
      </nav>

      <div className="max-w-4xl mx-auto px-4 py-12">
        <h1 className="text-3xl font-bold mb-2">Select a Server</h1>
        <p className="text-white/60 mb-8">Manage a server where you have administrator permissions and UtilityBot is present.</p>

        {guildsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-20 rounded-2xl bg-white/5" />
            ))}
          </div>
        ) : !guilds || guilds.length === 0 ? (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-8 text-center">
            <div className="text-4xl mb-4">🤖</div>
            <p className="text-white/70 mb-4">No servers found where you have admin access and UtilityBot is present.</p>
            <p className="text-white/50 text-sm mb-6">
              Add UtilityBot to a server you manage to get started.
            </p>
            <a
              href={`https://discord.com/api/oauth2/authorize?client_id=${import.meta.env.VITE_DISCORD_CLIENT_ID}&permissions=8&scope=bot+applications.commands`}
              target="_blank"
              rel="noreferrer"
            >
              <Button className="bg-[#5865f2] hover:bg-[#4752c4]">
                Add UtilityBot to a Server
              </Button>
            </a>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {guilds.map(guild => (
              <button
                key={guild.id}
                onClick={() => setLocation(`/dashboard/${guild.id}`)}
                className="bg-white/5 border border-white/10 rounded-2xl p-5 flex items-center gap-4 hover:bg-white/10 hover:border-[#5865f2]/50 transition-all text-left group"
              >
                <GuildIcon guild={guild} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{guild.name}</div>
                  <div className="text-white/50 text-sm">Click to manage</div>
                </div>
                <svg className="w-5 h-5 text-white/30 group-hover:text-[#5865f2] transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
