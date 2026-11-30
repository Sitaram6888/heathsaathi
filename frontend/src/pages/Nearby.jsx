import { useState } from "react";
import { motion } from "framer-motion";
import { MapPin, Navigation, Phone, Hospital, Pill, Store, ExternalLink, Loader2 } from "lucide-react";
import { publicApi, errMsg } from "@/lib/api";
import { PageHeader, Notice, ListSkeleton } from "@/components/hs/ui";

const KINDS = [
  { id: "hospital", label: "Hospitals & clinics", icon: Hospital },
  { id: "janaushadhi", label: "Jan Aushadhi", icon: Store },
  { id: "pharmacy", label: "Pharmacies", icon: Pill },
];

export default function Nearby() {
  const [kind, setKind] = useState("hospital");
  const [coords, setCoords] = useState(null);
  const [state, setState] = useState({ loading: false, items: null, error: "", notice: "" });

  const load = async (c, k) => {
    setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const { data } = await publicApi.get("/facilities/nearby", { params: { lat: c.lat, lon: c.lon, kind: k, radius: k === "janaushadhi" ? 15000 : 6000 } });
      setState({ loading: false, items: data.items, error: "", notice: data.notice });
    } catch (e) { setState({ loading: false, items: null, error: errMsg(e), notice: "" }); }
  };
  const locate = () => {
    if (!navigator.geolocation) return setState((s) => ({ ...s, error: "Location not supported on this device." }));
    setState((s) => ({ ...s, loading: true }));
    navigator.geolocation.getCurrentPosition(
      (p) => { const c = { lat: p.coords.latitude, lon: p.coords.longitude }; setCoords(c); load(c, kind); },
      () => setState((s) => ({ ...s, loading: false, error: "Location permission denied. Use the official locators below instead." })),
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };
  const pick = (k) => { setKind(k); if (coords) load(coords, k); };

  return (
    <div data-testid="nearby-page">
      <PageHeader kicker="Nearby care" title="Paas ke hospital aur dawai ki dukan" sub="Uses your location only when you tap. Listings come from OpenStreetMap community data." />
      <div className="flex flex-wrap gap-2">
        {KINDS.map(({ id, label, icon: I }) => (
          <button key={id} onClick={() => pick(id)} data-testid={`nearby-kind-${id}`} className={`flex items-center gap-2 rounded-full px-5 min-h-[48px] font-medium transition-colors ${kind === id ? "bg-[#35D6E8] text-[#080B12]" : "border border-white/10 bg-[#141C2B] text-[#98A6BA] hover:text-white"}`}><I className="h-4 w-4" /> {label}</button>
        ))}
      </div>
      {!coords && (
        <div className="hs-card mt-6 flex flex-col items-center p-10 text-center">
          <MapPin className="h-10 w-10 text-[#35D6E8]" />
          <p className="mt-4 text-lg">Allow location to find care near you</p>
          <button onClick={locate} className="hs-btn-primary mt-5" data-testid="nearby-locate-button" disabled={state.loading}>{state.loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Navigation className="h-5 w-5" />} Use my location</button>
        </div>
      )}
      {state.error && <div className="mt-4"><Notice tone="warn" testId="nearby-error">{state.error}</Notice></div>}
      {coords && (
        <div className="mt-6 space-y-3" data-testid="nearby-results">
          {state.notice && <Notice tone="warn">{state.notice}</Notice>}
          {state.loading ? <ListSkeleton n={4} /> : state.items?.length === 0 ? <p className="text-[#98A6BA] py-6">Nothing found on the map nearby. Try the official locators below.</p> : state.items?.map((f, i) => (
            <motion.div key={f.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} className="hs-card flex flex-col sm:flex-row sm:items-center gap-4 p-5" data-testid={`facility-${i}`}>
              <div className="flex-1 min-w-0">
                <p className="text-lg font-semibold truncate">{f.name}</p>
                <p className="text-sm text-[#98A6BA]">{[f.type, f.operator, f.address].filter(Boolean).join(" · ")}{f.emergency === "yes" && <span className="ml-2 text-[#FF6B78]">· Emergency</span>}</p>
              </div>
              <span className="text-[#35D6E8] font-bold">{f.distance_km} km</span>
              <div className="flex gap-2">
                {f.phone && <a href={`tel:${f.phone}`} className="hs-btn-ghost !min-h-[44px] text-sm"><Phone className="h-4 w-4" /> Call</a>}
                <a href={f.directions_url} target="_blank" rel="noreferrer" className="hs-btn-primary !min-h-[44px] text-sm" data-testid={`facility-directions-${i}`}><Navigation className="h-4 w-4" /> Directions</a>
              </div>
            </motion.div>
          ))}
        </div>
      )}
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        <a href="https://hospitals.pmjay.gov.in/" target="_blank" rel="noreferrer" className="hs-card hs-card-hover flex items-center justify-between p-5" data-testid="nearby-pmjay-locator"><span>Official PM-JAY empanelled hospital finder</span><ExternalLink className="h-4 w-4 text-[#35D6E8]" /></a>
        <a href="https://janaushadhi.gov.in/KendraDetails.aspx" target="_blank" rel="noreferrer" className="hs-card hs-card-hover flex items-center justify-between p-5" data-testid="nearby-janaushadhi-locator"><span>Official Jan Aushadhi Kendra locator</span><ExternalLink className="h-4 w-4 text-[#35D6E8]" /></a>
      </div>
    </div>
  );
}
