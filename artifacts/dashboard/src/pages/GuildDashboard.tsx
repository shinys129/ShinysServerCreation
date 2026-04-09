import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPatch, apiPost, apiDelete } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useUser } from "@/hooks/useUser";
import { Link } from "wouter";

const TABS = [
  { id: "overview", label: "Overview", icon: "🏠" },
  { id: "settings", label: "Settings", icon: "⚙️" },
  { id: "embeds", label: "Embeds", icon: "📝" },
  { id: "giveaways", label: "Giveaways", icon: "🎉" },
  { id: "tags", label: "Tags", icon: "🏷️" },
  { id: "health", label: "Health", icon: "🏥" },
  { id: "logs", label: "Logs", icon: "📋" },
];

interface Props {
  guildId: string;
}

export default function GuildDashboard({ guildId }: Props) {
  const [activeTab, setActiveTab] = useState("overview");
  const { data: user } = useUser();
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: settings, isLoading: settingsLoading } = useQuery({
    queryKey: ["settings", guildId],
    queryFn: () => apiGet<any>(`/guilds/${guildId}/settings`),
  });

  const { data: guilds } = useQuery({
    queryKey: ["guilds"],
    queryFn: () => apiGet<any[]>("/guilds"),
    staleTime: 5 * 60 * 1000,
  });

  const guild = guilds?.find(g => g.id === guildId);

  const patchSettings = useMutation({
    mutationFn: (updates: any) => apiPatch<any>(`/guilds/${guildId}/settings`, updates),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["settings", guildId] });
      toast({ title: "Settings saved", description: "Your changes have been applied." });
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  return (
    <div className="min-h-screen bg-[#1a1b2e] text-white flex flex-col">
      <nav className="border-b border-white/10 bg-[#1a1b2e]/80 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/dashboard">
              <span className="text-white/50 hover:text-white transition-colors cursor-pointer text-sm">← Servers</span>
            </Link>
            <span className="text-white/30">/</span>
            <span className="font-semibold">{guild?.name ?? guildId}</span>
          </div>
          <div className="flex items-center gap-3">
            {user?.avatar ? (
              <img
                src={`https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=32`}
                alt={user.username}
                className="w-8 h-8 rounded-full"
              />
            ) : null}
            <a href="/api/dashboard/auth/logout">
              <Button variant="outline" size="sm" className="border-white/20 text-white/70 hover:text-white hover:bg-white/10">
                Logout
              </Button>
            </a>
          </div>
        </div>
      </nav>

      <div className="flex flex-1 overflow-hidden">
        <aside className="w-56 border-r border-white/10 p-4 flex flex-col gap-1 shrink-0 bg-[#13141f]">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left ${
                activeTab === tab.id
                  ? "bg-[#5865f2] text-white"
                  : "text-white/60 hover:text-white hover:bg-white/5"
              }`}
            >
              <span>{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </aside>

        <main className="flex-1 overflow-y-auto p-6">
          {activeTab === "overview" && <OverviewTab guildId={guildId} guild={guild} settings={settings} />}
          {activeTab === "settings" && <SettingsTab settings={settings} loading={settingsLoading} onSave={patchSettings.mutate} saving={patchSettings.isPending} />}
          {activeTab === "embeds" && <EmbedsTab guildId={guildId} />}
          {activeTab === "giveaways" && <GiveawaysTab guildId={guildId} />}
          {activeTab === "tags" && <TagsTab guildId={guildId} />}
          {activeTab === "health" && <HealthTab guildId={guildId} />}
          {activeTab === "logs" && <LogsTab guildId={guildId} />}
        </main>
      </div>
    </div>
  );
}

function OverviewTab({ guildId, guild, settings }: any) {
  const commands = [
    "/create-category", "/delete-category", "/sync-category", "/clone-category",
    "/lockdown", "/unlock", "/slowmode-category", "/server-health", "/stats",
    "/embed create", "/embed edit", "/embed send", "/embed list",
    "/purge", "/audit-log", "/invites", "/bulk-create-roles", "/autorole",
    "/giveaway start", "/giveaway end", "/giveaway reroll",
    "/tag create", "/tag get", "/tag edit", "/tag delete",
    "/log set", "/verify setup", "/remind", "/backup",
    "/birthday set", "/button-role create",
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{guild?.name ?? guildId} — Dashboard</h1>
        <p className="text-white/50 mt-1">Manage your server's bot configuration</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="bg-white/5 border-white/10 p-5">
          <div className="text-3xl mb-2">✅</div>
          <div className="text-lg font-semibold text-white">Bot Online</div>
          <div className="text-white/50 text-sm mt-1">All systems operational</div>
        </Card>
        <Card className="bg-white/5 border-white/10 p-5">
          <div className="text-3xl mb-2">📋</div>
          <div className="text-lg font-semibold text-white">{commands.length} Commands</div>
          <div className="text-white/50 text-sm mt-1">Slash commands ready to use</div>
        </Card>
        <Card className="bg-white/5 border-white/10 p-5">
          <div className="text-3xl mb-2">🔧</div>
          <div className="text-lg font-semibold text-white">Configured</div>
          <div className="text-white/50 text-sm mt-1">
            {settings?.logChannelId ? "Logging active" : "Logging not set"}
          </div>
        </Card>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-3">Available Commands</h2>
        <div className="flex flex-wrap gap-2">
          {commands.map(cmd => (
            <Badge key={cmd} variant="outline" className="border-[#5865f2]/40 text-[#8891f2] font-mono text-xs">
              {cmd}
            </Badge>
          ))}
        </div>
      </div>
    </div>
  );
}

function SettingsTab({ settings, loading, onSave, saving }: any) {
  const [form, setForm] = useState<any>({});
  const merged = { ...settings, ...form };

  function set(key: string, value: any) {
    setForm((f: any) => ({ ...f, [key]: value }));
  }

  if (loading) return <div className="space-y-4">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-16 bg-white/5 rounded-xl" />)}</div>;

  return (
    <div className="space-y-6 max-w-2xl">
      <h2 className="text-xl font-bold">Server Settings</h2>

      <div className="space-y-4">
        <SettingField
          label="Log Channel ID"
          description="Channel where server events are logged"
          value={merged.logChannelId ?? ""}
          onChange={v => set("logChannelId", v || null)}
          placeholder="e.g. 1234567890123456789"
        />
        <SettingField
          label="Welcome Channel ID"
          description="Channel for welcome messages"
          value={merged.welcomeChannelId ?? ""}
          onChange={v => set("welcomeChannelId", v || null)}
          placeholder="e.g. 1234567890123456789"
        />
        <SettingField
          label="Welcome Message"
          description="Message sent when a member joins (use {user} for mention)"
          value={merged.welcomeMessage ?? ""}
          onChange={v => set("welcomeMessage", v || null)}
          placeholder="Welcome {user} to the server!"
          multiline
        />
        <SettingField
          label="Auto Role ID"
          description="Role ID automatically given to new members"
          value={merged.autoRoleId ?? ""}
          onChange={v => set("autoRoleId", v || null)}
          placeholder="Role ID"
        />
        <SettingField
          label="Birthday Channel ID"
          description="Channel for birthday announcements"
          value={merged.birthdayChannelId ?? ""}
          onChange={v => set("birthdayChannelId", v || null)}
          placeholder="Channel ID"
        />
        <SettingField
          label="Verification Role ID"
          description="Role given to verified members"
          value={merged.verificationRoleId ?? ""}
          onChange={v => set("verificationRoleId", v || null)}
          placeholder="Role ID"
        />
      </div>

      <Button
        onClick={() => onSave(form)}
        disabled={saving || Object.keys(form).length === 0}
        className="bg-[#5865f2] hover:bg-[#4752c4]"
      >
        {saving ? "Saving..." : "Save Settings"}
      </Button>
    </div>
  );
}

interface SettingFieldProps {
  label: string;
  description?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
}

function SettingField({ label, description, value, onChange, placeholder, multiline }: SettingFieldProps) {
  return (
    <div className="bg-white/5 border border-white/10 rounded-xl p-4">
      <label className="block font-medium text-sm mb-1">{label}</label>
      <p className="text-white/50 text-xs mb-3">{description}</p>
      {multiline ? (
        <textarea
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
          className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#5865f2] resize-none"
        />
      ) : (
        <input
          type="text"
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#5865f2]"
        />
      )}
    </div>
  );
}

function EmbedsTab({ guildId }: any) {
  const { data: embeds, isLoading } = useQuery({
    queryKey: ["embeds", guildId],
    queryFn: () => apiGet<any[]>(`/guilds/${guildId}/embeds`),
  });
  const { data: channels } = useQuery({
    queryKey: ["channels", guildId],
    queryFn: () => apiGet<any[]>(`/guilds/${guildId}/channels`),
  });
  const qc = useQueryClient();
  const { toast } = useToast();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", title: "", description: "", color: "#5865f2" });
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sendChannelId, setSendChannelId] = useState("");

  const createMutation = useMutation({
    mutationFn: () => apiPost<any>(`/guilds/${guildId}/embeds`, form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["embeds", guildId] });
      setCreating(false);
      setForm({ name: "", title: "", description: "", color: "#5865f2" });
      toast({ title: "Template created!" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiDelete<any>(`/guilds/${guildId}/embeds/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["embeds", guildId] }),
  });

  const sendMutation = useMutation({
    mutationFn: ({ id, channelId }: any) => apiPost<any>(`/guilds/${guildId}/embeds/${id}/send`, { channelId }),
    onSuccess: () => {
      setSendingId(null);
      setSendChannelId("");
      toast({ title: "Embed sent!" });
    },
    onError: (err: any) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Embed Templates</h2>
        <Button onClick={() => setCreating(true)} className="bg-[#5865f2] hover:bg-[#4752c4]" size="sm">
          + New Template
        </Button>
      </div>

      {creating && (
        <div className="bg-white/5 border border-[#5865f2]/40 rounded-2xl p-5 space-y-4">
          <h3 className="font-semibold">New Embed Template</h3>
          <input type="text" placeholder="Template name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-white/30 focus:outline-none" />
          <input type="text" placeholder="Title" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
            className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-white/30 focus:outline-none" />
          <textarea placeholder="Description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={3}
            className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-white/30 focus:outline-none resize-none" />
          <div className="flex items-center gap-2">
            <label className="text-sm text-white/70">Color:</label>
            <input type="color" value={form.color} onChange={e => setForm(f => ({ ...f, color: e.target.value }))} className="h-8 w-16 rounded border-0 bg-transparent" />
            <span className="text-sm font-mono text-white/50">{form.color}</span>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => createMutation.mutate()} disabled={!form.name || createMutation.isPending} className="bg-[#5865f2] hover:bg-[#4752c4]" size="sm">
              Save Template
            </Button>
            <Button onClick={() => setCreating(false)} variant="outline" size="sm" className="border-white/20 text-white/70">Cancel</Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-20 bg-white/5 rounded-xl" />)}</div>
      ) : !embeds?.length ? (
        <div className="bg-white/5 border border-white/10 rounded-2xl p-8 text-center text-white/50">
          No embed templates yet. Create one above or use <code className="text-[#8891f2]">/embed create</code> in Discord.
        </div>
      ) : (
        <div className="space-y-3">
          {embeds.map(e => (
            <div key={e.id} className="bg-white/5 border border-white/10 rounded-xl p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-3 h-12 rounded" style={{ backgroundColor: e.color ? `#${parseInt(e.color).toString(16)}` : "#5865f2" }} />
                <div>
                  <div className="font-medium">{e.name}</div>
                  <div className="text-white/50 text-sm">{e.title ?? "No title"}</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {sendingId === e.id ? (
                  <div className="flex items-center gap-2">
                    <select
                      value={sendChannelId}
                      onChange={ev => setSendChannelId(ev.target.value)}
                      className="bg-black/30 border border-white/10 rounded-lg px-2 py-1 text-sm text-white focus:outline-none"
                    >
                      <option value="">Select channel...</option>
                      {(channels ?? []).map((ch: any) => <option key={ch.id} value={ch.id}>#{ch.name}</option>)}
                    </select>
                    <Button size="sm" disabled={!sendChannelId || sendMutation.isPending}
                      onClick={() => sendMutation.mutate({ id: e.id, channelId: sendChannelId })}
                      className="bg-[#57f287] hover:bg-[#3ba55c] text-black">Send</Button>
                    <Button size="sm" variant="outline" className="border-white/20 text-white/70" onClick={() => setSendingId(null)}>Cancel</Button>
                  </div>
                ) : (
                  <Button size="sm" variant="outline" className="border-white/20 text-white/70 hover:text-white" onClick={() => setSendingId(e.id)}>Send</Button>
                )}
                <Button size="sm" variant="outline" className="border-red-500/30 text-red-400 hover:text-red-300 hover:bg-red-500/10"
                  onClick={() => deleteMutation.mutate(e.id)}>Delete</Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function GiveawaysTab({ guildId }: any) {
  const { data: giveaways, isLoading } = useQuery({
    queryKey: ["giveaways", guildId],
    queryFn: () => apiGet<any[]>(`/guilds/${guildId}/giveaways`),
  });

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold">Giveaways</h2>
      <p className="text-white/50 text-sm">Create and manage giveaways using the <code className="text-[#8891f2]">/giveaway</code> command in Discord.</p>
      {isLoading ? (
        <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-16 bg-white/5 rounded-xl" />)}</div>
      ) : !giveaways?.length ? (
        <div className="bg-white/5 border border-white/10 rounded-2xl p-8 text-center text-white/50">
          No giveaways yet. Use <code className="text-[#8891f2]">/giveaway start</code> in Discord to create one.
        </div>
      ) : (
        <div className="space-y-3">
          {giveaways.map(g => (
            <div key={g.id} className="bg-white/5 border border-white/10 rounded-xl p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold">🎉 {g.prize}</div>
                  <div className="text-white/50 text-sm mt-1">
                    {g.winnersCount} winner{g.winnersCount !== 1 ? "s" : ""} •
                    {g.ended ? " Ended" : ` Ends ${new Date(g.endsAt).toLocaleDateString()}`}
                  </div>
                </div>
                <Badge variant={g.ended ? "outline" : "default"} className={g.ended ? "border-white/20 text-white/50" : "bg-[#57f287] text-black border-0"}>
                  {g.ended ? "Ended" : "Active"}
                </Badge>
              </div>
              {g.ended && g.winners?.length > 0 && (
                <div className="mt-2 text-sm text-white/60">
                  Winners: {g.winners.map((w: string) => `<@${w}>`).join(", ")}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TagsTab({ guildId }: any) {
  const { data: tags, isLoading } = useQuery({
    queryKey: ["tags", guildId],
    queryFn: () => apiGet<any[]>(`/guilds/${guildId}/tags`),
  });

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold">FAQ Tags</h2>
      <p className="text-white/50 text-sm">Manage tags using <code className="text-[#8891f2]">/tag create</code> and <code className="text-[#8891f2]">/tag get</code> in Discord.</p>
      {isLoading ? (
        <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-14 bg-white/5 rounded-xl" />)}</div>
      ) : !tags?.length ? (
        <div className="bg-white/5 border border-white/10 rounded-2xl p-8 text-center text-white/50">
          No tags yet. Use <code className="text-[#8891f2]">/tag create</code> in Discord.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {tags.map(t => (
            <div key={t.id} className="bg-white/5 border border-white/10 rounded-xl p-4">
              <div className="font-mono font-semibold text-[#8891f2]">{t.name}</div>
              <div className="text-white/70 text-sm mt-1 line-clamp-2">{t.content}</div>
              <div className="text-white/30 text-xs mt-2">{t.uses} uses</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function HealthTab({ guildId }: any) {
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["health", guildId],
    queryFn: () => apiGet<any>(`/guilds/${guildId}/health`),
    enabled: false,
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Server Health Scanner</h2>
        <Button onClick={() => refetch()} disabled={isLoading || isFetching} className="bg-[#5865f2] hover:bg-[#4752c4]">
          {isFetching ? "Scanning..." : "Run Scan"}
        </Button>
      </div>

      {!data && !isFetching && (
        <div className="bg-white/5 border border-white/10 rounded-2xl p-8 text-center text-white/50">
          Click "Run Scan" to analyze your server for common issues.
        </div>
      )}

      {data && (
        <div className="space-y-4">
          <HealthSection
            icon="♾️"
            title={`Infinite Invites (${data.infiniteInvites?.length ?? 0})`}
            items={data.infiniteInvites?.map((i: any) => `${i.code} — by ${i.inviter} (${i.uses} uses)`)}
            good={!data.infiniteInvites?.length}
          />
          <HealthSection
            icon="⚠️"
            title={`Permission Issues (${data.permHoles?.length ?? 0})`}
            items={data.permHoles?.map((p: any) => `#${p.name}: ${p.issue}`)}
            good={!data.permHoles?.length}
          />
          <HealthSection
            icon="📝"
            title={`Channels Missing Topics (${data.noTopicChannels?.length ?? 0})`}
            items={data.noTopicChannels?.map((c: any) => `#${c.name}`)}
            good={!data.noTopicChannels?.length}
          />
        </div>
      )}
    </div>
  );
}

function HealthSection({ icon, title, items, good }: any) {
  return (
    <div className={`border rounded-xl p-4 ${good ? "bg-[#57f287]/5 border-[#57f287]/20" : "bg-white/5 border-white/10"}`}>
      <div className="flex items-center gap-2 mb-2">
        <span>{icon}</span>
        <span className="font-semibold">{title}</span>
        {good && <Badge className="bg-[#57f287] text-black border-0 text-xs">All good</Badge>}
      </div>
      {items?.length > 0 && (
        <ul className="space-y-1">
          {items.map((item: string, i: number) => (
            <li key={i} className="text-white/60 text-sm">• {item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LogsTab({ guildId }: any) {
  const { data: logs, isLoading } = useQuery({
    queryKey: ["logs", guildId],
    queryFn: () => apiGet<any[]>(`/guilds/${guildId}/logs`),
  });

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">Command Logs</h2>
      {isLoading ? (
        <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 bg-white/5 rounded-lg" />)}</div>
      ) : !logs?.length ? (
        <div className="bg-white/5 border border-white/10 rounded-2xl p-8 text-center text-white/50">
          No command logs recorded yet.
        </div>
      ) : (
        <div className="space-y-2">
          {logs.map((log: any) => (
            <div key={log.id} className="bg-white/5 border border-white/10 rounded-lg px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className={`w-2 h-2 rounded-full ${log.success ? "bg-[#57f287]" : "bg-[#ed4245]"}`} />
                <code className="text-[#8891f2] text-sm">/{log.command}</code>
                <span className="text-white/50 text-sm">by {log.username}</span>
              </div>
              <span className="text-white/30 text-xs">{new Date(log.executedAt).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
