import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Upload, Volume2, AlertTriangle, CheckCircle2, BellPlus, Trash2, Loader2, Pill } from "lucide-react";
import { toast } from "sonner";
import { useApi, errMsg } from "@/lib/api";
import { useSpeaker } from "@/hooks/useSpeaker";
import { PageHeader, Notice, ListSkeleton } from "@/components/hs/ui";

const confColor = (c) => (c >= 0.85 ? "#36C98F" : c >= 0.6 ? "#FF9F43" : "#FF4D5D");
const guessTimes = (freq = "") => {
  const f = freq.toLowerCase();
  if (/three|tds|1-1-1/.test(f)) return ["08:00", "14:00", "20:00"];
  if (/twice|bd|1-0-1|morning and night|subah.*shaam/.test(f)) return ["08:00", "20:00"];
  if (/night|bedtime|hs|0-0-1/.test(f)) return ["21:00"];
  return ["08:00"];
};

const MedCard = ({ m, i, onRemind }) => (
  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="hs-card p-5" data-testid={`medicine-card-${i}`}>
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#35D6E8]/12 text-[#35D6E8]"><Pill className="h-5 w-5" /></span>
        <div>
          {m.name ? <h3 className="text-lg font-bold">{m.name}</h3> : (
            <h3 className="text-lg font-bold text-[#FF9F43] flex items-center gap-2"><AlertTriangle className="h-4 w-4" /> Unclear medicine name</h3>
          )}
          {m.name_as_written && <p className="text-sm text-[#98A6BA]">As written: "{m.name_as_written}"</p>}
        </div>
      </div>
      <div className="text-right" data-testid={`medicine-confidence-${i}`}>
        <p className="text-sm font-bold" style={{ color: confColor(m.confidence) }}>{Math.round(m.confidence * 100)}%</p>
        <div className="mt-1 h-1.5 w-20 rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${m.confidence * 100}%`, background: confColor(m.confidence) }} /></div>
      </div>
    </div>
    <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
      {[["Dosage", m.dosage], ["How often", m.frequency], ["When", m.timing], ["For how long", m.duration]].map(([k, v]) => (
        <div key={k} className="rounded-xl bg-[#0D1422] px-3 py-2.5"><dt className="text-xs text-[#64748B]">{k}</dt><dd className={v ? "text-[#F4F7FC]" : "text-[#64748B] italic"}>{v || "Not written / unclear"}</dd></div>
      ))}
    </dl>
    {m.notes && <p className="mt-3 text-sm text-[#98A6BA]">{m.notes}</p>}
    {!m.legible && <p className="mt-3 text-sm text-[#FF9F43]">Please confirm this with your pharmacist or doctor before taking it.</p>}
    {m.name && m.legible && (
      <button onClick={() => onRemind(m)} className="mt-4 hs-btn-ghost !min-h-[44px] text-sm" data-testid={`medicine-add-reminder-${i}`}><BellPlus className="h-4 w-4" /> Add reminder</button>
    )}
  </motion.div>
);

export default function Prescription() {
  const api = useApi();
  const qc = useQueryClient();
  const speaker = useSpeaker();
  const camRef = useRef(null);
  const fileRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const history = useQuery({ queryKey: ["prescriptions"], queryFn: async () => (await api.get("/prescriptions")).data });

  const onFile = async (file) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return toast.error("Please choose a JPG, PNG or WEBP photo");
    setPreview(URL.createObjectURL(file));
    setResult(null);
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const { data } = await api.post("/prescriptions/scan", fd);
      setResult(data.result);
      qc.invalidateQueries({ queryKey: ["prescriptions"] });
    } catch (e) {
      toast.error(errMsg(e, "Could not read this prescription."));
    } finally { setLoading(false); }
  };

  const remind = async (m) => {
    await api.post("/reminders", { medicine: m.name, times: guessTimes(m.frequency || ""), note: [m.dosage, m.timing].filter(Boolean).join(" · ") });
    qc.invalidateQueries({ queryKey: ["reminders"] });
    toast.success(`Reminder added for ${m.name}. You can edit times in Reminders.`);
  };
  const remove = async (id) => { await api.delete(`/prescriptions/${id}`); qc.invalidateQueries({ queryKey: ["prescriptions"] }); };

  return (
    <div data-testid="prescription-page">
      <PageHeader kicker="Prescription analyzer" title="Samjhiye apni dawai" sub="Take a clear photo of the prescription. Saathi reads it, explains it simply, and flags anything it can't read with confidence." />
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <div className="hs-card relative flex min-h-[320px] flex-col items-center justify-center overflow-hidden border-dashed p-6 text-center"
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }} data-testid="prescription-dropzone">
            {preview ? (
              <div className="relative w-full">
                <img src={preview} alt="Your prescription" className="mx-auto max-h-[420px] rounded-2xl object-contain" data-testid="prescription-preview" />
                {loading && (
                  <div className="absolute inset-0 overflow-hidden rounded-2xl bg-[#080B12]/40">
                    <motion.div className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-[#35D6E8] to-transparent shadow-[0_0_20px_#35D6E8]" animate={{ top: ["0%", "100%", "0%"] }} transition={{ duration: 2.4, repeat: Infinity, ease: "linear" }} />
                  </div>
                )}
              </div>
            ) : (
              <>
                <span className="grid h-16 w-16 place-items-center rounded-2xl bg-[#35D6E8]/12 text-[#35D6E8]"><Camera className="h-8 w-8" /></span>
                <p className="mt-4 text-lg font-semibold">Photo of your prescription</p>
                <p className="mt-1 text-sm text-[#98A6BA]">Good light, flat paper, whole page in frame</p>
              </>
            )}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button onClick={() => camRef.current.click()} className="hs-btn-primary" data-testid="prescription-camera-button" disabled={loading}><Camera className="h-5 w-5" /> Camera</button>
              <button onClick={() => fileRef.current.click()} className="hs-btn-ghost" data-testid="prescription-upload-button" disabled={loading}><Upload className="h-5 w-5" /> Upload</button>
            </div>
            <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e.target.files[0])} data-testid="prescription-camera-input" />
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => onFile(e.target.files[0])} data-testid="prescription-file-input" />
          </div>
          <div className="mt-4"><Notice tone="info">Your photo is processed to read the text and is <b>not stored</b>. Only the extracted details are saved to your history. Compare every detail with the original paper.</Notice></div>
        </div>

        <div className="space-y-4" data-testid="prescription-results">
          {loading && <div className="flex items-center gap-3 text-[#35D6E8]"><Loader2 className="h-5 w-5 animate-spin" /> Reading handwriting & medicine names…</div>}
          {loading && <ListSkeleton n={3} />}
          {result && !result.is_prescription && <Notice tone="warn" testId="prescription-not-rx">This doesn't look like a prescription. Please upload a clear photo of a doctor's prescription.</Notice>}
          {result?.is_prescription && (
            <>
              <div className="hs-card p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="hs-label">Summary</p>
                  <span className="text-sm" style={{ color: confColor(result.overall_confidence) }} data-testid="prescription-overall-confidence">Overall confidence {Math.round(result.overall_confidence * 100)}%</span>
                </div>
                <p className="mt-3 text-lg leading-relaxed" data-testid="prescription-summary">{result.summary_hinglish}</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button onClick={() => (speaker.speaking ? speaker.stop() : speaker.speak(result.summary_hinglish))} className="hs-btn-ghost !min-h-[44px] text-sm" data-testid="prescription-listen-button"><Volume2 className="h-4 w-4" /> {speaker.speaking ? "Stop" : "Suno · Listen"}</button>
                </div>
                {(result.doctor_name || result.date) && <p className="mt-3 text-sm text-[#98A6BA]">{result.doctor_name} {result.date && `· ${result.date}`}</p>}
                {result.other_instructions && <p className="mt-2 text-sm text-[#98A6BA]">Other: {result.other_instructions}</p>}
              </div>
              {result.unclear_items?.length > 0 && <Notice tone="warn" testId="prescription-unclear">Could not read clearly: {result.unclear_items.join("; ")}. Please confirm with your pharmacist or doctor.</Notice>}
              {result.medicines.map((m, i) => <MedCard key={i} m={m} i={i} onRemind={remind} />)}
              <p className="flex items-center gap-2 text-xs text-[#98A6BA]"><CheckCircle2 className="h-4 w-4" /> HealthSaathi never changes or recommends prescription medicines. Follow your doctor's instructions.</p>
            </>
          )}
          {!loading && !result && (
            <div className="hs-card p-5">
              <h3 className="font-bold">Previous scans</h3>
              <div className="mt-3 space-y-2">
                {history.isLoading ? <ListSkeleton n={2} /> : history.data?.length ? history.data.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 rounded-2xl bg-[#0D1422] px-4 py-3">
                    <button className="min-w-0 flex-1 text-left" onClick={() => setResult(r.result)} data-testid={`prescription-history-${r.id}`}>
                      <p className="truncate font-medium">{r.result.medicines.map((m) => m.name || "Unclear").join(", ") || "No medicines read"}</p>
                      <p className="text-xs text-[#98A6BA]">{new Date(r.created_at).toLocaleDateString("en-IN")}</p>
                    </button>
                    <button onClick={() => remove(r.id)} className="p-2 text-[#98A6BA] hover:text-[#FF4D5D]" aria-label="Delete" data-testid={`prescription-delete-${r.id}`}><Trash2 className="h-4 w-4" /></button>
                  </div>
                )) : <p className="text-[#98A6BA]">No scans yet.</p>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
