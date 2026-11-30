import { useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Volume2, Phone, FileCheck2, ShieldQuestion } from "lucide-react";
import { publicApi } from "@/lib/api";
import { useSpeaker } from "@/hooks/useSpeaker";
import { PageHeader, Notice, ListSkeleton } from "@/components/hs/ui";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const STATUS = { possible: ["May be eligible", "#36C98F"], unknown: ["Check officially", "#FF9F43"], open_to_all: ["Open to all", "#35D6E8"] };

function EligibilityForm({ onResult }) {
  const [f, setF] = useState({ age: "", ration_card: "none", pregnant: false, needs_dialysis: false, has_pmjay_card: false });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { onResult((await publicApi.post("/schemes/eligibility", { ...f, age: Number(f.age || 0) })).data); } finally { setBusy(false); }
  };
  const toggle = (k, label) => (
    <label className="flex items-center justify-between rounded-2xl bg-[#0D1422] px-4 py-3"><span>{label}</span><Switch checked={f[k]} onCheckedChange={(v) => setF({ ...f, [k]: v })} data-testid={`eligibility-${k}`} /></label>
  );
  return (
    <form onSubmit={submit} className="hs-card p-5 sm:p-6 space-y-3" data-testid="eligibility-form">
      <h3 className="text-lg font-bold flex items-center gap-2"><ShieldQuestion className="h-5 w-5 text-[#35D6E8]" /> Preliminary eligibility guide</h3>
      <input className="hs-input" type="number" min="0" max="120" placeholder="Age of the patient" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value })} data-testid="eligibility-age" required />
      <Select value={f.ration_card} onValueChange={(v) => setF({ ...f, ration_card: v })}>
        <SelectTrigger className="h-[52px] rounded-2xl bg-[#0D1422] border-white/10" data-testid="eligibility-ration-card"><SelectValue /></SelectTrigger>
        <SelectContent className="bg-[#141C2B] border-white/10">
          <SelectItem value="none">No ration card / don't know</SelectItem>
          <SelectItem value="bpl">BPL / Priority household</SelectItem>
          <SelectItem value="aay">Antyodaya (AAY)</SelectItem>
          <SelectItem value="apl">APL</SelectItem>
        </SelectContent>
      </Select>
      {toggle("has_pmjay_card", "Already have Ayushman card")}
      {toggle("pregnant", "Currently pregnant")}
      {toggle("needs_dialysis", "Needs dialysis")}
      <button className="hs-btn-primary w-full" disabled={busy} data-testid="eligibility-submit">{busy ? "Checking…" : "See preliminary guidance"}</button>
    </form>
  );
}

export default function Schemes() {
  const speaker = useSpeaker();
  const [elig, setElig] = useState(null);
  const { data, isLoading } = useQuery({ queryKey: ["schemes"], queryFn: async () => (await publicApi.get("/schemes")).data });

  return (
    <div data-testid="schemes-page">
      <PageHeader kicker="Government healthcare" title="Sarkari yojanayein, aasan bhasha mein" sub="Understand schemes, get preliminary guidance and go to the official portal to verify." />
      <Notice tone="warn" testId="schemes-disclaimer">{data?.disclaimer || "Eligibility shown here is preliminary only — verify on the official portal."}</Notice>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          {isLoading ? <ListSkeleton n={4} /> : data.schemes.map((s, i) => {
            const match = elig?.results.find((r) => r.scheme_id === s.id);
            return (
              <motion.article key={s.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="hs-card p-5 sm:p-6" data-testid={`scheme-card-${s.id}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-bold">{s.name}</h3>
                    <p className="text-[#98A6BA]">{s.name_hi}</p>
                  </div>
                  {match && <span className="rounded-full px-3 py-1 text-sm font-semibold" style={{ background: `${STATUS[match.status][1]}1f`, color: STATUS[match.status][1] }} data-testid={`scheme-status-${s.id}`}>{STATUS[match.status][0]} · preliminary</span>}
                </div>
                <p className="mt-3 text-[#F4F7FC]/90 leading-relaxed">{s.benefit}</p>
                <p className="mt-2 text-sm text-[#98A6BA]"><b className="text-[#F4F7FC]">Who:</b> {s.who}</p>
                {match && <p className="mt-2 text-sm text-[#98A6BA]">{match.reason}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {s.documents.map((d) => <span key={d} className="flex items-center gap-1.5 rounded-full bg-[#0D1422] px-3 py-1.5 text-xs text-[#98A6BA]"><FileCheck2 className="h-3.5 w-3.5 text-[#36CFA7]" />{d}</span>)}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {s.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="hs-btn-ghost !min-h-[44px] text-sm" data-testid={`scheme-link-${s.id}`}>{l.label} <ExternalLink className="h-3.5 w-3.5" /></a>)}
                  <a href={`tel:${s.helpline}`} className="hs-btn-ghost !min-h-[44px] text-sm"><Phone className="h-4 w-4" /> {s.helpline}</a>
                  <button onClick={() => speaker.speak(s.voice_hi, { lang: "hi-IN" })} className="hs-btn-ghost !min-h-[44px] text-sm" data-testid={`scheme-listen-${s.id}`}><Volume2 className="h-4 w-4" /> Hindi mein suniye</button>
                </div>
              </motion.article>
            );
          })}
        </div>
        <div className="space-y-4 lg:sticky lg:top-24 self-start">
          <EligibilityForm onResult={setElig} />
          {elig && <Notice tone="danger" testId="eligibility-notice">{elig.notice}</Notice>}
        </div>
      </div>
    </div>
  );
}
