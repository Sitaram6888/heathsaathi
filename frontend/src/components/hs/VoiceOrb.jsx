import { motion } from "framer-motion";
import { Mic, Square, Loader2, Volume2 } from "lucide-react";

const STATE_COLOR = { idle: "#35D6E8", listening: "#36CFA7", processing: "#35D6E8", speaking: "#36CFA7" };

export const Waveform = ({ levels, state, className = "" }) => (
  <div className={`flex items-center justify-center gap-[3px] h-16 ${className}`} data-testid="voice-waveform">
    {levels.map((v, i) => {
      const idle = state === "idle" || state === "processing";
      const h = idle ? 6 + Math.abs(Math.sin(i * 0.7)) * 8 : 6 + v * 58;
      return (
        <span
          key={i}
          className="w-[4px] rounded-full"
          style={{
            height: h,
            background: `linear-gradient(180deg, #35D6E8, #36CFA7)`,
            opacity: idle ? 0.35 : 0.5 + v * 0.5,
            transition: "height 80ms linear, opacity 120ms linear",
          }}
        />
      );
    })}
  </div>
);

export const VoiceOrb = ({ state, onClick, size = 176, testId = "voice-mic-button" }) => {
  const color = STATE_COLOR[state] || STATE_COLOR.idle;
  const Icon = state === "listening" ? Square : state === "processing" ? Loader2 : state === "speaking" ? Volume2 : Mic;
  return (
    <div className="relative grid place-items-center" style={{ width: size * 1.6, height: size * 1.6 }}>
      <div className="absolute rounded-full hs-breathe" style={{ width: size * 1.45, height: size * 1.45, background: `radial-gradient(circle, ${color}33, transparent 65%)` }} />
      {state === "listening" && [0, 0.6, 1.2].map((d) => (
        <span key={d} className="absolute rounded-full border hs-ring" style={{ width: size, height: size, borderColor: `${color}80`, animationDelay: `${d}s` }} />
      ))}
      {state === "processing" && (
        <span className="absolute rounded-full hs-spin" style={{ width: size * 1.12, height: size * 1.12, border: "2px solid transparent", borderTopColor: "#35D6E8", borderRightColor: "#36CFA7" }} />
      )}
      <motion.button
        type="button"
        data-testid={testId}
        aria-label={state === "listening" ? "Stop listening" : "Tap to speak"}
        onClick={onClick}
        whileTap={{ scale: 0.94 }}
        whileHover={{ scale: 1.03 }}
        className="relative rounded-full grid place-items-center focus:outline-none focus-visible:ring-4 focus-visible:ring-[#35D6E8]/40"
        style={{
          width: size, height: size,
          background: "radial-gradient(circle at 35% 30%, #1f3a4f 0%, #141C2B 55%, #0D1422 100%)",
          boxShadow: `0 0 0 1px ${color}55, 0 0 60px -10px ${color}aa, inset 0 0 40px ${color}22`,
        }}
      >
        <Icon className={state === "processing" ? "animate-spin" : ""} style={{ color, width: size * 0.3, height: size * 0.3 }} strokeWidth={1.6} />
      </motion.button>
    </div>
  );
};
