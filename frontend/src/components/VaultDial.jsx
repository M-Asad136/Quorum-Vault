import { motion, useReducedMotion } from "motion/react";
import { LockSimpleIcon, LockSimpleOpenIcon, LockKeyIcon } from "@phosphor-icons/react";

const R = 92;
const C = 120;

function arc(i, k, gap = 0.06) {
  const span = (Math.PI * 2) / k;
  const a0 = -Math.PI / 2 + i * span + gap;
  const a1 = -Math.PI / 2 + (i + 1) * span - gap;
  const p = (a) => `${(C + R * Math.cos(a)).toFixed(2)} ${(C + R * Math.sin(a)).toFixed(2)}`;
  return `M ${p(a0)} A ${R} ${R} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`;
}

/** Ring with one segment per required share. Segments fill as authenticated
 *  shares arrive; the lock opens when the threshold is met. */
export default function VaultDial({ k, filled, status = "open", size = 240, label }) {
  const reduce = useReducedMotion();
  const done = status === "complete";
  const combining = status === "combining";
  const locked = status === "locked" || status === "expired" || status === "cancelled" || status === "failed";
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 240 240" className="h-full w-full" aria-hidden>
        <circle cx={C} cy={C} r={R + 18} fill="var(--raised)" stroke="var(--line)" />
        <circle cx={C} cy={C} r={R - 18} fill="var(--surface)" stroke="var(--line)" />
        {Array.from({ length: k }).map((_, i) => (
          <g key={i}>
            <path d={arc(i, k)} stroke="var(--line)" strokeWidth="14" fill="none" strokeLinecap="round" />
            <motion.path
              d={arc(i, k)}
              stroke={locked ? "var(--bad)" : "var(--accent)"}
              strokeWidth="14"
              fill="none"
              strokeLinecap="round"
              initial={false}
              animate={{ pathLength: i < filled ? 1 : 0, opacity: i < filled ? 1 : 0 }}
              transition={{ duration: reduce ? 0 : 0.7, ease: [0.16, 1, 0.3, 1] }}
            />
          </g>
        ))}
        {combining && !reduce && (
          <motion.circle
            cx={C}
            cy={C}
            r={R}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2"
            initial={{ opacity: 0.8, scale: 1 }}
            animate={{ opacity: 0, scale: 1.25 }}
            transition={{ duration: 0.9, repeat: Infinity }}
            style={{ originX: "120px", originY: "120px" }}
          />
        )}
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <div className="grid justify-items-center gap-1">
          <motion.div
            key={done ? "open" : combining ? "comb" : "closed"}
            initial={{ scale: 0.6, rotate: done ? -20 : 0, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 220, damping: 14 }}
            className={done ? "text-ok" : locked ? "text-bad" : "text-ink"}
          >
            {done ? <LockSimpleOpenIcon size={size / 6} weight="bold" /> : combining ? <LockKeyIcon size={size / 6} weight="bold" /> : <LockSimpleIcon size={size / 6} weight="bold" />}
          </motion.div>
          <span className="font-mono text-sm text-ink">
            {Math.min(filled, k)} / {k}
          </span>
          {label && <span className="text-[11px] text-faint">{label}</span>}
        </div>
      </div>
    </div>
  );
}
