import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";

const HEX = "0123456789abcdef";
const TEXT = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#%&*";

/** Text that decodes from noise into its final value. Used to show bytes
 *  settling (key generation) and ciphertext turning into plaintext. */
export function Scramble({ text, duration = 900, charset = "text", className = "", startDelay = 0, play = true }) {
  const reduce = useReducedMotion();
  const pool = charset === "hex" ? HEX : TEXT;
  const [out, setOut] = useState(reduce || !play ? text : noise(text, pool));

  useEffect(() => {
    if (reduce || !play) {
      setOut(text);
      return;
    }
    let raf;
    let start;
    const tick = (t) => {
      if (start === undefined) start = t + startDelay;
      const p = Math.max(0, (t - start) / duration);
      const settled = Math.floor(p * text.length);
      setOut(text.slice(0, settled) + noise(text.slice(settled), pool));
      if (p < 1) raf = setTimeout(() => tick(performance.now()), 45);
      else setOut(text);
    };
    setOut(noise(text, pool));
    raf = setTimeout(() => tick(performance.now()), 45);
    return () => clearTimeout(raf);
  }, [text, duration, pool, reduce, startDelay, play]);

  return <span className={className}>{out}</span>;
}

function noise(s, pool) {
  let r = "";
  for (const ch of s) r += ch === " " || ch === "\n" ? ch : pool[Math.floor(Math.random() * pool.length)];
  return r;
}

export function randomHex(bytes) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}
