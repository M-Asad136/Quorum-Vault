import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CheckIcon, CircleNotchIcon } from "@phosphor-icons/react";
import { Scramble } from "./Scramble";

/** Replays what the server just did when dealing a vault, step by step,
 *  using the real values the API returned (fingerprint, ciphertext, n, k). */
export default function DealSequence({ vault, onDone }) {
  const reduce = useReducedMotion();
  const steps = [
    { label: "Generated a 256-bit master key from the OS CSPRNG", detail: `fingerprint ${vault.key_fingerprint}` },
    { label: "Encrypted the contents with AES-256-GCM", detail: `${vault.ciphertext_bytes} bytes, nonce ${vault.nonce}` },
    { label: `Split the key into ${vault.n} shares, threshold ${vault.k}`, detail: "two GF(2^128) halves, Shamir.split" },
    { label: "Stored an HMAC tag per share, wiped the key", detail: "server now holds ciphertext and tags only" },
  ];
  const [i, setI] = useState(reduce ? steps.length : 0);

  useEffect(() => {
    if (i >= steps.length) {
      const t = setTimeout(onDone, reduce ? 0 : 500);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setI(i + 1), 750);
    return () => clearTimeout(t);
  }, [i, steps.length, onDone, reduce]);

  return (
    <div className="panel grid gap-5 p-6">
      <div className="grid gap-1">
        <h2 className="text-lg font-semibold text-ink">Dealing "{vault.name}"</h2>
        <p className="font-mono text-xs break-all text-faint">
          ciphertext <Scramble text={vault.ciphertext_preview} charset="hex" duration={1600} />
        </p>
      </div>
      <ol className="grid gap-3">
        {steps.map((s, idx) => {
          const state = idx < i ? "done" : idx === i ? "doing" : "todo";
          return (
            <motion.li key={s.label} initial={{ opacity: 0, x: -8 }} animate={{ opacity: state === "todo" ? 0.35 : 1, x: 0 }} transition={{ delay: idx * 0.05 }} className="flex items-start gap-3">
              <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${state === "done" ? "bg-ok text-raised" : "border border-line-strong text-muted"}`}>
                {state === "done" ? <CheckIcon size={14} weight="bold" /> : state === "doing" ? <CircleNotchIcon size={14} className="animate-spin" /> : null}
              </span>
              <span className="grid gap-0.5">
                <span className="text-sm text-ink">{s.label}</span>
                <span className="font-mono text-xs break-all text-faint">{s.detail}</span>
              </span>
            </motion.li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: vault.n }).map((_, idx) => (
          <motion.span
            key={idx}
            initial={{ opacity: 0, scale: 0.4, y: -10 }}
            animate={i >= 3 ? { opacity: 1, scale: 1, y: 0 } : {}}
            transition={{ delay: idx * 0.08, type: "spring", stiffness: 260, damping: 16 }}
            className="rounded-full border border-accent/60 bg-accent-soft px-3 py-1 font-mono text-xs text-ink"
          >
            share {idx + 1}
          </motion.span>
        ))}
      </div>
    </div>
  );
}
