import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Show, SignInButton } from "@clerk/react";
import { Mic, Stethoscope, ScanLine, Compass, ShieldCheck, Lock, Languages, Siren, Landmark, MessageCircle, WifiOff, ArrowRight, Hospital, Pill } from "lucide-react";
import { VoiceOrb, Waveform } from "@/components/hs/VoiceOrb";
import { Logo, LanguageSelect } from "@/components/hs/AppShell";
import { useEffect, useState } from "react";

const fade = (d = 0) => ({ initial: { opacity: 0, y: 18 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true }, transition: { duration: 0.5, delay: d } });

const FEATURES = [
  { icon: Mic, title: "Talk in your language", body: "Hinglish, Hindi, Bhojpuri, Haryanvi, Rajasthani or English — speak naturally, like you would to a family doctor.", span: "md:col-span-7" },
  { icon: Siren, title: "Emergency first", body: "Chest pain, breathlessness, stroke signs — red flags interrupt everything and put 112 one tap away.", span: "md:col-span-5", accent: "#FF4D5D" },
  { icon: Stethoscope, title: "One question at a time", body: "A calm, structured preliminary triage: Red, Orange, Green or Blue — never a diagnosis.", span: "md:col-span-4" },
  { icon: ScanLine, title: "Read any prescription", body: "Photo in, clear medicine cards out — with confidence scores, and unclear names flagged, never guessed.", span: "md:col-span-4" },
  { icon: WifiOff, title: "Works offline for emergencies", body: "First-aid steps and emergency prompts stay on your phone, even without network.", span: "md:col-span-4" },
];

const STEPS = [
  { n: "01", t: "Bol kar batayein", d: "Tap the mic and describe what's wrong — in any supported language." },
  { n: "02", t: "Saathi asks gently", d: "Short follow-up questions: since when, how severe, anything else." },
  { n: "03", t: "Know your next step", d: "A clear triage level, safe home-care tips and when to see a doctor." },
  { n: "04", t: "Find the right care", d: "Nearby hospitals, Jan Aushadhi Kendras and government schemes." },
];

function DemoWave() {
  const [levels, setLevels] = useState(Array(28).fill(0.2));
  useEffect(() => {
    let t = 0;
    const id = setInterval(() => { t += 0.25; setLevels(Array.from({ length: 28 }, (_, i) => 0.25 + 0.6 * Math.abs(Math.sin(t + i * 0.45)) * Math.abs(Math.cos(t * 0.6 + i * 0.2)))); }, 90);
    return () => clearInterval(id);
  }, []);
  return <Waveform levels={levels} state="speaking" />;
}

export default function Landing() {
  const nav = useNavigate();
  return (
    <div className="hs-ambient hs-noise min-h-screen text-[#F4F7FC] overflow-x-hidden">
      <header className="sticky top-0 z-30 hs-glass border-b border-white/5">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-8">
          <Logo />
          <nav className="hidden md:flex items-center gap-8 text-sm text-[#98A6BA]">
            <a href="#features" className="hover:text-white transition-colors">Features</a>
            <a href="#how" className="hover:text-white transition-colors">How it works</a>
            <a href="#schemes" className="hover:text-white transition-colors">Govt. schemes</a>
            <a href="#privacy" className="hover:text-white transition-colors">Privacy</a>
          </nav>
          <div className="flex items-center gap-2">
            <div className="hidden sm:block"><LanguageSelect compact /></div>
            <Link to="/emergency" data-testid="landing-emergency-pill" className="flex items-center gap-1.5 rounded-full bg-[#FF4D5D]/15 border border-[#FF4D5D]/40 px-3 h-10 text-sm font-semibold text-[#FF6B78]"><Siren className="h-4 w-4" /> 112</Link>
            <Show when="signed-out"><SignInButton><button className="hs-btn-ghost !min-h-[40px] !px-4 text-sm" data-testid="landing-sign-in-button">Sign in</button></SignInButton></Show>
            <Show when="signed-in"><Link to="/dashboard" className="hs-btn-primary !min-h-[40px] !px-4 text-sm" data-testid="landing-open-dashboard">Open app</Link></Show>
          </div>
        </div>
      </header>

      <section className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-8 pt-12 pb-20 lg:grid-cols-12 lg:pt-20">
        <div className="lg:col-span-7 relative z-10">
          <motion.p {...fade()} className="hs-label">India's voice-first health companion</motion.p>
          <motion.h1 {...fade(0.05)} className="mt-4 text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.05]" data-testid="landing-hero-title">
            Your Health.<br />Your Language.<br /><span className="bg-gradient-to-r from-[#35D6E8] to-[#36CFA7] bg-clip-text text-transparent">Your Saathi.</span>
          </motion.h1>
          <motion.p {...fade(0.1)} className="mt-6 max-w-xl text-base md:text-lg text-[#98A6BA] leading-relaxed">
            India's intelligent AI health companion. Talk naturally, understand your symptoms, and find the right healthcare support.
          </motion.p>
          <motion.div {...fade(0.15)} className="mt-8 flex flex-col sm:flex-row gap-3">
            <button onClick={() => nav("/assistant")} className="hs-btn-primary text-base !min-h-[60px] !px-8" data-testid="cta-talk-to-healthsaathi"><Mic className="h-5 w-5" /> Talk to HealthSaathi</button>
            <button onClick={() => nav("/assistant?mode=symptom")} className="hs-btn-ghost text-base !min-h-[60px] !px-7" data-testid="cta-check-symptoms"><Stethoscope className="h-5 w-5 text-[#36CFA7]" /> Check My Symptoms</button>
          </motion.div>
          <motion.div {...fade(0.2)} className="mt-4 flex flex-wrap gap-5 text-sm">
            <Link to="/prescription" className="flex items-center gap-2 text-[#98A6BA] hover:text-white transition-colors" data-testid="cta-scan-prescription"><ScanLine className="h-4 w-4 text-[#35D6E8]" /> Scan Prescription</Link>
            <Link to="/schemes" className="flex items-center gap-2 text-[#98A6BA] hover:text-white transition-colors" data-testid="cta-explore-services"><Compass className="h-4 w-4 text-[#35D6E8]" /> Explore Health Services</Link>
          </motion.div>
        </div>
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7 }} className="lg:col-span-5 relative flex flex-col items-center">
          <VoiceOrb state="speaking" onClick={() => nav("/assistant")} size={190} testId="landing-orb-button" />
          <div className="hs-card -mt-6 w-full max-w-md p-5">
            <div className="flex items-center gap-2 text-xs text-[#36CFA7]"><span className="h-2 w-2 rounded-full bg-[#36CFA7] animate-pulse" /> Saathi is speaking</div>
            <p className="mt-3 text-lg leading-snug">"Namaste! Main aapka HealthSaathi hoon. Bataiye, aaj aapko ya ghar mein kisi ko kya takleef ho rahi hai?"</p>
            <DemoWave />
            <p className="text-center text-[11px] text-[#64748B]">Illustration · tap the orb to start a real conversation</p>
          </div>
        </motion.div>
      </section>

      <section id="features" className="mx-auto max-w-7xl px-4 sm:px-8 py-16">
        <motion.p {...fade()} className="hs-label">What Saathi does</motion.p>
        <motion.h2 {...fade(0.05)} className="mt-3 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight max-w-2xl">Built for Bharat — for every age, every dialect, every network.</motion.h2>
        <div className="mt-10 grid grid-cols-1 md:grid-cols-12 gap-5">
          {FEATURES.map((f, i) => (
            <motion.div key={f.title} {...fade(i * 0.05)} className={`hs-card hs-card-hover p-6 sm:p-8 ${f.span}`}>
              <f.icon className="h-7 w-7" style={{ color: f.accent || "#35D6E8" }} />
              <h3 className="mt-5 text-xl font-bold">{f.title}</h3>
              <p className="mt-2 text-[#98A6BA] leading-relaxed">{f.body}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section id="how" className="mx-auto max-w-7xl px-4 sm:px-8 py-16">
        <motion.p {...fade()} className="hs-label">How it works</motion.p>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <motion.div key={s.n} {...fade(i * 0.06)} className="relative border-l border-[#35D6E8]/20 pl-6 py-2">
              <span className="font-display text-4xl font-extrabold text-[#35D6E8]/30">{s.n}</span>
              <h3 className="mt-3 text-lg font-bold">{s.t}</h3>
              <p className="mt-2 text-[#98A6BA] leading-relaxed">{s.d}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section id="schemes" className="mx-auto max-w-7xl px-4 sm:px-8 py-16">
        <div className="hs-card grid gap-8 overflow-hidden p-6 sm:p-10 lg:grid-cols-2">
          <div>
            <p className="hs-label">Government healthcare</p>
            <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight">Ayushman Bharat, Jan Aushadhi & more — explained simply.</h2>
            <p className="mt-4 text-[#98A6BA] leading-relaxed">Understand schemes in Hindi, get preliminary eligibility guidance, and go straight to the official portals to verify. We never claim eligibility on your behalf.</p>
            <Link to="/schemes" className="hs-btn-primary mt-6" data-testid="landing-schemes-cta">Explore schemes <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="grid gap-3">
            {[[Landmark, "Ayushman Bharat PM-JAY", "Up to ₹5 lakh cover per family / year"], [Pill, "PM Jan Aushadhi Kendras", "Affordable generic medicines"], [Hospital, "Government hospitals near you", "From open map data, with directions"]].map(([I, t, d]) => (
              <div key={t} className="flex items-center gap-4 rounded-2xl bg-[#0D1422] p-4">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#36CFA7]/15 text-[#36CFA7]"><I className="h-5 w-5" /></span>
                <div><p className="font-semibold">{t}</p><p className="text-sm text-[#98A6BA]">{d}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="privacy" className="mx-auto max-w-7xl px-4 sm:px-8 py-16">
        <div className="grid gap-5 md:grid-cols-3">
          {[[Lock, "Encrypted health data", "Allergies, history, medicines and contacts are encrypted at rest."], [ShieldCheck, "Your consent, your control", "Choose what's saved. Download or delete everything anytime."], [Languages, "Honest AI", "Clear uncertainty, no diagnosis, no invented doses — and a doctor is always recommended."]].map(([I, t, d], i) => (
            <motion.div key={t} {...fade(i * 0.05)} className="hs-card p-6">
              <I className="h-6 w-6 text-[#36CFA7]" />
              <h3 className="mt-4 text-lg font-bold">{t}</h3>
              <p className="mt-2 text-[#98A6BA] leading-relaxed">{d}</p>
            </motion.div>
          ))}
        </div>
        <div className="mt-5 hs-card p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3"><MessageCircle className="h-6 w-6 text-[#36C98F]" /><p className="text-[#98A6BA]">WhatsApp companion — architecture ready, available as a <span className="text-[#FBBF24] font-semibold">demo simulator</span> today.</p></div>
          <Link to="/whatsapp" className="hs-btn-ghost" data-testid="landing-whatsapp-link">See WhatsApp demo</Link>
        </div>
      </section>

      <footer className="border-t border-white/5 mt-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 py-10 flex flex-col md:flex-row justify-between gap-6 text-sm text-[#98A6BA]">
          <div><Logo /><p className="mt-3 max-w-md">HealthSaathi gives preliminary guidance only. It does not replace a qualified doctor. In an emergency, call 112.</p></div>
          <div className="flex flex-wrap gap-3">
            {[["112", "Emergency"], ["108", "Ambulance"], ["14416", "Tele-MANAS"], ["14555", "PM-JAY"]].map(([n, l]) => (
              <a key={n} href={`tel:${n}`} className="rounded-2xl border border-white/10 px-4 py-2 hover:border-[#35D6E8]/40 transition-colors"><span className="font-bold text-white">{n}</span> · {l}</a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
