import { useUser } from "@/hooks/useUser";
import { loginUrl } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";

const FEATURES = [
  { icon: "📁", title: "Channel Management", desc: "Create, clone, lock, and sync channel categories in bulk" },
  { icon: "📝", title: "Embed Creator", desc: "Build beautiful embeds with a visual editor, edit by message ID" },
  { icon: "🏥", title: "Server Health", desc: "Scan for dead channels, permission holes, and infinite invites" },
  { icon: "🎉", title: "Giveaways", desc: "Host giveaways with role requirements and account age filters" },
  { icon: "🔒", title: "Automod", desc: "Advanced auto-moderation rules to keep your server clean" },
  { icon: "🗳️", title: "Polls", desc: "Interactive polls with real-time voting and analytics" },
  { icon: "🎭", title: "Button Roles", desc: "Self-assign roles with interactive buttons, supports exclusive mode" },
  { icon: "📅", title: "Birthdays", desc: "Track and celebrate member birthdays automatically" },
  { icon: "⏰", title: "Reminders", desc: "Set personal and server-wide reminders" },
  { icon: "🏷️", title: "Tags/FAQ", desc: "Create and manage server FAQ tags for quick answers" },
  { icon: "✅", title: "Verification", desc: "Button-based member verification system" },
  { icon: "📋", title: "Logging", desc: "Comprehensive server event logging" },
];

export default function Home() {
  const { data: user, isLoading } = useUser();

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#1a1b2e] to-[#16213e] text-white">
      <nav className="border-b border-white/10 backdrop-blur-sm sticky top-0 z-50 bg-[#1a1b2e]/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🤖</span>
            <span className="font-bold text-xl">UtilityBot</span>
          </div>
          <div className="flex items-center gap-3">
            {isLoading ? null : user ? (
              <Link href="/dashboard">
                <Button variant="default" className="bg-[#5865f2] hover:bg-[#4752c4]">
                  Dashboard →
                </Button>
              </Link>
            ) : (
              <a href={loginUrl}>
                <Button className="bg-[#5865f2] hover:bg-[#4752c4] flex items-center gap-2">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z"/>
                  </svg>
                  Login with Discord
                </Button>
              </a>
            )}
          </div>
        </div>
      </nav>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 text-center">
        <div className="inline-block bg-[#5865f2]/20 text-[#5865f2] border border-[#5865f2]/30 rounded-full px-4 py-1 text-sm mb-6 font-medium">
          Free • No premium tiers • All features unlocked
        </div>
        <h1 className="text-5xl sm:text-6xl font-extrabold mb-6 leading-tight">
          The Discord bot that<br />
          <span className="text-[#5865f2]">replaces them all</span>
        </h1>
        <p className="text-xl text-white/70 max-w-2xl mx-auto mb-10">
          All the features of MEE6, Carl-bot, Dyno, and YAGPDB combined — completely free, with a beautiful dashboard.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          {user ? (
            <Link href="/dashboard">
              <Button size="lg" className="bg-[#5865f2] hover:bg-[#4752c4] text-white px-8">
                Open Dashboard →
              </Button>
            </Link>
          ) : (
            <a href={loginUrl}>
              <Button size="lg" className="bg-[#5865f2] hover:bg-[#4752c4] text-white px-8 flex items-center gap-2">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z"/>
                </svg>
                Add to Discord
              </Button>
            </a>
          )}
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-24">
        <h2 className="text-3xl font-bold text-center mb-12">Everything you need, nothing you don't</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map(f => (
            <div key={f.title} className="bg-white/5 border border-white/10 rounded-2xl p-6 hover:bg-white/10 transition-colors">
              <div className="text-3xl mb-3">{f.icon}</div>
              <h3 className="font-semibold text-lg mb-1">{f.title}</h3>
              <p className="text-white/60 text-sm">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-white/10 py-8 text-center text-white/40 text-sm">
        <p>UtilityBot — The free, open alternative to premium Discord bots</p>
      </footer>
    </div>
  );
}
