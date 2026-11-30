import { useCallback, useRef, useState } from "react";
import { useAuth } from "@clerk/react";
import { API } from "@/lib/api";

const BARS = 28;

// Plays backend TTS audio (signed-in) or the device voice (signed-out / offline), exposing real output levels.
export function useSpeaker() {
  const { isSignedIn, getToken } = useAuth();
  const [speaking, setSpeaking] = useState(false);
  const [levels, setLevels] = useState(() => Array(BARS).fill(0));
  const r = useRef({});

  const stop = useCallback(() => {
    const s = r.current;
    s.audio?.pause();
    window.speechSynthesis?.cancel();
    cancelAnimationFrame(s.raf);
    setSpeaking(false);
    setLevels(Array(BARS).fill(0));
    s.resolve?.();
  }, []);

  const deviceSpeak = (text, lang) =>
    new Promise((resolve) => {
      if (!window.speechSynthesis) return resolve();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang || "hi-IN";
      u.rate = 0.95;
      u.onend = u.onerror = () => { setSpeaking(false); resolve(); };
      r.current.resolve = resolve;
      setSpeaking(true);
      window.speechSynthesis.speak(u);
    });

  const speak = useCallback(async (text, { lang, speed = 1 } = {}) => {
    stop();
    if (!text) return;
    if (!isSignedIn || !navigator.onLine) return deviceSpeak(text, lang);
    const res = await fetch(`${API}/voice/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${await getToken()}` },
      body: JSON.stringify({ text: text.slice(0, 3900), speed }),
    });
    if (!res.ok) return deviceSpeak(text, lang);
    const url = URL.createObjectURL(await res.blob());
    const s = r.current;
    if (!s.audio) {
      s.audio = new Audio();
      s.ctx = new (window.AudioContext || window.webkitAudioContext)();
      s.analyser = s.ctx.createAnalyser();
      s.analyser.fftSize = 128;
      s.ctx.createMediaElementSource(s.audio).connect(s.analyser);
      s.analyser.connect(s.ctx.destination);
    }
    s.ctx.resume?.();
    s.audio.src = url;
    const freq = new Uint8Array(s.analyser.frequencyBinCount);
    let last = 0;
    const tick = (now) => {
      if (now - last > 50) {
        last = now;
        s.analyser.getByteFrequencyData(freq);
        setLevels(Array.from({ length: BARS }, (_, i) => freq[Math.floor((i / BARS) * freq.length * 0.7)] / 255));
      }
      s.raf = requestAnimationFrame(tick);
    };
    return new Promise((resolve) => {
      s.resolve = resolve;
      s.audio.onended = () => { stop(); URL.revokeObjectURL(url); };
      s.audio.play().then(() => { setSpeaking(true); s.raf = requestAnimationFrame(tick); }).catch(() => { stop(); });
    });
  }, [isSignedIn, getToken, stop]);

  return { speak, stop, speaking, levels };
}
