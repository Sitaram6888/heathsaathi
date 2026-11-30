import { useEffect, useRef } from "react";
import { NavLink, Outlet, Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Show, SignInButton, UserButton } from "@clerk/react";
import { Home, Mic, ScanLine, Landmark, User, MapPin, Bell, MessageCircle, Siren, BarChart3, WifiOff, Type } from "lucide-react";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { useApp } from "@/lib/AppContext";
import { useApi } from "@/lib/api";
import { useMe, useProfile } from "@/hooks/useProfile";
import { LANGUAGES } from "@/lib/health";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import EmergencyOverlay from "@/components/hs/EmergencyOverlay";
import { useAuth } from "@clerk/react";

const NAV = [
  { to: "/dashboard", label: "Home", icon: Home },
  { to: "/assistant", label: "Saathi", icon: Mic },
  { to: "/prescription", label: "Scan Rx", icon: ScanLine },
  { to: "/schemes", label: "Schemes", icon: Landmark },
  { to: "/nearby", label: "Nearby care", icon: MapPin },
  { to: "/reminders", label: "Reminders", icon: Bell },
  { to: "/whatsapp", label: "WhatsApp", icon: MessageCircle },
  { to: "/profile", label: "Profile", icon: User },
];
const MOBILE = ["/dashboard", "/prescription", "/assistant", "/schemes", "/profile"];

export const Logo = () => (
  <Link to="/" className="flex items-center gap-2.5" data-testid="brand-logo">
    <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#35D6E8] to-[#36CFA7]">
      <span className="h-3 w-3 rounded-full bg-[#080B12]" />
    </span>
    <span className="hidden min-[400px]:inline font-display text-lg font-extrabold tracking-tight">Health<span className="text-[#35D6E8]">Saathi</span></span>
  </Link>
);

export const LanguageSelect = ({ compact }) => {
  const { language, setLanguage } = useApp();
  return (
    <Select value={language} onValueChange={setLanguage}>
      <SelectTrigger data-testid="language-select-dropdown" className={`rounded-full border-white/10 bg-[#141C2B] ${compact ? "h-10 w-[120px]" : "h-11 w-[150px]"}`}><SelectValue /></SelectTrigger>
      <SelectContent className="bg-[#141C2B] border-white/10">
        {LANGUAGES.map((l) => <SelectItem key={l.id} value={l.id} data-testid={`language-option-${l.id}`}>{l.native}{l.native !== l.label ? ` · ${l.label}` : ""}</SelectItem>)}
      </SelectContent>
    </Select>
  );
};

function ReminderWatcher() {
  const api = useApi();
  const { isSignedIn } = useAuth();
  const fired = useRef({});
  const { data } = useQuery({ queryKey: ["reminders"], enabled: !!isSignedIn, queryFn: async () => (await api.get("/reminders")).data });
  useEffect(() => {
    if (!data?.length) return;
    const check = () => {
      const now = new Date();
      const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      data.filter((r) => r.active && r.times.includes(hm)).forEach((r) => {
        const key = `${r.id}-${now.toDateString()}-${hm}`;
        if (fired.current[key]) return;
        fired.current[key] = true;
        toast(`Dawai ka samay: ${r.medicine}`, { description: r.note || "Time for your medicine" });
        if ("Notification" in window && Notification.permission === "granted") new Notification("HealthSaathi reminder", { body: `${r.medicine} — ${r.note || "time for your medicine"}` });
      });
    };
    check();
    const id = setInterval(check, 20000);
    return () => clearInterval(id);
  }, [data]);
  return null;
}

export default function AppShell() {
  const { online, cycleScale } = useApp();
  const { data: me } = useMe();
  const { data: profile } = useProfile();
  const loc = useLocation();
  const nav = me?.role === "admin" ? [...NAV, { to: "/admin", label: "Admin", icon: BarChart3 }] : NAV;

  return (
    <div className="hs-ambient hs-noise min-h-screen text-[#F4F7FC]">
      <EmergencyOverlay contact={profile ? { name: profile.emergency_contact_name, phone: profile.emergency_contact_phone } : null} />
      <ReminderWatcher />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r border-white/5 bg-[#0D1422]/80 backdrop-blur-xl lg:flex">
        <div className="px-6 py-6"><Logo /></div>
        <nav className="flex-1 space-y-1 px-3">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} data-testid={`sidebar-nav-${label.toLowerCase().replace(/\s+/g, "-")}`}
              className={({ isActive }) => `relative flex items-center gap-3 rounded-2xl px-4 py-3 text-[15px] font-medium transition-colors ${isActive ? "bg-[#35D6E8]/10 text-[#F4F7FC]" : "text-[#98A6BA] hover:bg-white/[0.04] hover:text-[#F4F7FC]"}`}>
              {({ isActive }) => (<>
                {isActive && <motion.span layoutId="side-active" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-[#35D6E8]" />}
                <Icon className={`h-5 w-5 ${isActive ? "text-[#35D6E8]" : ""}`} /> {label}
              </>)}
            </NavLink>
          ))}
        </nav>
        <div className="p-4">
          <Link to="/emergency" data-testid="sidebar-emergency-button" className="flex items-center justify-center gap-2 rounded-2xl border border-[#FF4D5D]/40 bg-[#FF4D5D]/10 px-4 py-3.5 font-semibold text-[#FF6B78] transition-colors hover:bg-[#FF4D5D]/20">
            <Siren className="h-5 w-5" /> Emergency · 112
          </Link>
        </div>
      </aside>

      <header className="sticky top-0 z-20 hs-glass border-b border-white/5 lg:ml-[260px]">
        <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
          <div className="lg:hidden"><Logo /></div>
          <div className="hidden lg:flex items-center gap-2 text-sm text-[#98A6BA]">
            {!online && <span className="flex items-center gap-1.5 rounded-full bg-[#FF9F43]/15 px-3 py-1 text-[#FF9F43]" data-testid="offline-badge"><WifiOff className="h-4 w-4" /> Offline mode</span>}
          </div>
          <div className="flex items-center gap-2">
            {!online && <WifiOff className="h-5 w-5 text-[#FF9F43] lg:hidden" />}
            <button onClick={cycleScale} data-testid="text-size-toggle" aria-label="Change text size" className="hidden sm:grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-[#141C2B] text-[#98A6BA] hover:text-white transition-colors"><Type className="h-4 w-4" /></button>
            <LanguageSelect compact />
            <Link to="/emergency" data-testid="header-emergency-pill" className="lg:hidden grid h-10 w-10 place-items-center rounded-full bg-[#FF4D5D] text-white"><Siren className="h-5 w-5" /></Link>
            <Show when="signed-in"><UserButton /></Show>
            <Show when="signed-out"><SignInButton><button className="hs-btn-primary !min-h-[40px] !px-4 text-sm" data-testid="header-sign-in-button">Sign in</button></SignInButton></Show>
          </div>
        </div>
      </header>

      <main className="relative z-10 lg:ml-[260px] px-4 sm:px-6 lg:px-10 pt-6 pb-32 lg:pb-12">
        <AnimatePresence mode="wait">
          <motion.div key={loc.pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} className="mx-auto max-w-6xl">
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-40 lg:hidden border-t border-white/5 bg-[#0D1422]/92 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 items-end px-2">
          {MOBILE.map((to) => {
            const item = NAV.find((n) => n.to === to);
            const Icon = item.icon;
            const active = loc.pathname.startsWith(to);
            if (to === "/assistant") return (
              <NavLink key={to} to={to} data-testid="bottom-nav-saathi" className="flex flex-col items-center -mt-6 pb-2">
                <span className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-[#35D6E8] to-[#36CFA7] text-[#080B12] shadow-[0_10px_30px_-8px_rgba(53,214,232,0.7)]"><Mic className="h-7 w-7" /></span>
                <span className="mt-1 text-[11px] font-semibold text-[#F4F7FC]">Saathi</span>
              </NavLink>
            );
            return (
              <NavLink key={to} to={to} data-testid={`bottom-nav-${item.label.toLowerCase().replace(/\s+/g, "-")}`} className="relative flex flex-col items-center gap-1 py-3 min-h-[60px]">
                {active && <motion.span layoutId="bottom-active" className="absolute top-0 h-[3px] w-8 rounded-full bg-[#35D6E8]" />}
                <Icon className={`h-6 w-6 ${active ? "text-[#35D6E8]" : "text-[#98A6BA]"}`} />
                <span className={`text-[11px] font-medium ${active ? "text-[#F4F7FC]" : "text-[#98A6BA]"}`}>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
