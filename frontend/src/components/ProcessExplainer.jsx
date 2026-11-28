import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  KeyIcon,
  LockSimpleIcon,
  LockSimpleOpenIcon,
  PauseIcon,
  PlayIcon,
} from "@phosphor-icons/react";
import { Scramble, randomHex } from "./Scramble";
import { Tip } from "./Tip";

export const BOARD = ["Ayesha Siddiqui", "Bilal Qureshi", "Hamza Rauf", "Mehwish Akram", "Usman Tariq"];

const STEPS = [
  {
    title: "Generate the master key",
    body: "The server asks the operating system's CSPRNG for 32 random bytes. This AES-256 key will encrypt the vault.",
    real: "Crypto.Random.get_random_bytes(32)",
  },
  {
    title: "Hide it in a polynomial",
    body: "The key becomes the constant term of a random degree-2 polynomial. Only f(0) matters; the other coefficients are throwaway randomness.",
    real: "f(x) = s + a1·x + a2·x² over GF(2^128)",
  },
  {
    title: "Hand each member one point",
    body: "Each of the five board members receives f(1) through f(5). The polynomial and the key are then wiped from memory.",
    real: "Shamir.split(3, 5, key_half)",
  },
  {
    title: "Two shares are not enough",
    body: "Through two points you can draw a parabola that hits any value on the y-axis. Every secret is equally likely, so two members learn nothing.",
    real: "Information-theoretic secrecy below threshold",
  },
  {
    title: "Three shares fix the curve",
    body: "A third point leaves exactly one parabola. Lagrange interpolation evaluates it at x = 0 and the key is back.",
    real: "Shamir.combine([share2, share4, share5])",
  },
  {
    title: "Unlock the vault",
    body: "The rebuilt key decrypts the vault with AES-256-GCM. The tag check proves the key is right; a wrong key fails loudly instead of returning garbage.",
    real: "AES.new(key, MODE_GCM).decrypt_and_verify(...)",
  },
];

const STEP_MS = 7200;

// Plot geometry. The illustration uses real numbers so the curve is visible;
// the vault itself works in a finite field where there is no smooth curve.
const X0 = 56, X1 = 612, Y0 = 352, YT = 34, XMAX = 5.6, YMAX = 80;
const sx = (x) => X0 + (x * (X1 - X0)) / XMAX;
const sy = (y) => Y0 - (y * (Y0 - YT)) / YMAX;
const poly = (c) => (x) => c[0] + c[1] * x + c[2] * x * x;
const path = (f) => {
  const pts = [];
  for (let i = 0; i <= 56; i++) {
    const x = (i / 56) * XMAX;
    pts.push(`${sx(x).toFixed(1)},${sy(f(x)).toFixed(1)}`);
  }
  return `M${pts.join(" L")}`;
};
const TRUE = [42, 13, -2];
const altCoeffs = (c) => {
  const a2 = (c - 58) / 8;
  return [c, (60 - c - 4 * a2) / 2, a2];
};
const ALTS = [6, 24, 42, 58, 76].map(altCoeffs);
const TRUE_PATH = path(poly(TRUE));
const POINTS = [1, 2, 3, 4, 5].map((x) => ({ x, y: poly(TRUE)(x) }));
const TWO = [2, 4];
const THREE = [2, 4, 5];

export default function ProcessExplainer() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const ref = useRef(null);
  const inView = useInView(ref, { amount: 0.35 });
  const reduce = useReducedMotion();
  const running = playing && inView && !reduce;

  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setStep((s) => (s + 1) % STEPS.length), STEP_MS);
    return () => clearTimeout(t);
  }, [running, step]);

  const go = (s) => setStep((s + STEPS.length) % STEPS.length);

  return (
    <div ref={ref} className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12" data-tour="explainer">
      <ol className="grid content-start gap-1.5" aria-label="Steps">
        {STEPS.map((s, i) => {
          const active = i === step;
          return (
            <li key={s.title}>
              <button
                onClick={() => setStep(i)}
                aria-current={active ? "step" : undefined}
                className={`relative w-full overflow-hidden rounded-2xl px-4 py-3.5 text-left transition-colors ${active ? "bg-surface shadow-panel ring-1 ring-line" : "hover:bg-surface/60"}`}
              >
                <span className="flex items-baseline gap-3">
                  <span className={`font-mono text-xs ${active ? "text-accent-text" : "text-faint"}`}>{String(i + 1).padStart(2, "0")}</span>
                  <span className={`text-[15px] font-medium ${active ? "text-ink" : "text-muted"}`}>{s.title}</span>
                </span>
                <AnimatePresence initial={false}>
                  {active && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
                      <p className="mt-2 pl-8 text-sm leading-relaxed text-muted">{s.body}</p>
                      <code className="mt-2 ml-8 inline-block rounded-md bg-bg px-2 py-1 font-mono text-[11.5px] text-ink">{s.real}</code>
                    </motion.div>
                  )}
                </AnimatePresence>
                {active && running && (
                  <motion.span
                    key={`bar-${step}`}
                    className="absolute bottom-0 left-0 h-[2px] w-full origin-left bg-accent"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: STEP_MS / 1000, ease: "linear" }}
                  />
                )}
              </button>
            </li>
          );
        })}
        <li className="mt-3 flex items-center gap-2 pl-1">
          <button onClick={() => go(step - 1)} className="grid size-9 place-items-center rounded-full border border-line-strong text-ink hover:border-ink/40" aria-label="Previous step">
            <ArrowLeftIcon size={16} />
          </button>
          <button onClick={() => setPlaying((p) => !p)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-sm text-ink hover:border-ink/40">
            {playing ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
            {playing ? "Pause" : "Play"}
          </button>
          <button onClick={() => go(step + 1)} className="grid size-9 place-items-center rounded-full border border-line-strong text-ink hover:border-ink/40" aria-label="Next step">
            <ArrowRightIcon size={16} />
          </button>
        </li>
      </ol>

      <Stage step={step} />
    </div>
  );
}

function Stage({ step }) {
  const keyHex = useMemo(() => randomHex(32), []);
  const graphOpacity = step === 0 ? 0 : step === 5 ? 0.12 : 1;

  return (
    <div className="panel relative overflow-hidden">
      <div className="relative aspect-[640/400] w-full">
        <motion.svg viewBox="0 0 640 400" className="absolute inset-0 h-full w-full" animate={{ opacity: graphOpacity }} transition={{ duration: 0.5 }} role="img" aria-label="Polynomial illustration">
          <Graph step={step} />
        </motion.svg>
        <AnimatePresence mode="wait">
          {step === 0 && <KeyPanel key="key" hex={keyHex} />}
          {step === 5 && <DecryptPanel key="dec" hex={keyHex} />}
        </AnimatePresence>
      </div>
      <Members step={step} />
      <p className="border-t border-line px-5 py-3 text-xs text-faint">
        The curve uses small real numbers so it can be drawn. The vault does the same algebra in the finite field{" "}
        <Tip term="GF(2^128)">A finite field with 2^128 elements. Its arithmetic wraps around, so a share reveals no geometric hints such as "the curve must go up". PyCryptodome implements it.</Tip>, on two 16-byte halves of the key.
      </p>
    </div>
  );
}

const ease = [0.16, 1, 0.3, 1];

function Graph({ step }) {
  const reduce = useReducedMotion();
  const showTrue = step === 1 || step === 2 || step === 5;
  const ticks = [1, 2, 3, 4, 5];
  return (
    <g>
      <defs>
        <clipPath id="plot">
          <rect x={X0} y={YT - 6} width={X1 - X0 + 10} height={Y0 - YT + 6} />
        </clipPath>
      </defs>
      {[20, 40, 60, 80].map((y) => (
        <line key={y} x1={X0} x2={X1} y1={sy(y)} y2={sy(y)} stroke="var(--line)" strokeWidth="1" />
      ))}
      <line x1={X0} x2={X1} y1={Y0} y2={Y0} stroke="var(--line-strong)" strokeWidth="1.5" />
      <line x1={X0} x2={X0} y1={YT - 6} y2={Y0} stroke="var(--line-strong)" strokeWidth="1.5" />
      {ticks.map((x) => (
        <text key={x} x={sx(x)} y={Y0 + 22} textAnchor="middle" className="fill-faint font-mono text-[12px]">
          x={x}
        </text>
      ))}
      {[20, 40, 60, 80].map((y) => (
        <text key={y} x={X0 - 10} y={sy(y) + 4} textAnchor="end" className="fill-faint font-mono text-[11px]">
          {y}
        </text>
      ))}

      <g clipPath="url(#plot)">
        {ALTS.map((c, i) => {
          const morph = step >= 4;
          return (
            <motion.path
              key={i}
              fill="none"
              strokeWidth={morph ? 3 : 2}
              strokeLinecap="round"
              initial={false}
              animate={{
                d: morph ? TRUE_PATH : path(poly(c)),
                opacity: step === 3 || step === 4 ? 1 : 0,
                pathLength: step >= 3 ? 1 : 0,
                stroke: morph ? "var(--accent)" : "var(--faint)",
              }}
              strokeDasharray={morph ? "0" : "5 5"}
              transition={{
                d: { duration: reduce ? 0 : 1.2, ease, delay: morph ? 0.5 : 0 },
                pathLength: { duration: reduce ? 0 : 1.1, delay: step === 3 ? 0.4 + i * 0.25 : 0, ease },
                opacity: { duration: 0.4 },
                stroke: { duration: 0.6, delay: morph ? 0.9 : 0 },
              }}
            />
          );
        })}
        <motion.path
          d={TRUE_PATH}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="3"
          strokeLinecap="round"
          initial={false}
          animate={{ pathLength: showTrue ? 1 : 0, opacity: showTrue ? 1 : 0 }}
          transition={{ pathLength: { duration: reduce ? 0 : step === 1 ? 1.6 : 0.3, delay: step === 1 ? 0.5 : 0, ease }, opacity: { duration: 0.3 } }}
        />
      </g>

      {step === 3 &&
        ALTS.map((c, i) => (
          <motion.g key={`q${i}`} initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.9 + i * 0.25 }} style={{ originX: `${X0}px`, originY: `${sy(c[0])}px` }}>
            <circle cx={X0} cy={sy(c[0])} r="5" fill="var(--surface)" stroke="var(--faint)" strokeWidth="2" />
            <text x={X0 + 12} y={sy(c[0]) + 4} className="fill-muted font-mono text-[12px]">
              s = {c[0]}?
            </text>
          </motion.g>
        ))}

      {(step === 1 || step === 2 || step >= 4) && (
        <motion.g key={`s${step >= 4}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: step === 4 ? 1.8 : 0.1 }}>
          <motion.circle
            cx={X0}
            cy={sy(42)}
            r="8"
            fill="var(--accent)"
            initial={{ scale: 0.4 }}
            animate={{ scale: step === 4 ? [1, 1.5, 1] : 1 }}
            transition={{ duration: 0.9, repeat: step === 4 && !reduce ? 2 : 0, delay: step === 4 ? 1.9 : 0 }}
            style={{ originX: `${X0}px`, originY: `${sy(42)}px` }}
          />
          <rect x={X0 + 14} y={sy(42) + 12} width={step === 4 ? 196 : 150} height="26" rx="6" fill="var(--raised)" stroke="var(--line)" />
          <text x={X0 + 24} y={sy(42) + 30} className="fill-ink font-mono text-[12.5px]">
            {step === 4 ? "Lagrange: f(0) = 42 = key" : "secret s = f(0) = 42"}
          </text>
        </motion.g>
      )}

      {step === 1 && (
        <motion.g initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.6 }}>
          <rect x={X1 - 222} y={YT + 4} width="222" height="30" rx="7" fill="var(--raised)" stroke="var(--line)" />
          <text x={X1 - 210} y={YT + 24} className="fill-ink font-mono text-[13px]">
            f(x) = 42 + 13x - 2x²
          </text>
        </motion.g>
      )}

      {POINTS.map((p, i) => {
        const visible = step === 2 || step === 3 || step === 4;
        const strong = step === 2 || (step === 3 && TWO.includes(p.x)) || (step === 4 && THREE.includes(p.x));
        return (
          <motion.g
            key={p.x}
            initial={false}
            animate={{ opacity: visible ? (strong ? 1 : 0.18) : 0, scale: visible ? 1 : 0.3 }}
            transition={{ delay: step === 2 ? 0.3 + i * 0.35 : step === 4 && p.x === 5 ? 0.2 : 0, type: "spring", stiffness: 260, damping: 18 }}
            style={{ originX: `${sx(p.x)}px`, originY: `${sy(p.y)}px` }}
          >
            <line x1={sx(p.x)} x2={sx(p.x)} y1={sy(p.y) + 9} y2={Y0} stroke="var(--line-strong)" strokeDasharray="3 4" />
            <circle cx={sx(p.x)} cy={sy(p.y)} r="7.5" fill="var(--raised)" stroke="var(--ink)" strokeWidth="2.5" />
            <text x={sx(p.x)} y={sy(p.y) - 16} textAnchor="middle" className="fill-ink font-mono text-[12px]">
              ({p.x}, {p.y})
            </text>
          </motion.g>
        );
      })}
    </g>
  );
}

function Members({ step }) {
  return (
    <div className="grid grid-cols-5 gap-1.5 border-t border-line px-3 py-3 sm:gap-2 sm:px-5">
      {BOARD.map((name, i) => {
        const x = i + 1;
        const has = step >= 2;
        const selected = (step === 3 && TWO.includes(x)) || ((step === 4 || step === 5) && THREE.includes(x));
        const dim = (step === 3 || step === 4 || step === 5) && !selected;
        return (
          <motion.div
            key={name}
            initial={false}
            animate={{ opacity: dim ? 0.4 : 1, y: selected ? -3 : 0 }}
            className={`min-w-0 rounded-[10px] border px-2 py-2 text-center transition-colors ${selected ? "border-accent bg-accent-soft" : "border-line bg-raised"}`}
          >
            <div className="truncate text-[11.5px] font-medium text-ink sm:text-xs">{name.split(" ")[0]}</div>
            <motion.div
              className="font-mono text-[10.5px] text-muted sm:text-[11px]"
              initial={false}
              animate={{ opacity: has ? 1 : 0.35 }}
              transition={{ delay: step === 2 ? 0.3 + i * 0.35 : 0 }}
            >
              {has ? `share ${x}` : "no share"}
            </motion.div>
          </motion.div>
        );
      })}
    </div>
  );
}

function KeyPanel({ hex }) {
  const rows = [0, 1, 2, 3].map((r) => hex.slice(r * 16, r * 16 + 16).match(/../g));
  return (
    <motion.div className="absolute inset-0 grid place-items-center bg-surface p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="grid gap-4">
        <div className="flex items-center gap-2 text-sm text-muted">
          <KeyIcon size={18} className="text-accent-text" /> master key, 32 bytes from the OS CSPRNG
        </div>
        <div className="grid gap-1.5">
          {rows.map((bytes, r) => (
            <div key={r} className="grid grid-cols-8 gap-1.5">
              {bytes.map((b, c) => (
                <motion.span
                  key={c}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 + (r * 8 + c) * 0.025 }}
                  className="rounded-md border border-line bg-raised px-1.5 py-1 text-center font-mono text-[13px] text-ink sm:px-2.5 sm:text-[15px]"
                >
                  <Scramble text={b} charset="hex" duration={700} startDelay={300 + (r * 8 + c) * 30} />
                </motion.span>
              ))}
            </div>
          ))}
        </div>
        <p className="text-xs text-faint">For the drawing on the next steps we pretend this key is the number 42.</p>
      </div>
    </motion.div>
  );
}

function DecryptPanel({ hex }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOpen(true), 2300);
    return () => clearTimeout(t);
  }, []);
  const plaintext = "Release escrow tranche B to the audit committee.";
  return (
    <motion.div className="absolute inset-0 grid place-items-center p-5 sm:p-8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="grid w-full max-w-[460px] gap-4">
        <div className="flex items-center justify-center gap-2">
          {[2, 4, 5].map((x, i) => (
            <motion.span
              key={x}
              initial={{ x: (i - 1) * 60, opacity: 0 }}
              animate={{ x: 0, opacity: [0, 1, 1, 0] }}
              transition={{ duration: 1.2, times: [0, 0.2, 0.7, 1], delay: i * 0.12 }}
              className="absolute rounded-full border border-accent bg-accent-soft px-3 py-1 font-mono text-xs text-ink"
            >
              share {x}
            </motion.span>
          ))}
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.1 }} className="rounded-[10px] border border-line bg-raised px-3 py-2 text-center font-mono text-[11px] leading-relaxed text-ink sm:text-xs">
            <span className="text-faint">key </span>
            <Scramble text={hex.slice(0, 32)} charset="hex" duration={700} startDelay={1100} />
          </motion.div>
        </div>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.6 }} className="panel grid gap-3 p-4">
          <div className="flex items-center justify-between text-xs text-faint">
            <span>AES-256-GCM</span>
            <motion.span animate={{ rotate: open ? [0, -12, 0] : 0 }} className={open ? "text-ok" : "text-muted"}>
              {open ? <LockSimpleOpenIcon size={22} weight="bold" /> : <LockSimpleIcon size={22} weight="bold" />}
            </motion.span>
          </div>
          <div className="min-h-[3.2em] font-mono text-[13px] leading-relaxed text-ink">
            <Scramble text={plaintext} duration={1100} startDelay={2300} />
          </div>
          <div className={`text-xs font-medium ${open ? "text-ok" : "text-faint"}`}>{open ? "Tag verified. Key is authentic." : "Verifying tag..."}</div>
        </motion.div>
      </div>
    </motion.div>
  );
}
