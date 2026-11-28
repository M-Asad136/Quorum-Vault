import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import VaultDial from "./VaultDial";
import { BOARD } from "./ProcessExplainer";

// Seat positions around the dial (percent of the square stage).
const SEATS = [
  { x: 50, y: 7 },
  { x: 85, y: 33 },
  { x: 74, y: 88 },
  { x: 26, y: 88 },
  { x: 15, y: 33 },
];
const ORDER = [1, 3, 4]; // seats 2, 4, 5 arrive

/** Looping preview of a real unlock: three of five members slot their
 *  shares into the dial, then the lock opens. */
export default function HeroVault() {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState(reduce ? 4 : 0);

  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => setPhase((p) => (p + 1) % 6), phase === 4 ? 2400 : phase === 5 ? 700 : 1150);
    return () => clearTimeout(t);
  }, [phase, reduce]);

  const filled = Math.min(phase, 3);
  const status = phase >= 4 && phase < 5 ? "complete" : phase === 3 ? "combining" : "open";

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[460px]" style={{ containerType: "inline-size" }} aria-hidden>
      <div className="grid-paper absolute inset-[8%] rounded-full opacity-60 [mask-image:radial-gradient(circle,black_40%,transparent_72%)]" />
      <div className="absolute inset-0 grid place-items-center">
        <VaultDial k={3} filled={phase === 5 ? 0 : filled} status={phase === 5 ? "open" : status} size={230} label="threshold 3 of 5" />
      </div>
      {BOARD.map((name, i) => {
        const pos = ORDER.indexOf(i);
        const inserted = pos !== -1 && pos < filled && phase !== 5;
        const s = SEATS[i];
        return (
          <motion.div
            key={name}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${s.x}%`, top: `${s.y}%` }}
            initial={false}
            animate={{
              x: inserted ? `${50 - s.x}cqw` : "0cqw",
              y: inserted ? `${50 - s.y}cqw` : "0cqw",
              scale: inserted ? 0.6 : 1,
              opacity: inserted ? 0 : 1,
            }}
            transition={{ type: "spring", stiffness: 90, damping: 16 }}
          >
            <div className={`rounded-[10px] border px-2 py-1.5 shadow-panel sm:px-3 sm:py-2 ${pos !== -1 ? "border-accent/60 bg-raised" : "border-line bg-raised"}`}>
              <div className="text-[11px] font-medium whitespace-nowrap text-ink sm:text-xs">
                <span className="sm:hidden">{name.split(" ")[0]}</span>
                <span className="hidden sm:inline">{name}</span>
              </div>
              <div className="font-mono text-[11px] text-muted">share {i + 1}</div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
