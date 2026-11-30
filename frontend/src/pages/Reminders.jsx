import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useApi, errMsg } from "@/lib/api";
import { PageHeader, ListSkeleton, Notice } from "@/components/hs/ui";
import { Switch } from "@/components/ui/switch";

export default function Reminders() {
  const api = useApi();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["reminders"], queryFn: async () => (await api.get("/reminders")).data });
  const [f, setF] = useState({ medicine: "", note: "", times: ["08:00"] });
  const [perm, setPerm] = useState(typeof Notification !== "undefined" ? Notification.permission : "unsupported");
  const refresh = () => qc.invalidateQueries({ queryKey: ["reminders"] });

  const add = async (e) => {
    e.preventDefault();
    try {
      await api.post("/reminders", { ...f, times: f.times.filter(Boolean) });
      setF({ medicine: "", note: "", times: ["08:00"] });
      refresh();
      toast.success("Reminder added");
    } catch (err) { toast.error(errMsg(err)); }
  };
  const toggle = async (r) => { await api.put(`/reminders/${r.id}`, { medicine: r.medicine, times: r.times, note: r.note, active: !r.active }); refresh(); };
  const remove = async (id) => { await api.delete(`/reminders/${id}`); refresh(); };
  const askPerm = async () => setPerm(await Notification.requestPermission());

  return (
    <div data-testid="reminders-page">
      <PageHeader kicker="Medication reminders" title="Dawai ka samay" sub="Reminders appear while HealthSaathi is open on this device. Only add medicines exactly as your doctor prescribed." />
      {perm === "default" && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 hs-card p-4"><span>Allow notifications to get reminder alerts.</span><button onClick={askPerm} className="hs-btn-ghost !min-h-[44px]" data-testid="reminders-enable-notifications"><Bell className="h-4 w-4" /> Enable</button></div>}
      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <form onSubmit={add} className="hs-card p-5 sm:p-6 space-y-3 self-start" data-testid="reminder-form">
          <h3 className="text-lg font-bold">New reminder</h3>
          <input className="hs-input" placeholder="Medicine name" value={f.medicine} onChange={(e) => setF({ ...f, medicine: e.target.value })} required data-testid="reminder-medicine-input" />
          <input className="hs-input" placeholder="Note (e.g. after food)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} data-testid="reminder-note-input" />
          {f.times.map((t, i) => (
            <div key={i} className="flex gap-2">
              <input className="hs-input" type="time" value={t} onChange={(e) => setF({ ...f, times: f.times.map((x, j) => (j === i ? e.target.value : x)) })} data-testid={`reminder-time-input-${i}`} required />
              {f.times.length > 1 && <button type="button" onClick={() => setF({ ...f, times: f.times.filter((_, j) => j !== i) })} className="px-3 text-[#98A6BA]" aria-label="Remove time"><X className="h-4 w-4" /></button>}
            </div>
          ))}
          <button type="button" onClick={() => setF({ ...f, times: [...f.times, "20:00"] })} className="text-sm text-[#35D6E8]" data-testid="reminder-add-time">+ Add another time</button>
          <button className="hs-btn-primary w-full" data-testid="reminder-submit"><Plus className="h-4 w-4" /> Add reminder</button>
        </form>
        <div className="space-y-3" data-testid="reminder-list">
          {isLoading ? <ListSkeleton n={3} /> : data?.length ? data.map((r) => (
            <div key={r.id} className={`hs-card flex items-center gap-4 p-5 transition-opacity ${r.active ? "" : "opacity-50"}`} data-testid={`reminder-item-${r.id}`}>
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#35D6E8]/12 text-[#35D6E8]"><Bell className="h-5 w-5" /></span>
              <div className="flex-1 min-w-0"><p className="text-lg font-semibold truncate">{r.medicine}</p><p className="text-sm text-[#98A6BA]">{r.times.join(" · ")}{r.note && ` — ${r.note}`}</p></div>
              <Switch checked={r.active} onCheckedChange={() => toggle(r)} data-testid={`reminder-toggle-${r.id}`} />
              <button onClick={() => remove(r.id)} className="p-2 text-[#98A6BA] hover:text-[#FF4D5D]" aria-label="Delete reminder" data-testid={`reminder-delete-${r.id}`}><Trash2 className="h-4 w-4" /></button>
            </div>
          )) : <Notice>No reminders yet. Add one, or scan a prescription and tap "Add reminder".</Notice>}
        </div>
      </div>
    </div>
  );
}
