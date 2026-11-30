import { useCallback, useRef, useState } from "react";

const BARS = 28;

// Mic capture with browser noise suppression / echo cancellation and adaptive voice-activity detection.
export function useRecorder(onDone) {
  const [recording, setRecording] = useState(false);
  const [levels, setLevels] = useState(() => Array(BARS).fill(0));
  const r = useRef({});
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const cleanup = () => {
    const s = r.current;
    cancelAnimationFrame(s.raf);
    s.stream?.getTracks().forEach((t) => t.stop());
    s.ctx?.close().catch(() => {});
    setLevels(Array(BARS).fill(0));
  };

  const stop = useCallback(() => {
    const rec = r.current.rec;
    if (rec && rec.state !== "inactive") rec.stop();
  }, []);

  const start = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
    const rec = new MediaRecorder(stream, { mimeType: mime });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const heard = r.current.heard;
      cleanup();
      setRecording(false);
      doneRef.current?.(new Blob(chunks, { type: mime }), heard);
    };
    const t0 = performance.now();
    r.current = { stream, ctx, rec, heard: false, floor: 0, floorN: 0, lastVoice: t0, lastPaint: 0 };
    const freq = new Uint8Array(analyser.frequencyBinCount);
    const time = new Uint8Array(analyser.fftSize);
    const tick = (now) => {
      const s = r.current;
      analyser.getByteFrequencyData(freq);
      analyser.getByteTimeDomainData(time);
      let sum = 0;
      for (let i = 0; i < time.length; i++) { const v = (time[i] - 128) / 128; sum += v * v; }
      const rms = Math.sqrt(sum / time.length);
      if (now - t0 < 350) { s.floor += rms; s.floorN += 1; }
      const floor = s.floorN ? s.floor / s.floorN : 0.01;
      const threshold = Math.max(floor * 2.2, 0.025);
      if (rms > threshold) { s.heard = true; s.lastVoice = now; }
      const silentFor = now - s.lastVoice;
      if ((s.heard && silentFor > 1600) || (!s.heard && now - t0 > 8000) || now - t0 > 45000) return stop();
      if (now - s.lastPaint > 50) {
        s.lastPaint = now;
        setLevels(Array.from({ length: BARS }, (_, i) => freq[Math.floor((i / BARS) * freq.length * 0.7)] / 255));
      }
      s.raf = requestAnimationFrame(tick);
    };
    rec.start(250);
    setRecording(true);
    r.current.raf = requestAnimationFrame(tick);
  }, [stop]);

  return { recording, levels, start, stop };
}
