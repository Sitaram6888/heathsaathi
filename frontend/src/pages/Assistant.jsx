import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Send, VolumeX, Volume2, Square, Plus, RotateCcw, WifiOff, Keyboard } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useApi, errMsg } from "@/lib/api";
import { useApp } from "@/lib/AppContext";
import { greetingFor, hasRedFlag, emergencyVoice, LANGUAGES } from "@/lib/health";
import { useRecorder } from "@/hooks/useRecorder";
import { useSpeaker } from "@/hooks/useSpeaker";
import { VoiceOrb, Waveform } from "@/components/hs/VoiceOrb";
import TriageCard from "@/components/hs/TriageCard";
import { LanguageSelect } from "@/components/hs/AppShell";

const STATUS_TEXT = { idle: "Tap to speak · Bolne ke liye dabayein", listening: "Sun raha hoon… (listening)", processing: "Samajh raha hoon… (processing)", speaking: "Bol raha hoon… (speaking)" };
const SUGGESTIONS = ["Mere pet mein dard ho raha hai", "Bukhar aur badan dard hai", "Sar ghum raha hai", "Sugar badh gaya hai", "Chaati mein jalan hai"];

const Bubble = ({ m, onFeedback }) => (
  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
    <div className={`max-w-[92%] sm:max-w-[80%] ${m.role === "user" ? "" : "w-full sm:w-auto"}`}>
      <div data-testid={`chat-message-${m.role}`}
        className={`rounded-3xl px-5 py-3.5 text-[17px] leading-relaxed ${m.role === "user" ? "bg-[#35D6E8] text-[#080B12] rounded-br-lg font-medium" : m.offline ? "bg-[#FF9F43]/10 border border-[#FF9F43]/30 rounded-bl-lg" : "bg-[#192436] border border-white/5 rounded-bl-lg"}`}>
        {m.text}
      </div>
      {m.structured && m.structured.state_data.triage_level !== "pending" && !m.structured.state_data.is_emergency && (
        <TriageCard response={m.structured} onFeedback={onFeedback} />
      )}
      {m.structured?.state_data.is_emergency && (
        <div className="mt-2 rounded-2xl border border-[#FF4D5D]/40 bg-[#FF4D5D]/10 px-4 py-3 text-[#FF8A95] font-semibold">Emergency detected — please call 112 now. <a href="tel:112" className="underline">Call</a></div>
      )}
    </div>
  </motion.div>
);

export default function Assistant() {
  const api = useApi();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const { language, openEmergency, online } = useApp();
  const [status, setStatus] = useState("idle");
  const [messages, setMessages] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [muted, setMuted] = useState(false);
  const [input, setInput] = useState("");
  const [live, setLive] = useState("");
  const [showText, setShowText] = useState(params.get("mode") === "symptom");
  const speaker = useSpeaker();
  const recogRef = useRef(null);
  const endRef = useRef(null);
  const speechLang = LANGUAGES.find((l) => l.id === language)?.speech || "hi-IN";

  useEffect(() => {
    const sid = params.get("session");
    if (!sid) { setMessages([{ role: "assistant", text: greetingFor(language) }]); return; }
    api.get(`/chat/sessions/${sid}`).then(({ data }) => {
      setSessionId(sid);
      setMessages([{ role: "assistant", text: greetingFor(language) }, ...data.messages]);
    }).catch(() => toast.error("Could not load this conversation"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.get("session")]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, status]);
  useEffect(() => () => speaker.stop(), []); // eslint-disable-line

  const say = async (text) => {
    if (muted || !text) return setStatus("idle");
    setStatus("speaking");
    try { await speaker.speak(text, { lang: speechLang }); } catch {}
    setStatus("idle");
  };

  const send = async (raw) => {
    const text = raw.trim();
    if (!text) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", text }]);
    if (hasRedFlag(text)) openEmergency({ voice_response: { text: emergencyVoice(language) } });
    if (!navigator.onLine) {
      setMessages((m) => [...m, { role: "assistant", offline: true, text: "Aap offline hain. Yeh jawab AI ya doctor se jud kar nahi aaya hai. Emergency ho to 112 par call karein, aur 'Emergency' page par first-aid steps dekhein." }]);
      return;
    }
    setStatus("processing");
    try {
      const { data } = await api.post("/chat/message", { text, language, session_id: sessionId });
      setSessionId(data.session_id);
      const r = data.response;
      setMessages((m) => [...m, { role: "assistant", text: r.voice_response.text, structured: r, latency: data.latency_ms }]);
      if (r.state_data.is_emergency) openEmergency(r);
      qc.invalidateQueries({ queryKey: ["sessions"] });
      await say(r.voice_response.text);
    } catch (e) {
      setStatus("idle");
      toast.error(errMsg(e, "Saathi could not respond. Please try again."));
    }
  };

  const onRecorded = async (blob, heard) => {
    recogRef.current?.stop?.();
    if (!heard) { setStatus("idle"); setLive(""); return toast("Kuch sunai nahi diya. Please try again, closer to the mic."); }
    setStatus("processing");
    try {
      const fd = new FormData();
      fd.append("audio", blob, blob.type.includes("mp4") ? "voice.mp4" : "voice.webm");
      fd.append("language", language);
      const { data } = await api.post("/voice/transcribe", fd);
      setLive("");
      if (!data.text) { setStatus("idle"); return toast("Could not catch that. Please speak again or type."); }
      await send(data.text);
    } catch (e) {
      setStatus("idle");
      setLive("");
      toast.error(errMsg(e, "Transcription failed. Try typing instead."));
    }
  };
  const rec = useRecorder(onRecorded);

  const startLiveCaptions = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    try {
      const r = new SR();
      r.lang = speechLang; r.interimResults = true; r.continuous = true;
      r.onresult = (e) => setLive(Array.from(e.results).map((x) => x[0].transcript).join(" "));
      r.onerror = () => {};
      r.start();
      recogRef.current = r;
    } catch {}
  };

  const onMic = async () => {
    if (status === "listening") return rec.stop();
    if (status === "speaking") { speaker.stop(); return setStatus("idle"); }
    if (status === "processing") return;
    if (!online) return toast("Voice needs internet. You can still type — emergency help works offline.");
    try {
      setLive("");
      await rec.start();
      setStatus("listening");
      startLiveCaptions();
    } catch {
      toast.error("Microphone permission needed. You can type instead.");
      setShowText(true);
    }
  };

  const feedback = (rating) => api.post("/feedback", { rating, context: "triage" }).then(() => toast.success("Thank you for the feedback"));
  const newChat = () => { speaker.stop(); setSessionId(null); setParams({}); setMessages([{ role: "assistant", text: greetingFor(language) }]); setStatus("idle"); };
  const levels = status === "listening" ? rec.levels : speaker.levels;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,1.15fr)]" data-testid="assistant-page">
      <section className="hs-card relative flex flex-col items-center justify-center overflow-hidden p-6 sm:p-8 lg:sticky lg:top-24 lg:h-[calc(100vh-8rem)]">
        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
          <LanguageSelect compact />
          <div className="flex gap-2">
            <button data-testid="assistant-mute-toggle" onClick={() => { setMuted((v) => !v); speaker.stop(); }} className="grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-[#0D1422] text-[#98A6BA] hover:text-white transition-colors" aria-label={muted ? "Unmute" : "Mute"}>
              {muted ? <VolumeX className="h-5 w-5 text-[#FF9F43]" /> : <Volume2 className="h-5 w-5" />}
            </button>
            <button data-testid="assistant-new-chat" onClick={newChat} className="grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-[#0D1422] text-[#98A6BA] hover:text-white transition-colors" aria-label="New conversation"><Plus className="h-5 w-5" /></button>
          </div>
        </div>
        <div className="mt-12 lg:mt-0"><VoiceOrb state={status} onClick={onMic} size={150} /></div>
        <Waveform levels={levels} state={status} className="mt-2" />
        <p className="mt-3 text-center text-base font-medium text-[#F4F7FC]" data-testid="assistant-status-text">{STATUS_TEXT[status]}</p>
        <AnimatePresence>
          {live && status === "listening" && (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-3 max-w-md text-center text-lg text-[#36CFA7]" data-testid="assistant-live-transcript">"{live}" <span className="block text-xs text-[#64748B]">live preview · final text from speech recognition</span></motion.p>
          )}
        </AnimatePresence>
        <div className="mt-5 flex gap-3">
          {(status === "listening" || status === "speaking") && (
            <button data-testid="assistant-stop-button" onClick={onMic} className="hs-btn-ghost"><Square className="h-4 w-4" /> Stop</button>
          )}
          {status === "idle" && messages.length > 1 && messages[messages.length - 1].role === "assistant" && (
            <button data-testid="assistant-replay-button" onClick={() => say(messages[messages.length - 1].text)} className="hs-btn-ghost"><RotateCcw className="h-4 w-4" /> Replay</button>
          )}
          <button data-testid="assistant-type-toggle" onClick={() => setShowText((v) => !v)} className="hs-btn-ghost"><Keyboard className="h-4 w-4" /> Type</button>
        </div>
        {!online && <p className="mt-4 flex items-center gap-2 text-sm text-[#FF9F43]"><WifiOff className="h-4 w-4" /> Offline — AI unavailable. Emergency guidance still works.</p>}
        <p className="mt-6 text-center text-xs text-[#64748B] max-w-sm">Preliminary AI guidance — not a doctor. Noise suppression & echo cancellation on. Recording stops automatically when you pause.</p>
      </section>

      <section className="flex min-h-[60vh] flex-col">
        <div className="flex-1 space-y-4 pb-4" data-testid="chat-thread">
          {messages.map((m, i) => <Bubble key={i} m={m} onFeedback={feedback} />)}
          {status === "processing" && (
            <div className="flex gap-1.5 px-5 py-4" data-testid="assistant-typing">{[0, 1, 2].map((d) => <span key={d} className="h-2.5 w-2.5 rounded-full bg-[#35D6E8] animate-bounce" style={{ animationDelay: `${d * 0.15}s` }} />)}</div>
          )}
          <div ref={endRef} />
        </div>
        {messages.length <= 1 && (
          <div className="flex flex-wrap gap-2 pb-4">
            {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} data-testid={`suggestion-${s.slice(0, 12).replace(/\s+/g, "-").toLowerCase()}`} className="rounded-full border border-white/10 bg-[#141C2B] px-4 py-2.5 text-sm text-[#98A6BA] hover:border-[#35D6E8]/40 hover:text-white transition-colors">{s}</button>)}
          </div>
        )}
        {showText && (
          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="sticky bottom-24 lg:bottom-4 flex gap-2 rounded-full border border-white/10 bg-[#0D1422]/95 p-2 backdrop-blur-xl">
            <input data-testid="assistant-text-input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Apni takleef likhiye…" className="flex-1 bg-transparent px-4 text-base outline-none placeholder:text-[#64748B]" disabled={status === "processing"} />
            <button data-testid="assistant-send-button" type="submit" disabled={!input.trim() || status === "processing"} className="hs-btn-primary !min-h-[48px] !px-5 disabled:opacity-40"><Send className="h-4 w-4" /></button>
          </form>
        )}
      </section>
    </div>
  );
}
