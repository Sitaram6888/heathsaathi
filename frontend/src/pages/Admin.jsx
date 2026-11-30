import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip } from "recharts";
import { Users, MessagesSquare, Mic, Activity, ShieldAlert, Plus } from "lucide-react";
import { toast } from "sonner";
import { useApi, errMsg } from "@/lib/api";
import { useMe } from "@/hooks/useProfile";
import { PageHeader, ListSkeleton, Notice } from "@/components/hs/ui";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const COLORS = ["#35D6E8", "#36CFA7", "#FBBF24", "#38B6FF", "#FF9F43", "#A3B1C6"];
const LEVEL_COLOR = { emergency: "#FF4D5D", urgent: "#FF9F43", routine: "#36C98F", guidance: "#38B6FF", pending: "#35D6E8" };
const tip = { contentStyle: { background: "#141C2B", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, color: "#F4F7FC" } };

const Stat = ({ icon: I, label, value, testId }) => (
  <div className="hs-card p-5" data-testid={testId}><I className="h-5 w-5 text-[#35D6E8]" /><p className="mt-3 text-3xl font-extrabold">{value}</p><p className="text-sm text-[#98A6BA]">{label}</p></div>
);
const Section = ({ title, children, className = "" }) => <section className={`hs-card p-5 sm:p-6 ${className}`}><h3 className="text-lg font-bold mb-4">{title}</h3>{children}</section>;

function UsersPanel() {
  const api = useApi();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin-users"], queryFn: async () => (await api.get("/users")).data });
  const setRole = async (uid, role) => {
    try { await api.patch(`/users/${uid}/role`, { role }); qc.invalidateQueries({ queryKey: ["admin-users"] }); toast.success("Role updated"); } catch (e) { toast.error(errMsg(e)); }
  };
  if (!data) return <ListSkeleton n={2} />;
  return (
    <div className="space-y-2" data-testid="admin-users-list">
      {data.users.map((u) => (
        <div key={u.user_id} className="flex items-center justify-between gap-3 rounded-2xl bg-[#0D1422] px-4 py-2.5">
          <span className="font-mono text-sm text-[#98A6BA]">user · {u.anon_id}</span>
          <Select value={u.role} onValueChange={(v) => setRole(u.user_id, v)}>
            <SelectTrigger className="h-10 w-[130px] rounded-full bg-[#141C2B] border-white/10" data-testid={`admin-user-role-${u.anon_id}`}><SelectValue /></SelectTrigger>
            <SelectContent className="bg-[#141C2B] border-white/10">{data.roles.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      ))}
    </div>
  );
}

function ContentForm({ onSaved }) {
  const api = useApi();
  const [f, setF] = useState({ title: "", version: "", source: "", notes: "", status: "draft" });
  const submit = async (e) => {
    e.preventDefault();
    try { await api.post("/admin/content-versions", f); setF({ title: "", version: "", source: "", notes: "", status: "draft" }); onSaved(); toast.success("Version added"); } catch (err) { toast.error(errMsg(err)); }
  };
  return (
    <form onSubmit={submit} className="mt-4 grid gap-2 sm:grid-cols-4" data-testid="admin-content-form">
      <input className="hs-input" placeholder="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required data-testid="admin-content-title" />
      <input className="hs-input" placeholder="Version" value={f.version} onChange={(e) => setF({ ...f, version: e.target.value })} required data-testid="admin-content-version" />
      <input className="hs-input" placeholder="Source" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} data-testid="admin-content-source" />
      <button className="hs-btn-primary" data-testid="admin-content-submit"><Plus className="h-4 w-4" /> Add</button>
    </form>
  );
}

export default function Admin() {
  const api = useApi();
  const qc = useQueryClient();
  const { data: me, isLoading: meLoading } = useMe();
  const isAdmin = me?.role === "admin";
  const { data, isLoading } = useQuery({ queryKey: ["analytics"], enabled: isAdmin, refetchInterval: 30000, queryFn: async () => (await api.get("/admin/analytics")).data });
  const health = useQuery({ queryKey: ["health"], enabled: isAdmin, refetchInterval: 30000, queryFn: async () => (await api.get("/health")).data });
  const refresh = () => qc.invalidateQueries({ queryKey: ["analytics"] });
  const review = async (kind, id, status) => { await api.patch(`/admin/${kind}/${id}`, { status }); refresh(); };

  if (meLoading) return <ListSkeleton n={4} />;
  if (!isAdmin) return <Notice tone="warn" testId="admin-access-denied">Admin access required. Ask an existing administrator to grant you the admin role.</Notice>;
  if (isLoading || !data) return <ListSkeleton n={6} />;
  const langs = Object.entries(data.languages).map(([name, value]) => ({ name, value }));
  const levels = Object.entries(data.triage_levels).map(([name, value]) => ({ name, value }));

  return (
    <div data-testid="admin-page">
      <PageHeader kicker="Admin & analytics" title="Operations dashboard" sub="Aggregated and de-identified. No names, phone numbers or health records are shown here." />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat icon={Users} label="Users" value={data.users} testId="admin-stat-users" />
        <Stat icon={MessagesSquare} label="Conversations" value={data.sessions} testId="admin-stat-sessions" />
        <Stat icon={Mic} label="Voice transcriptions" value={data.voice.transcriptions} testId="admin-stat-voice" />
        <Stat icon={ShieldAlert} label="Safety events" value={data.safety_events.length} testId="admin-stat-safety" />
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Section title="Language distribution">
          {langs.length ? <div className="h-60"><ResponsiveContainer><PieChart><Pie data={langs} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>{langs.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip {...tip} /></PieChart></ResponsiveContainer></div> : <p className="text-[#98A6BA]">No data yet.</p>}
          <div className="flex flex-wrap gap-3 text-sm">{langs.map((l, i) => <span key={l.name} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{l.name} ({l.value})</span>)}</div>
        </Section>
        <Section title="Triage categories">
          {levels.length ? <div className="h-64"><ResponsiveContainer><BarChart data={levels}><XAxis dataKey="name" stroke="#98A6BA" fontSize={12} /><YAxis stroke="#98A6BA" fontSize={12} allowDecimals={false} /><Tooltip {...tip} cursor={{ fill: "rgba(255,255,255,0.04)" }} /><Bar dataKey="value" radius={[8, 8, 0, 0]}>{levels.map((l) => <Cell key={l.name} fill={LEVEL_COLOR[l.name] || "#35D6E8"} />)}</Bar></BarChart></ResponsiveContainer></div> : <p className="text-[#98A6BA]">No data yet.</p>}
        </Section>
        <Section title="System latency & API health">
          <p className="mb-3 flex items-center gap-2 text-sm"><Activity className="h-4 w-4 text-[#36C98F]" /> API {health.data?.status || "…"} · DB ping {health.data?.db_ms ?? "–"} ms · {health.data?.ruleset}</p>
          <table className="w-full text-sm" data-testid="admin-latency-table">
            <thead className="text-left text-[#98A6BA]"><tr><th className="py-2">Service</th><th>Calls</th><th>Avg ms</th><th>Errors</th></tr></thead>
            <tbody>{Object.entries(data.latency).map(([k, v]) => <tr key={k} className="border-t border-white/5"><td className="py-2 font-medium">{k}</td><td>{v.n}</td><td>{v.avg}</td><td className={v.errors ? "text-[#FF6B78]" : ""}>{v.errors}</td></tr>)}</tbody>
          </table>
        </Section>
        <Section title="Recent errors">
          {data.errors.length ? <ul className="space-y-2 text-sm">{data.errors.map((e, i) => <li key={i} className="rounded-xl bg-[#0D1422] px-3 py-2"><span className="text-[#FF6B78]">{e.kind}</span> · {new Date(e.ts).toLocaleString("en-IN")} <span className="block text-[#98A6BA] truncate">{e.error}</span></li>)}</ul> : <p className="text-[#98A6BA]">No errors recorded.</p>}
        </Section>
        <Section title="Safety events — clinical review queue" className="lg:col-span-2">
          {data.safety_events.length ? <div className="space-y-2" data-testid="admin-safety-list">{data.safety_events.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#0D1422] px-4 py-3 text-sm">
              <span className="font-mono text-[#98A6BA]">user · {s.user}</span><span className="text-[#FF6B78]">{s.flags.join(", ")}</span><span className="text-[#98A6BA]">{s.source} · {s.channel} · {s.ruleset}</span>
              <span className="ml-auto flex items-center gap-2"><span className="text-xs text-[#98A6BA]">{s.review_status}</span>
                <button onClick={() => review("safety", s.id, "reviewed")} className="rounded-full border border-white/10 px-3 py-1.5 hover:border-[#36C98F]/50" data-testid={`admin-safety-review-${s.id}`}>Mark reviewed</button>
                <button onClick={() => review("safety", s.id, "escalated")} className="rounded-full border border-white/10 px-3 py-1.5 hover:border-[#FF4D5D]/50">Escalate</button></span>
            </div>))}</div> : <p className="text-[#98A6BA]">No safety events.</p>}
        </Section>
        <Section title="Feedback">
          {data.feedback.length ? <ul className="space-y-2 text-sm" data-testid="admin-feedback-list">{data.feedback.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#0D1422] px-3 py-2"><span>{f.rating >= 4 ? "👍" : "👎"} {f.context} {f.comment && `— ${f.comment}`}</span>
              {f.status === "new" ? <button onClick={() => review("feedback", f.id, "resolved")} className="text-[#35D6E8]">Resolve</button> : <span className="text-[#98A6BA]">{f.status}</span>}</li>))}</ul> : <p className="text-[#98A6BA]">No feedback yet.</p>}
        </Section>
        <Section title="Users & roles"><UsersPanel /></Section>
        <Section title="Medical content versions" className="lg:col-span-2">
          <div className="space-y-2" data-testid="admin-content-list">{data.content_versions.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#0D1422] px-4 py-3 text-sm"><span className="font-semibold">{c.title}</span><span className="font-mono text-[#35D6E8]">{c.version}</span><span className="rounded-full bg-[#FBBF24]/15 px-2 py-0.5 text-xs text-[#FBBF24]">{c.status}</span><span className="text-[#98A6BA]">{c.source}</span></div>))}</div>
          <ContentForm onSaved={refresh} />
        </Section>
      </div>
    </div>
  );
}
