import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";

export const PageHeader = ({ kicker, title, sub, children }) => (
  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between mb-8">
    <div>
      {kicker && <p className="hs-label">{kicker}</p>}
      <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight">{title}</h1>
      {sub && <p className="mt-2 max-w-2xl text-base text-[#98A6BA] leading-relaxed">{sub}</p>}
    </div>
    {children}
  </motion.div>
);

export const Tile = ({ to, icon: Icon, title, sub, accent = "#35D6E8", testId, className = "", children }) => (
  <motion.div whileTap={{ scale: 0.98 }} className={className}>
    <Link to={to} data-testid={testId} className="hs-card hs-card-hover group flex h-full flex-col p-5 sm:p-6">
      <span className="grid h-12 w-12 place-items-center rounded-2xl transition-transform group-hover:scale-105" style={{ background: `${accent}1f`, color: accent }}><Icon className="h-6 w-6" /></span>
      <h3 className="mt-4 text-lg font-bold">{title}</h3>
      {sub && <p className="mt-1 text-sm text-[#98A6BA] leading-relaxed">{sub}</p>}
      {children}
    </Link>
  </motion.div>
);

export const Notice = ({ children, tone = "info", testId }) => {
  const c = { info: "#35D6E8", warn: "#FF9F43", danger: "#FF4D5D", demo: "#FBBF24" }[tone];
  return (
    <div data-testid={testId} className="rounded-2xl px-4 py-3 text-sm leading-relaxed" style={{ background: `${c}12`, border: `1px solid ${c}40`, color: "#E6ECF5" }}>
      {children}
    </div>
  );
};

export const ListSkeleton = ({ n = 3 }) => (
  <div className="space-y-3">{Array.from({ length: n }).map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl bg-[#192436]" />)}</div>
);
