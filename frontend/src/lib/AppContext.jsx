import { createContext, useCallback, useContext, useEffect, useState } from "react";

const Ctx = createContext(null);

export function AppProvider({ children }) {
  const [language, setLanguageState] = useState(() => localStorage.getItem("hs_lang") || "hinglish");
  const [emergency, setEmergency] = useState(null);
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [textScale, setTextScale] = useState(() => Number(localStorage.getItem("hs_scale") || 1));

  const setLanguage = (l) => { localStorage.setItem("hs_lang", l); setLanguageState(l); };
  const cycleScale = () => {
    const next = textScale >= 1.25 ? 1 : +(textScale + 0.125).toFixed(3);
    localStorage.setItem("hs_scale", String(next));
    setTextScale(next);
  };
  const openEmergency = useCallback((data) => setEmergency(data || {}), []);
  const closeEmergency = useCallback(() => setEmergency(null), []);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  useEffect(() => { document.documentElement.style.fontSize = `${16 * textScale}px`; }, [textScale]);

  return (
    <Ctx.Provider value={{ language, setLanguage, emergency, openEmergency, closeEmergency, online, textScale, cycleScale }}>
      {children}
    </Ctx.Provider>
  );
}

export const useApp = () => useContext(Ctx);
