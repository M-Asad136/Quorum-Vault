import { useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { InfoIcon } from "@phosphor-icons/react";

/** Inline glossary term with an accessible explanatory tooltip. */
export function Tip({ term, children, className = "" }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className={`relative inline-flex items-baseline ${className}`} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-describedby={open ? id : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-baseline gap-1 border-b border-dashed border-accent-text/60 text-inherit hover:border-accent-text"
      >
        {term}
        <InfoIcon size={13} className="translate-y-[1px] text-accent-text" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.span
            id={id}
            role="tooltip"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.15 }}
            className="absolute bottom-full left-1/2 z-40 mb-2 w-64 -translate-x-1/2 rounded-[10px] border border-line bg-raised p-3 text-left text-xs font-normal leading-relaxed text-muted shadow-panel"
          >
            {children}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
