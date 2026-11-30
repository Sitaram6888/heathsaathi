import { useState } from "react";
import { motion } from "framer-motion";
import { Stethoscope, ShieldAlert, Landmark, ThumbsUp, ThumbsDown, Info } from "lucide-react";
import { TRIAGE } from "@/lib/health";

export default function TriageCard({ response, onFeedback }) {
  const [rated, setRated] = useState(null);
  const sd = response.state_data;
  const t = TRIAGE[sd.triage_level] || TRIAGE.pending;
  const rate = (v) => { setRated(v); onFeedback?.(v); };
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="hs-card p-5 sm:p-6 mt-3" data-testid="triage-result-card"
      style={{ borderColor: `${t.color}55`, boxShadow: `0 0 0 1px ${t.color}22, 0 20px 50px -25px ${t.color}66` }}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-full px-3 py-1.5 text-sm font-bold" style={{ background: `${t.color}22`, color: t.color }} data-testid="triage-level-badge">{t.label}</span>
        <span className="text-sm text-[#98A6BA]">{t.hint}</span>
      </div>
      {sd.symptom_summary && <p className="mt-4 text-lg text-[#F4F7FC]" data-testid="triage-summary">{sd.symptom_summary}</p>}
      {sd.home_guidance_text && (
        <div className="mt-4 rounded-2xl bg-[#0D1422] p-4">
          <p className="hs-label !text-[#36CFA7]">What you can do</p>
          <p className="mt-2 text-[#F4F7FC]/90 leading-relaxed" data-testid="triage-guidance">{sd.home_guidance_text}</p>
        </div>
      )}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {sd.doctor_consultation && (
          <div className="flex items-center gap-2 rounded-2xl border border-[#36C98F]/30 px-4 py-3 text-[#36C98F]"><Stethoscope className="h-5 w-5" /> Doctor consultation advised</div>
        )}
        {sd.government_aid_matches?.map((g) => (
          <div key={g} className="flex items-center gap-2 rounded-2xl border border-[#35D6E8]/25 px-4 py-3 text-[#98A6BA]"><Landmark className="h-5 w-5 text-[#35D6E8]" /> {g} <span className="text-xs">(verify officially)</span></div>
        ))}
        {sd.emergency_actions?.map((a) => (
          <div key={a} className="flex items-center gap-2 rounded-2xl border border-[#FF4D5D]/30 px-4 py-3 text-[#FF8A95]"><ShieldAlert className="h-5 w-5" /> {a}</div>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-4">
        <p className="flex items-center gap-2 text-xs text-[#98A6BA]"><Info className="h-4 w-4" /> Preliminary AI assessment — not a diagnosis. Please consult a qualified doctor.</p>
        <div className="flex items-center gap-2">
          <button data-testid="triage-feedback-up" onClick={() => rate(5)} className={`rounded-full p-2.5 transition-colors ${rated === 5 ? "bg-[#36C98F]/20 text-[#36C98F]" : "text-[#98A6BA] hover:bg-white/5"}`} aria-label="Helpful"><ThumbsUp className="h-4 w-4" /></button>
          <button data-testid="triage-feedback-down" onClick={() => rate(1)} className={`rounded-full p-2.5 transition-colors ${rated === 1 ? "bg-[#FF4D5D]/20 text-[#FF4D5D]" : "text-[#98A6BA] hover:bg-white/5"}`} aria-label="Not helpful"><ThumbsDown className="h-4 w-4" /></button>
        </div>
      </div>
    </motion.div>
  );
}
