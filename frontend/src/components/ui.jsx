import { motion, useReducedMotion } from "motion/react";
import { CircleNotchIcon, WarningIcon, CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { useState } from "react";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-[transform,background-color,border-color,color] duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50";
const variants = {
  primary: "bg-accent text-accent-ink hover:brightness-105 px-5 h-11",
  secondary: "border border-line-strong bg-raised text-ink hover:border-ink/40 px-5 h-11",
  ghost: "text-muted hover:text-ink hover:bg-raised px-3 h-9",
  small: "border border-line-strong bg-raised text-ink hover:border-ink/40 px-3.5 h-9",
};

export function Button({ variant = "primary", loading, children, className = "", ...props }) {
  return (
    <button className={`${base} ${variants[variant]} ${className}`} disabled={loading || props.disabled} {...props}>
      {loading && <CircleNotchIcon className="animate-spin" size={16} />}
      {children}
    </button>
  );
}

export function Field({ label, help, error, children, htmlFor }) {
  return (
    <div className="grid gap-2">
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {help && !error && <p className="text-xs text-faint">{help}</p>}
      {error && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-bad" role="alert">
          <WarningIcon size={14} /> {error}
        </p>
      )}
    </div>
  );
}

export const inputCls =
  "w-full rounded-[10px] border border-line-strong bg-raised px-3.5 py-2.5 text-sm text-ink placeholder:text-faint focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25";

export function Reveal({ children, delay = 0, className = "", y = 18 }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function ErrorNote({ error }) {
  if (!error) return null;
  return (
    <div className="flex items-start gap-2 rounded-[10px] border border-bad/30 bg-bad-soft px-3.5 py-3 text-sm text-bad" role="alert">
      <WarningIcon size={18} className="mt-0.5 shrink-0" />
      <span>{error.message || String(error)}</span>
    </div>
  );
}

export function CopyButton({ text, label = "Copy" }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="small"
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        } catch {
          /* clipboard blocked */
        }
      }}
    >
      {done ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
      {done ? "Copied" : label}
    </Button>
  );
}

export function Segmented({ value, onChange, options, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full border border-line-strong bg-raised p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            role="radio"
            aria-checked={active}
            type="button"
            onClick={() => onChange(o.value)}
            className={`relative h-8 rounded-full px-3.5 text-sm font-medium transition-colors ${active ? "text-accent-ink" : "text-muted hover:text-ink"}`}
          >
            {active && (
              <motion.span layoutId={`seg-${label}`} className="absolute inset-0 rounded-full bg-accent" transition={{ type: "spring", stiffness: 380, damping: 32 }} />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Stat({ label, value, mono = true }) {
  return (
    <div className="grid gap-1">
      <span className="text-xs text-faint">{label}</span>
      <span className={`text-base text-ink ${mono ? "font-mono" : "font-medium"}`}>{value}</span>
    </div>
  );
}

export function Skeleton({ className = "" }) {
  return <div className={`animate-pulse rounded-[10px] bg-line/70 ${className}`} />;
}
