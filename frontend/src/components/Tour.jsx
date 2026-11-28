import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeftIcon, ArrowRightIcon, XIcon } from "@phosphor-icons/react";

const TourCtx = createContext(null);

export function TourProvider({ children }) {
  const [pageSteps, setPageSteps] = useState({ key: null, steps: [] });
  const [active, setActive] = useState(false);
  const [i, setI] = useState(0);

  const start = useCallback(() => {
    setI(0);
    setActive(true);
  }, []);
  const stop = useCallback(() => {
    setActive(false);
    try {
      if (pageSteps.key) localStorage.setItem(`qv-tour-${pageSteps.key}`, "1");
    } catch {
      /* ignore */
    }
  }, [pageSteps.key]);

  return (
    <TourCtx.Provider value={{ setPageSteps, start, stop, active, hasSteps: pageSteps.steps.length > 0 }}>
      {children}
      {active && pageSteps.steps.length > 0 && (
        <TourOverlay steps={pageSteps.steps} index={Math.min(i, pageSteps.steps.length - 1)} setIndex={setI} onClose={stop} />
      )}
    </TourCtx.Provider>
  );
}

export const useTour = () => useContext(TourCtx);

/** Register this page's walkthrough. Starts automatically on the first visit. */
export function usePageTour(key, steps, autoStart = true) {
  const tour = useTour();
  const stepsRef = useRef(steps);
  useEffect(() => {
    tour.setPageSteps({ key, steps: stepsRef.current });
    let seen = true;
    try {
      seen = localStorage.getItem(`qv-tour-${key}`) === "1";
    } catch {
      /* ignore */
    }
    let t;
    if (autoStart && !seen) t = setTimeout(() => tour.start(), 900);
    return () => {
      clearTimeout(t);
      tour.setPageSteps({ key: null, steps: [] });
      tour.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

function TourOverlay({ steps, index, setIndex, onClose }) {
  const step = steps[index];
  const [rect, setRect] = useState(null);

  useLayoutEffect(() => {
    const el = document.querySelector(step.target);
    if (!el) {
      setRect(null);
      return;
    }
    const tall = el.getBoundingClientRect().height > window.innerHeight * 0.6;
    el.scrollIntoView({ block: tall ? "start" : "center", behavior: "smooth" });
    const measure = () => {
      const r = el.getBoundingClientRect();
      setRect({ top: r.top + window.scrollY, left: r.left + window.scrollX, width: r.width, height: r.height });
    };
    const t = setTimeout(measure, 380);
    measure();
    window.addEventListener("resize", measure);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", measure);
    };
  }, [step.target]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" && index < steps.length - 1) setIndex(index + 1);
      if (e.key === "ArrowLeft" && index > 0) setIndex(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, steps.length, onClose, setIndex]);

  const pad = 8;

  return (
    <div className="absolute inset-x-0 top-0 z-[70]" style={{ height: document.documentElement.scrollHeight }} aria-live="polite">
      <div className="absolute inset-0" onClick={onClose} />
      {rect && (
        <motion.div
          className="pointer-events-none absolute rounded-2xl ring-2 ring-accent"
          initial={false}
          animate={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
          transition={{ type: "spring", stiffness: 260, damping: 30 }}
          style={{ boxShadow: "0 0 0 9999px rgb(10 10 12 / 0.55)" }}
        />
      )}
      {!rect && <div className="absolute inset-0 bg-[rgb(10_10_12/0.55)]" />}
      <AnimatePresence mode="wait">
        <motion.div
          key={index}
          role="dialog"
          aria-label={step.title}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed right-4 bottom-4 left-4 rounded-2xl border border-line bg-raised p-5 shadow-panel sm:right-6 sm:bottom-6 sm:left-auto sm:w-[360px]"
        >
          <div className="mb-1 flex items-start justify-between gap-3">
            <h3 className="text-base font-semibold text-ink">{step.title}</h3>
            <button onClick={onClose} aria-label="Close guide" className="rounded-full p-1 text-faint hover:text-ink">
              <XIcon size={16} />
            </button>
          </div>
          <p className="text-sm leading-relaxed text-muted">{step.body}</p>
          <div className="mt-4 flex items-center justify-between">
            <span className="font-mono text-xs text-faint">
              {index + 1}/{steps.length}
            </span>
            <div className="flex gap-2">
              {index > 0 && (
                <button onClick={() => setIndex(index - 1)} className="inline-flex h-8 items-center gap-1 rounded-full border border-line-strong px-3 text-sm text-ink">
                  <ArrowLeftIcon size={14} /> Back
                </button>
              )}
              {index < steps.length - 1 ? (
                <button onClick={() => setIndex(index + 1)} className="inline-flex h-8 items-center gap-1 rounded-full bg-accent px-3.5 text-sm font-medium text-accent-ink">
                  Next <ArrowRightIcon size={14} />
                </button>
              ) : (
                <button onClick={onClose} className="inline-flex h-8 items-center rounded-full bg-accent px-3.5 text-sm font-medium text-accent-ink">
                  Done
                </button>
              )}
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
