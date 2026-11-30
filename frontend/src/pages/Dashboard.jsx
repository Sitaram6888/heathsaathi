import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { useUser } from "@clerk/react";
import { Mic, Stethoscope, ScanLine, Bell, Hospital, Landmark, Siren, MessageCircle, ChevronRight, Clock } from "lucide-react";
import { useApi } from "@/lib/api";
import { useProfile } from "@/hooks/useProfile";
import { TRIAGE } from "@/lib/health";
import { Tile, ListSkeleton } from "@/components/hs/ui";

const greet = () => { const h = new Date().getHours(); return h < 12 ? "Suprabhat" : h < 17 ? "Namaste" : "Shubh sandhya"; };

export default function Dashboard() {
  const api = useApi();
  const nav = useNavigate();
  const { user } = useUser();
  const { data: profile } = useProfile();
  const sessions = useQuery({ queryKey: ["sessions"], queryFn: async () => (await api.get("/chat/sessions", { params: { limit: 5 } })).data });
  const reminders = useQuery({ queryKey: ["reminders"], queryFn: async () => (await api.get("/reminders")).data });
  const name = profile?.name || user?.firstName || "";

  return (
    <div data-testid="dashboard-page">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <p className="hs-label">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight" data-testid="dashboard-welcome">{greet()}{name ? `, ${name}` : ""} 🙏</h1>
        <p className="mt-2 text-[#98A6BA] text-lg">Aaj aapki sehat kaisi hai?</p>
      </motion.div>
      {profile && !profile.exists && (
        <Link to="/profile" className="mt-5 block rounded-2xl border border-[#35D6E8]/30 bg-[#35D6E8]/[0.06] px-5 py-4 text-[#F4F7FC] hover:bg-[#35D6E8]/10 transition-colors" data-testid="dashboard-complete-profile">
          Complete your health profile so Saathi can give safer guidance → 
        </Link>
      )}

      <div className="mt-8 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-5">
        <motion.button whileTap={{ scale: 0.98 }} onClick={() => nav("/assistant")} data-testid="dashboard-voice-card"
          className="hs-card hs-card-hover relative overflow-hidden text-left p-6 sm:p-8 md:col-span-2 lg:col-span-2 md:row-span-2 min-h-[260px]">
          <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full hs-breathe" style={{ background: "radial-gradient(circle, rgba(53,214,232,0.25), transparent 65%)" }} />
          <p className="hs-label">AI voice assistant</p>
          <h2 className="mt-3 text-2xl sm:text-3xl font-bold max-w-sm leading-tight">Bolne ke liye dabayein</h2>
          <p className="mt-2 text-[#98A6BA] max-w-sm">Describe your problem in Hinglish, Hindi or your dialect. Saathi will listen.</p>
          <span className="mt-8 inline-grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-[#35D6E8] to-[#36CFA7] text-[#080B12] shadow-[0_0_50px_-8px_rgba(53,214,232,0.8)]"><Mic className="h-9 w-9" /></span>
        </motion.button>
        <Tile to="/assistant?mode=symptom" icon={Stethoscope} title="Check symptoms" sub="One-tap guided triage with red-flag detection" accent="#36CFA7" testId="dashboard-symptom-tile" />
        <Tile to="/prescription" icon={ScanLine} title="Scan prescription" sub="Read medicines, timings and dosage clearly" testId="dashboard-prescription-tile" />
        <Tile to="/nearby" icon={Hospital} title="Nearby hospitals" sub="Hospitals, clinics & Jan Aushadhi Kendras" accent="#36C98F" testId="dashboard-nearby-tile" />
        <Tile to="/schemes" icon={Landmark} title="Govt. schemes" sub="PM-JAY, Jan Aushadhi, ABHA & more" accent="#FBBF24" testId="dashboard-schemes-tile" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <div className="hs-card p-5 sm:p-6 lg:col-span-2" data-testid="dashboard-recent-conversations">
          <div className="flex items-center justify-between"><h3 className="text-lg font-bold">Recent conversations</h3><Link to="/assistant" className="text-sm text-[#35D6E8]">New</Link></div>
          <div className="mt-4">
            {sessions.isLoading ? <ListSkeleton n={3} /> : sessions.data?.length ? (
              <ul className="divide-y divide-white/5">
                {sessions.data.map((s) => {
                  const t = TRIAGE[s.last_triage] || TRIAGE.pending;
                  return (
                    <li key={s.id}>
                      <Link to={`/assistant?session=${s.id}`} className="flex items-center gap-4 py-3.5 group" data-testid={`session-item-${s.id}`}>
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: t.color }} />
                        <div className="min-w-0 flex-1"><p className="truncate font-medium">{s.summary || s.title}</p><p className="text-xs text-[#98A6BA]">{t.label} · {new Date(s.updated_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p></div>
                        <ChevronRight className="h-4 w-4 text-[#98A6BA] transition-transform group-hover:translate-x-1" />
                      </Link>
                    </li>
                    );
                  })}
              </ul>
            ) : <p className="text-[#98A6BA] py-6">No conversations yet. Tap the mic to start.</p>}
          </div>
        </div>
        <div className="hs-card p-5 sm:p-6" data-testid="dashboard-reminders">
          <div className="flex items-center justify-between"><h3 className="text-lg font-bold flex items-center gap-2"><Bell className="h-5 w-5 text-[#35D6E8]" /> Medicines</h3><Link to="/reminders" className="text-sm text-[#35D6E8]">Manage</Link></div>
          <div className="mt-4 space-y-2">
            {reminders.isLoading ? <ListSkeleton n={2} /> : reminders.data?.filter((r) => r.active).length ? reminders.data.filter((r) => r.active).slice(0, 4).map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-2xl bg-[#0D1422] px-4 py-3">
                <span className="font-medium">{r.medicine}</span>
                <span className="flex items-center gap-1 text-sm text-[#98A6BA]"><Clock className="h-3.5 w-3.5" />{r.times.join(", ")}</span>
              </div>
            )) : <p className="text-[#98A6BA] py-4">No reminders yet.</p>}
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <Link to="/emergency" data-testid="dashboard-emergency-card" className="hs-card hs-card-hover flex items-center gap-5 p-6 !border-[#FF4D5D]/30">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#FF4D5D] text-white"><Siren className="h-7 w-7" /></span>
          <div><h3 className="text-lg font-bold">Emergency help</h3><p className="text-[#98A6BA]">Call 112, first aid & nearest hospital — works offline</p></div>
        </Link>
        <Link to="/whatsapp" data-testid="dashboard-whatsapp-card" className="hs-card hs-card-hover flex items-center gap-5 p-6">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#36C98F]/15 text-[#36C98F]"><MessageCircle className="h-7 w-7" /></span>
          <div><h3 className="text-lg font-bold">WhatsApp companion <span className="ml-1 rounded-full bg-[#FBBF24]/15 px-2 py-0.5 text-xs text-[#FBBF24]">DEMO</span></h3><p className="text-[#98A6BA]">Try the same triage in a WhatsApp-style chat</p></div>
        </Link>
      </div>
    </div>
  );
}
