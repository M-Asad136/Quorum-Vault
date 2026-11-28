import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { CompassIcon, ListIcon, MoonIcon, SunIcon, VaultIcon, XIcon } from "@phosphor-icons/react";
import { useTour } from "./Tour";

const links = [
  { to: "/", label: "How it works", end: true },
  { to: "/vaults", label: "Vaults" },
  { to: "/lab", label: "Attack lab" },
  { to: "/tradeoffs", label: "Trade-offs" },
  { to: "/security", label: "Security model" },
];

function ThemeToggle() {
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute("data-theme") || "light");
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("qv-theme", theme);
    } catch {
      /* ignore */
    }
  }, [theme]);
  return (
    <button
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      className="grid size-9 place-items-center rounded-full text-muted hover:bg-raised hover:text-ink"
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
    >
      {theme === "dark" ? <SunIcon size={18} /> : <MoonIcon size={18} />}
    </button>
  );
}

export default function Shell() {
  const tour = useTour();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [loc.pathname]);

  return (
    <div className="min-h-[100dvh]">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-6 px-4 md:px-8">
          <Link to="/" className="flex items-center gap-2.5 font-semibold tracking-tight text-ink">
            <span className="grid size-8 place-items-center rounded-[10px] bg-accent text-accent-ink">
              <VaultIcon size={18} weight="bold" />
            </span>
            Quorum Vault
          </Link>
          <nav className="hidden flex-1 items-center gap-1 lg:flex" aria-label="Main">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  `rounded-full px-3 py-1.5 text-sm transition-colors ${isActive ? "bg-raised text-ink shadow-panel" : "text-muted hover:text-ink"}`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            {tour.hasSteps && (
              <button
                onClick={tour.start}
                className="hidden h-9 items-center gap-1.5 rounded-full px-3 text-sm text-muted hover:bg-raised hover:text-ink sm:inline-flex"
              >
                <CompassIcon size={18} /> Guide
              </button>
            )}
            <ThemeToggle />
            <button className="grid size-9 place-items-center rounded-full text-muted hover:text-ink lg:hidden" onClick={() => setOpen((v) => !v)} aria-label="Menu" aria-expanded={open}>
              {open ? <XIcon size={20} /> : <ListIcon size={20} />}
            </button>
          </div>
        </div>
        <AnimatePresence>
          {open && (
            <motion.nav
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="grid gap-1 border-t border-line px-4 py-3 lg:hidden"
              aria-label="Mobile"
            >
              {links.map((l) => (
                <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `rounded-[10px] px-3 py-2.5 text-sm ${isActive ? "bg-raised text-ink" : "text-muted"}`}>
                  {l.label}
                </NavLink>
              ))}
              {tour.hasSteps && (
                <button onClick={tour.start} className="flex items-center gap-2 rounded-[10px] px-3 py-2.5 text-left text-sm text-muted">
                  <CompassIcon size={16} /> Start guide for this page
                </button>
              )}
            </motion.nav>
          )}
        </AnimatePresence>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="mt-24 border-t border-line">
        <div className="mx-auto grid max-w-[1280px] gap-6 px-4 py-10 text-sm text-muted md:grid-cols-[2fr_1fr] md:px-8">
          <div className="grid gap-2">
            <span className="font-medium text-ink">Quorum Vault</span>
            <p className="max-w-[60ch]">
              Shamir's Secret Sharing (k-out-of-n) term project for CS-3002 Information Security, FAST-NUCES Islamabad. Built with PyCryptodome, FastAPI and React.
            </p>
          </div>
          <div className="grid gap-1 md:justify-self-end">
            <span className="text-faint">Team</span>
            <span className="font-mono text-ink">24i-2122, 24i-2120, 24i-2089</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
