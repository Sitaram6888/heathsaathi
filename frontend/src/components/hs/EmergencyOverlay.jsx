import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Phone, X, MapPin, Volume2, Hospital, Share2, Ambulance } from "lucide-react";
import { useApp } from "@/lib/AppContext";
import { emergencyVoice, LANGUAGES } from "@/lib/health";
import { publicApi } from "@/lib/api";

export default function EmergencyOverlay({ contact }) {
  const { emergency, closeEmergency, language } = useApp();
  const [loc, setLoc] = useState(null);
  const [locErr, setLocErr] = useState("");
  const [hospitals, setHospitals] = useState(null);
  const voiceText = emergency?.voice_response?.text || emergencyVoice(language);
  const actions = emergency?.state_data?.emergency_actions?.filter((a) => !/^Call/.test(a)) || [];

  useEffect(() => { if (!emergency) { setLoc(null); setHospitals(null); setLocErr(""); } }, [emergency]);

  const speakDevice = () => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(voiceText);
    u.lang = LANGUAGES.find((l) => l.id === language)?.speech || "hi-IN";
    window.speechSynthesis.speak(u);
  };

  const shareLocation = () => {
    setLocErr("");
    if (!navigator.geolocation) return setLocErr("Location is not available on this device.");
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const c = { lat: p.coords.latitude, lon: p.coords.longitude };
        setLoc(c);
        try {
          const { data } = await publicApi.get("/facilities/nearby", { params: { ...c, kind: "hospital", radius: 8000 } });
          setHospitals(data.items.slice(0, 4));
        } catch { setHospitals([]); }
      },
      () => setLocErr("Location permission denied. You can still call 112."),
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };
  const mapLink = loc ? `https://maps.google.com/?q=${loc.lat},${loc.lon}` : "";
  const shareText = encodeURIComponent(`EMERGENCY: I need help. My location: ${mapLink}`);

  return (
    <AnimatePresence>
      {emergency && (
        <motion.div
          data-testid="emergency-overlay"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] overflow-y-auto bg-[#0B0507]/95 backdrop-blur-xl"
          role="alertdialog" aria-live="assertive"
        >
          <div className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(700px 500px at 50% 0%, rgba(255,77,93,0.28), transparent 70%)" }} />
          <div className="relative max-w-2xl mx-auto px-5 py-8 sm:py-12">
            <div className="flex items-start justify-between gap-4">
              <motion.div initial={{ scale: 0.9 }} animate={{ scale: [1, 1.03, 1] }} transition={{ repeat: Infinity, duration: 1.6 }}
                className="inline-flex items-center gap-2 rounded-full bg-[#FF4D5D] px-4 py-2 text-sm font-bold text-white tracking-wide">
                <span className="h-2.5 w-2.5 rounded-full bg-white animate-pulse" /> POSSIBLE EMERGENCY
              </motion.div>
              <button data-testid="emergency-close-button" onClick={closeEmergency} className="hs-btn-ghost !min-h-[44px] !px-4 text-sm"><X className="h-4 w-4" /> I'm safe</button>
            </div>
            <h1 className="mt-6 text-3xl sm:text-5xl font-extrabold leading-tight text-white" data-testid="emergency-message">{voiceText}</h1>
            <a href="tel:112" data-testid="emergency-call-112-button"
              className="mt-8 flex items-center justify-center gap-3 rounded-3xl bg-[#FF4D5D] min-h-[84px] text-2xl font-extrabold text-white shadow-[0_20px_60px_-15px_rgba(255,77,93,0.8)] active:scale-[0.98] transition-transform">
              <Phone className="h-8 w-8" /> Call 112 now
            </a>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <a href="tel:108" data-testid="emergency-call-108-button" className="hs-btn-ghost !border-[#FF4D5D]/40 !rounded-2xl"><Ambulance className="h-5 w-5 text-[#FF4D5D]" /> 108 Ambulance</a>
              {contact?.phone ? (
                <a href={`tel:${contact.phone}`} data-testid="emergency-contact-button" className="hs-btn-ghost !rounded-2xl"><Phone className="h-5 w-5" /> {contact.name || "Family"}</a>
              ) : (
                <button onClick={speakDevice} data-testid="emergency-repeat-voice-button" className="hs-btn-ghost !rounded-2xl"><Volume2 className="h-5 w-5" /> Repeat aloud</button>
              )}
            </div>
            {actions.length > 0 && (
              <div className="mt-6 rounded-3xl border border-[#FF4D5D]/30 bg-[#FF4D5D]/[0.07] p-5" data-testid="emergency-first-steps">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#FF8A95]">While help is coming</p>
                <ul className="mt-3 space-y-2 text-lg text-white/90">{actions.map((a) => <li key={a}>• {a}</li>)}</ul>
              </div>
            )}
            <div className="mt-6 rounded-3xl border border-white/10 bg-white/[0.03] p-5">
              <p className="text-sm text-[#98A6BA]">Location is shared only when you tap below.</p>
              {!loc ? (
                <button onClick={shareLocation} data-testid="emergency-share-location-button" className="hs-btn-ghost mt-3 w-full"><MapPin className="h-5 w-5" /> Find my location & nearby hospitals</button>
              ) : (
                <div className="mt-3 space-y-3">
                  <p className="text-white" data-testid="emergency-location-coords">📍 {loc.lat.toFixed(5)}, {loc.lon.toFixed(5)}</p>
                  <div className="grid grid-cols-2 gap-3">
                    <a href={`https://wa.me/?text=${shareText}`} target="_blank" rel="noreferrer" className="hs-btn-ghost !rounded-2xl" data-testid="emergency-share-whatsapp"><Share2 className="h-4 w-4" /> WhatsApp</a>
                    <a href={`sms:${contact?.phone || ""}?body=${shareText}`} className="hs-btn-ghost !rounded-2xl" data-testid="emergency-share-sms"><Share2 className="h-4 w-4" /> SMS</a>
                  </div>
                  {hospitals === null && <p className="text-[#98A6BA]">Searching hospitals…</p>}
                  {hospitals?.map((h) => (
                    <a key={h.id} href={h.directions_url} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-2xl bg-white/[0.04] px-4 py-3 hover:bg-white/[0.08] transition-colors">
                      <span className="flex items-center gap-2 text-white"><Hospital className="h-4 w-4 text-[#FF4D5D]" />{h.name}</span>
                      <span className="text-sm text-[#98A6BA]">{h.distance_km} km</span>
                    </a>
                  ))}
                  {hospitals?.length === 0 && <p className="text-[#98A6BA]">No hospitals found on the map nearby. Call 112.</p>}
                </div>
              )}
              {locErr && <p className="mt-2 text-[#FF8A95]">{locErr}</p>}
            </div>
            <p className="mt-6 text-sm text-[#98A6BA]">HealthSaathi is an AI assistant and is not connected to emergency services or a doctor. Do not wait for an AI response.</p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
