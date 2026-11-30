import { useState } from "react";
import { motion } from "framer-motion";
import { Phone, Ambulance, Volume2, ChevronDown, WifiOff, Brain } from "lucide-react";
import { FIRST_AID } from "@/lib/health";
import { useApp } from "@/lib/AppContext";

const speak = (text) => {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "hi-IN";
  u.rate = 0.9;
  window.speechSynthesis.speak(u);
};

export default function Emergency() {
  const { openEmergency, online } = useApp();
  const [open, setOpen] = useState(null);
  return (
    <div data-testid="emergency-page">
      <div className="rounded-3xl border border-[#FF4D5D]/30 p-6 sm:p-10" style={{ background: "radial-gradient(600px 300px at 20% 0%, rgba(255,77,93,0.18), transparent 70%), #141C2B" }}>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#FF8A95]">Emergency help</p>
        <h1 className="mt-3 text-3xl sm:text-5xl font-extrabold tracking-tight">Emergency mein turant call karein</h1>
        <p className="mt-3 text-lg text-[#98A6BA]">Do not wait for an AI response. These numbers and steps work even without internet.</p>
        {!online && <p className="mt-3 flex items-center gap-2 text-[#FF9F43]"><WifiOff className="h-4 w-4" /> You are offline — showing saved first-aid guidance. Not connected to any doctor or service.</p>}
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          <a href="tel:112" className="flex items-center justify-center gap-3 rounded-3xl bg-[#FF4D5D] min-h-[76px] text-xl font-extrabold text-white shadow-[0_20px_50px_-15px_rgba(255,77,93,0.8)] active:scale-[0.98] transition-transform" data-testid="emergency-page-call-112"><Phone className="h-6 w-6" /> Call 112</a>
          <a href="tel:108" className="hs-btn-ghost !rounded-3xl !min-h-[76px] text-lg" data-testid="emergency-page-call-108"><Ambulance className="h-6 w-6 text-[#FF4D5D]" /> 108 Ambulance</a>
          <a href="tel:14416" className="hs-btn-ghost !rounded-3xl !min-h-[76px] text-lg" data-testid="emergency-page-call-telemanas"><Brain className="h-6 w-6 text-[#35D6E8]" /> 14416 Tele-MANAS</a>
        </div>
        <button onClick={() => openEmergency({})} className="mt-4 text-sm text-[#FF8A95] underline underline-offset-4" data-testid="emergency-page-open-sos">Open full-screen SOS with location sharing</button>
      </div>

      <h2 className="mt-10 text-2xl font-bold">First aid · Pratham upchaar</h2>
      <p className="mt-1 text-[#98A6BA]">Based on standard first-aid guidance. Saved on this device for offline use.</p>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {FIRST_AID.map((f) => (
          <div key={f.id} className="hs-card overflow-hidden" data-testid={`first-aid-${f.id}`}>
            <button onClick={() => setOpen(open === f.id ? null : f.id)} className="flex w-full items-center justify-between p-5 text-left min-h-[64px]" data-testid={`first-aid-toggle-${f.id}`}>
              <span><span className="block text-lg font-bold">{f.title}</span><span className="text-sm text-[#98A6BA]">{f.hi}</span></span>
              <ChevronDown className={`h-5 w-5 text-[#98A6BA] transition-transform ${open === f.id ? "rotate-180" : ""}`} />
            </button>
            {open === f.id && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} className="px-5 pb-5">
                <ol className="space-y-2 text-[17px] leading-relaxed">{f.steps.map((s, i) => <li key={i} className="flex gap-3"><span className="font-bold text-[#FF6B78]">{i + 1}.</span>{s}</li>)}</ol>
                <button onClick={() => speak(f.steps.join(". "))} className="hs-btn-ghost mt-4 !min-h-[44px] text-sm" data-testid={`first-aid-speak-${f.id}`}><Volume2 className="h-4 w-4" /> Suniye (device voice)</button>
              </motion.div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
