import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Send, CheckCheck, Mic, Image, FileText, MapPin, Bell, ShieldCheck, Server, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { useApi, errMsg } from "@/lib/api";
import { useApp } from "@/lib/AppContext";
import { PageHeader, Notice } from "@/components/hs/ui";

const ARCH = [
  [MessageCircle, "WhatsApp Cloud API webhook", "Meta sends each incoming message (text, voice note, image) to a verified HTTPS webhook with signature check."],
  [ShieldCheck, "Consent & identity", "Phone number is linked to a HealthSaathi account only after an explicit opt-in message; opt-out with STOP."],
  [Mic, "Voice notes", "OGG audio → same speech recognition used in the app → triage engine."],
  [Image, "Prescription photos", "Image → same prescription reader → medicine summary sent back as text + audio."],
  [Server, "One triage engine", "Red-flag rules run first; emergencies reply instantly with 112 guidance. Same JSON schema as the app."],
  [Bell, "Reminders & reports", "Approved message templates for medicine reminders and downloadable health summaries."],
  [MapPin, "Nearby care", "User shares location pin → nearest hospitals and Jan Aushadhi Kendras."],
  [FileText, "Privacy", "Messages encrypted in transit; health data stored encrypted; no data shared with Meta beyond delivery."],
];

export default function WhatsApp() {
  const api = useApi();
  const { language } = useApp();
  const [msgs, setMsgs] = useState([{ from: "bot", text: "Namaste! 🙏 Main HealthSaathi hoon. Apni takleef likhiye." }]);
  const [input, setInput] = useState("");
  const [sid, setSid] = useState(null);
  const [busy, setBusy] = useState(false);
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [msgs]);

  const send = async (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput("");
    setMsgs((m) => [...m, { from: "me", text }]);
    setBusy(true);
    try {
      const { data } = await api.post("/whatsapp/demo/message", { text, language, session_id: sid });
      setSid(data.session_id);
      setMsgs((m) => [...m, { from: "bot", text: data.whatsapp_text }]);
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };

  return (
    <div data-testid="whatsapp-page">
      <PageHeader kicker="WhatsApp health companion" title="WhatsApp par HealthSaathi" sub="How HealthSaathi will work on the official WhatsApp Business Platform — try the conversation in the simulator." />
      <Notice tone="demo" testId="whatsapp-demo-banner"><b>DEMO SIMULATOR.</b> This is not connected to WhatsApp and no real WhatsApp messages are sent. Replies come from the real HealthSaathi triage engine. Going live needs a verified Meta WhatsApp Business account.</Notice>
      <div className="mt-6 grid gap-6 lg:grid-cols-[400px_1fr]">
        <div className="mx-auto w-full max-w-[400px] overflow-hidden rounded-[2rem] border border-white/10 bg-[#0B141A] shadow-2xl">
          <div className="flex items-center gap-3 bg-[#1F2C34] px-4 py-3">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-[#35D6E8] to-[#36CFA7] text-[#080B12] font-bold">HS</span>
            <div><p className="font-semibold">HealthSaathi</p><p className="text-xs text-[#8696A0]">Demo · business account</p></div>
          </div>
          <div className="h-[440px] space-y-2 overflow-y-auto p-3 hs-scroll" data-testid="whatsapp-thread">
            {msgs.map((m, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`flex ${m.from === "me" ? "justify-end" : ""}`}>
                <div className={`max-w-[85%] whitespace-pre-line rounded-xl px-3 py-2 text-[15px] ${m.from === "me" ? "bg-[#005C4B]" : "bg-[#1F2C34]"}`} data-testid={`whatsapp-msg-${m.from}`}>
                  {m.text.replace(/\*(.*?)\*/g, "$1")}
                  <span className="ml-2 inline-flex items-center gap-0.5 align-bottom text-[10px] text-[#8696A0]">{new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}{m.from === "me" && <CheckCheck className="h-3 w-3 text-[#53BDEB]" />}</span>
                </div>
              </motion.div>
            ))}
            {busy && <p className="text-xs text-[#8696A0] px-2">typing…</p>}
            <div ref={end} />
          </div>
          <form onSubmit={send} className="flex gap-2 bg-[#1F2C34] p-2">
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Message" className="flex-1 rounded-full bg-[#2A3942] px-4 py-3 outline-none" data-testid="whatsapp-input" />
            <button disabled={busy} className="grid h-12 w-12 place-items-center rounded-full bg-[#00A884] text-white disabled:opacity-50" data-testid="whatsapp-send-button"><Send className="h-5 w-5" /></button>
          </form>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 self-start">
          {ARCH.map(([I, t, d]) => (
            <div key={t} className="hs-card p-5"><I className="h-5 w-5 text-[#36C98F]" /><h3 className="mt-3 font-bold">{t}</h3><p className="mt-1 text-sm text-[#98A6BA] leading-relaxed">{d}</p></div>
          ))}
        </div>
      </div>
    </div>
  );
}
