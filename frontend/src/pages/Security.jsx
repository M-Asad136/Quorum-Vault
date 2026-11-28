import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { DatabaseIcon, DesktopIcon, HardDrivesIcon, PauseIcon, PlayIcon } from "@phosphor-icons/react";
import { Reveal } from "../components/ui";
import { Tip } from "../components/Tip";
import { usePageTour } from "../components/Tour";

const TOUR = [
  { target: '[data-tour="flow"]', title: "Data flow", body: "Follow a vault from creation to unlock. Each message shows whether it carries plaintext, a key, shares or ciphertext." },
  { target: '[data-tour="threats"]', title: "Threat model", body: "Who we defend against, what we assume, and what is explicitly out of scope." },
  { target: '[data-tour="lifecycle"]', title: "Key lifecycle", body: "Generation, distribution, storage, use, rotation and destruction of the master key." },
];

const LANES = [
  { id: "client", label: "Member browser", icon: DesktopIcon },
  { id: "server", label: "API server", icon: HardDrivesIcon },
  { id: "db", label: "SQLite at rest", icon: DatabaseIcon },
];
const COL = { client: 0, server: 1, db: 2 };

const FLOW = [
  { from: "client", to: "server", data: "plaintext", label: "POST /api/vaults (secret, members, k) over TLS" },
  { from: "server", to: "server", data: "key", label: "get_random_bytes(32), AES-256-GCM seal" },
  { from: "server", to: "server", data: "shares", label: "Shamir.split(3, 5), HMAC tag per share, wipe key" },
  { from: "server", to: "db", data: "ciphertext", label: "store ciphertext, nonce, tag, share tags" },
  { from: "server", to: "client", data: "shares", label: "5 shares returned once, never stored" },
  { from: "client", to: "server", data: "shares", label: "ceremony: members submit shares (WebSocket broadcast)" },
  { from: "server", to: "server", data: "key", label: "verify tags, combine, decrypt_and_verify, wipe" },
  { from: "server", to: "client", data: "plaintext", label: "plaintext to participant tokens only, then wiped" },
];

const DATA_STYLE = {
  plaintext: "bg-bad-soft text-bad border-bad/30",
  key: "bg-accent-soft text-ink border-accent/60",
  shares: "bg-raised text-ink border-line-strong",
  ciphertext: "bg-ok-soft text-ok border-ok/30",
};

export default function Security() {
  usePageTour("security", TOUR);
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-12 md:px-8 md:py-16">
      <div className="mb-12 grid max-w-[65ch] gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">Security model</h1>
        <p className="leading-relaxed text-muted">What crosses each boundary, who we trust with what, and how the master key is born and destroyed.</p>
      </div>
      <FlowDiagram />
      <Threats />
      <Lifecycle />
    </div>
  );
}

function FlowDiagram() {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const ref = useRef(null);
  const inView = useInView(ref, { amount: 0.3 });
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!playing || !inView || reduce) return;
    const t = setTimeout(() => setI((x) => (x + 1) % FLOW.length), 2600);
    return () => clearTimeout(t);
  }, [i, playing, inView, reduce]);
  const step = FLOW[i];
  const a = COL[step.from], b = COL[step.to];
  const self = a === b;

  return (
    <section ref={ref} className="panel grid gap-6 p-6 md:p-8" data-tour="flow">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight text-ink">Data flow across trust boundaries</h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {Object.keys(DATA_STYLE).map((k) => (
            <span key={k} className={`rounded-full border px-2.5 py-0.5 ${DATA_STYLE[k]}`}>
              {k}
            </span>
          ))}
          <button onClick={() => setPlaying((p) => !p)} className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong px-3 text-sm text-ink">
            {playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />} {playing ? "Pause" : "Play"}
          </button>
        </div>
      </div>

      <div className="relative">
        <div className="grid grid-cols-3 gap-2 md:gap-6">
          {LANES.map((l, idx) => {
            const Icon = l.icon;
            const on = idx === a || idx === b;
            return (
              <div key={l.id} className={`grid justify-items-center gap-2 rounded-2xl border p-3 text-center transition-colors md:p-5 ${on ? "border-accent/60 bg-accent-soft" : "border-line bg-raised"}`}>
                <Icon size={24} className={on ? "text-accent-text" : "text-faint"} />
                <span className="text-xs font-medium text-ink md:text-sm">{l.label}</span>
                <span className="text-[10.5px] text-faint md:text-xs">{idx === 0 ? "holds one share" : idx === 1 ? "trusted during ceremony" : "honest but curious"}</span>
              </div>
            );
          })}
        </div>
        <div className="relative mt-4 h-16">
          <div className="absolute inset-x-[16.6%] top-1/2 h-px bg-line-strong" />
          <AnimatePresence mode="wait">
            <motion.div
              key={i}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
              initial={{ left: `${16.6 + a * 33.3}%`, opacity: 0, scale: 0.8 }}
              animate={{ left: `${16.6 + b * 33.3}%`, opacity: 1, scale: self ? [0.8, 1.12, 1] : 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 1.1, ease: [0.16, 1, 0.3, 1] }}
            >
              <span className={`rounded-full border px-3 py-1.5 font-mono text-xs whitespace-nowrap ${DATA_STYLE[step.data]}`}>{step.data}</span>
            </motion.div>
          </AnimatePresence>
        </div>
        <AnimatePresence mode="wait">
          <motion.p key={i} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-center font-mono text-sm text-ink">
            {i + 1}. {step.label}
          </motion.p>
        </AnimatePresence>
      </div>
      <div className="flex justify-center gap-1.5">
        {FLOW.map((_, idx) => (
          <button key={idx} onClick={() => setI(idx)} aria-label={`Show step ${idx + 1}`} className={`h-1.5 rounded-full transition-all ${idx === i ? "w-6 bg-accent" : "w-1.5 bg-line-strong"}`} />
        ))}
      </div>
    </section>
  );
}

function Threats() {
  const adversaries = [
    ["Thief with up to k - 1 shares", "Learns nothing. Shamir's scheme is information-theoretically secure below threshold."],
    ["Malicious member", "May submit a forged share. Caught by per-share HMAC tags; five failures lock the ceremony."],
    ["Database thief", "Gets AES-GCM ciphertext and HMAC tags. No key and no shares are ever stored."],
    ["Network observer", "Sees TLS only. HSTS is sent when served over HTTPS."],
    ["Online guesser", "Rate limited per IP, ceremony lockout, short window, and share checksums separate typos from attacks."],
    ["Timing attacker", "All secret comparisons use hmac.compare_digest. GCM has no padding oracle."],
  ];
  return (
    <section className="mt-16 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]" data-tour="threats">
      <Reveal className="grid content-start gap-5">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Adversaries we defend against</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {adversaries.map(([t, b]) => (
            <div key={t} className="rounded-2xl border border-line bg-raised p-5">
              <h3 className="text-sm font-semibold text-ink">{t}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{b}</p>
            </div>
          ))}
        </div>
      </Reveal>
      <Reveal delay={0.08} className="grid content-start gap-5">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Assumptions and limits</h2>
        <div className="panel grid gap-4 p-6 text-sm leading-relaxed text-muted">
          <p>
            <strong className="text-ink">Trusted dealer.</strong> The server sees the key while dealing and during each ceremony, for milliseconds. A{" "}
            <Tip term="malicious server">Defeating a fully malicious server needs verifiable secret sharing (Feldman or Pedersen) and client-side reconstruction or distributed key generation. Listed as future work.</Tip>{" "}
            is out of scope.
          </p>
          <p>
            <strong className="text-ink">Members keep shares offline.</strong> If k shares end up on one laptop, the threshold is gone. The app shows each share once to enforce this habit.
          </p>
          <p>
            <strong className="text-ink">Memory wiping is best effort.</strong> Key buffers are overwritten, but CPython may hold transient copies. A production build would use an HSM or a language with guaranteed zeroisation.
          </p>
          <p>
            <strong className="text-ink">Single process.</strong> Ceremonies live in one server's memory by design, so shares never touch shared storage.
          </p>
        </div>
      </Reveal>
    </section>
  );
}

function Lifecycle() {
  const stages = [
    ["Generate", "32 bytes from the OS CSPRNG via PyCryptodome get_random_bytes."],
    ["Distribute", "Split into n shares, each shown once to its holder. Server keeps an HMAC tag only."],
    ["Store", "Members hold shares offline. Server holds AES-256-GCM ciphertext bound by AAD to vault id, epoch, k and n."],
    ["Use", "k authenticated shares rebuild the key inside a time-boxed ceremony; it decrypts once and is overwritten."],
    ["Rotate and revoke", "k members approve a new member set. Fresh key, new epoch, new shares; every old share fails."],
  ];
  return (
    <section className="mt-16 grid gap-6" data-tour="lifecycle">
      <Reveal>
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Key lifecycle</h2>
      </Reveal>
      <ol className="grid gap-4 md:grid-cols-5">
        {stages.map(([t, b], i) => (
          <Reveal key={t} delay={i * 0.07}>
            <li className="relative h-full rounded-2xl border border-line bg-surface p-5">
              <span className="font-mono text-xs text-accent-text">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="mt-2 font-semibold text-ink">{t}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{b}</p>
            </li>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}
