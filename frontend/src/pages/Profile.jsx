import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Trash2, Save, Lock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useApi, errMsg } from "@/lib/api";
import { useProfile } from "@/hooks/useProfile";
import { useApp } from "@/lib/AppContext";
import { LANGUAGES } from "@/lib/health";
import { PageHeader, ListSkeleton } from "@/components/hs/ui";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

const LISTS = [["allergies", "Allergies", "e.g. Penicillin, peanuts"], ["medical_history", "Medical history", "e.g. Diabetes, BP"], ["current_medications", "Current medicines", "e.g. Metformin 500"]];
const CONSENTS = [["store_history", "Save my conversations", "Needed for history and summaries"], ["voice_processing", "Process my voice for transcription", "Audio is sent for speech recognition and not stored"], ["analytics", "Anonymous usage analytics", "Helps improve HealthSaathi; never identifies you"], ["whatsapp", "WhatsApp messages (when live)", "Currently a demo — no messages are sent"]];

const Field = ({ label, children }) => <label className="block"><span className="mb-1.5 block text-sm text-[#98A6BA]">{label}</span>{children}</label>;

export default function Profile() {
  const api = useApi();
  const qc = useQueryClient();
  const { setLanguage } = useApp();
  const { data, isLoading } = useProfile();
  const [f, setF] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (data) setF({ ...data, ...Object.fromEntries(LISTS.map(([k]) => [k, (data[k] || []).join(", ")])) }); }, [data]);
  if (isLoading || !f) return <ListSkeleton n={5} />;
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });

  const save = async (e) => {
    e?.preventDefault();
    setSaving(true);
    try {
      const body = { ...f, age: f.age === "" || f.age === null ? null : Number(f.age), ...Object.fromEntries(LISTS.map(([k]) => [k, f[k].split(",").map((x) => x.trim()).filter(Boolean)])) };
      delete body.exists;
      const { data: saved } = await api.put("/profile", body);
      qc.setQueryData(["profile"], saved);
      setLanguage(saved.preferred_language);
      toast.success("Profile saved securely");
    } catch (err) { toast.error(errMsg(err)); } finally { setSaving(false); }
  };
  const download = async () => {
    const { data: txt } = await api.get("/profile/summary", { responseType: "blob" });
    const url = URL.createObjectURL(txt);
    const a = Object.assign(document.createElement("a"), { href: url, download: "healthsaathi-summary.txt" });
    a.click();
    URL.revokeObjectURL(url);
  };
  const wipe = async () => {
    await api.delete("/profile/data");
    qc.invalidateQueries();
    toast.success("All your health data has been deleted");
  };

  return (
    <form onSubmit={save} data-testid="profile-page">
      <PageHeader kicker="Health profile" title="Aapki sehat ki jaankari" sub="Used to make Saathi's guidance safer. Sensitive fields are encrypted.">
        <button className="hs-btn-primary" disabled={saving} data-testid="profile-save-button">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save</button>
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="hs-card p-5 sm:p-6 space-y-4">
          <h3 className="text-lg font-bold">Basic details</h3>
          <Field label="Name"><input className="hs-input" value={f.name} onChange={set("name")} data-testid="profile-name-input" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Age"><input className="hs-input" type="number" min="0" max="120" value={f.age ?? ""} onChange={set("age")} data-testid="profile-age-input" /></Field>
            <Field label="Gender"><input className="hs-input" value={f.gender} onChange={set("gender")} placeholder="Optional" data-testid="profile-gender-input" /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Preferred language">
              <Select value={f.preferred_language} onValueChange={set("preferred_language")}>
                <SelectTrigger className="h-[52px] rounded-2xl bg-[#0D1422] border-white/10" data-testid="profile-language-select"><SelectValue /></SelectTrigger>
                <SelectContent className="bg-[#141C2B] border-white/10">{LANGUAGES.map((l) => <SelectItem key={l.id} value={l.id}>{l.native}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Blood group"><input className="hs-input" value={f.blood_group} onChange={set("blood_group")} placeholder="e.g. B+" data-testid="profile-blood-input" /></Field>
          </div>
        </section>
        <section className="hs-card p-5 sm:p-6 space-y-4">
          <h3 className="text-lg font-bold flex items-center gap-2"><Lock className="h-4 w-4 text-[#36CFA7]" /> Medical & emergency (encrypted)</h3>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Emergency contact name"><input className="hs-input" value={f.emergency_contact_name} onChange={set("emergency_contact_name")} data-testid="profile-emergency-name-input" /></Field>
            <Field label="Emergency contact phone"><input className="hs-input" type="tel" value={f.emergency_contact_phone} onChange={set("emergency_contact_phone")} data-testid="profile-emergency-phone-input" /></Field>
          </div>
          {LISTS.map(([k, l, p]) => <Field key={k} label={`${l} (comma separated)`}><input className="hs-input" value={f[k]} onChange={set(k)} placeholder={p} data-testid={`profile-${k}-input`} /></Field>)}
        </section>
        <section className="hs-card p-5 sm:p-6 space-y-3">
          <h3 className="text-lg font-bold">Privacy & consent</h3>
          {CONSENTS.map(([k, l, d]) => (
            <label key={k} className="flex items-center justify-between gap-4 rounded-2xl bg-[#0D1422] px-4 py-3">
              <span><span className="block font-medium">{l}</span><span className="text-sm text-[#98A6BA]">{d}</span></span>
              <Switch checked={f.consent[k]} onCheckedChange={(v) => setF({ ...f, consent: { ...f.consent, [k]: v } })} data-testid={`consent-${k}`} />
            </label>
          ))}
        </section>
        <section className="hs-card p-5 sm:p-6 space-y-3">
          <h3 className="text-lg font-bold">Your data</h3>
          <p className="text-[#98A6BA]">Download a summary of your profile, consultations, prescriptions and reminders, or delete everything permanently.</p>
          <button type="button" onClick={download} className="hs-btn-ghost w-full" data-testid="profile-download-summary"><Download className="h-4 w-4" /> Download health summary</button>
          <AlertDialog>
            <AlertDialogTrigger asChild><button type="button" className="hs-btn-ghost w-full !border-[#FF4D5D]/40 !text-[#FF6B78]" data-testid="profile-delete-data"><Trash2 className="h-4 w-4" /> Delete all health data</button></AlertDialogTrigger>
            <AlertDialogContent className="bg-[#141C2B] border-white/10">
              <AlertDialogHeader><AlertDialogTitle>Delete all your health data?</AlertDialogTitle><AlertDialogDescription>Profile, conversations, prescriptions and reminders will be permanently removed. This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel data-testid="profile-delete-cancel">Cancel</AlertDialogCancel><AlertDialogAction onClick={wipe} className="bg-[#FF4D5D] hover:bg-[#FF4D5D]/90" data-testid="profile-delete-confirm">Delete everything</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      </div>
    </form>
  );
}
