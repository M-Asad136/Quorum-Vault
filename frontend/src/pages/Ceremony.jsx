import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AnimatePresence, motion, useAnimate } from "motion/react";
import {
  ArrowsClockwiseIcon,
  CheckIcon,
  ClockIcon,
  KeyIcon,
  LinkIcon,
  LockSimpleOpenIcon,
  ProhibitIcon,
  UploadSimpleIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { api, tokens } from "../lib/api";
import { useCeremony, useNow } from "../lib/hooks";
import { Button, CopyButton, ErrorNote, inputCls, Skeleton, Stat } from "../components/ui";
import VaultDial from "../components/VaultDial";
import ShareReveal from "../components/ShareReveal";
import { Scramble } from "../components/Scramble";
import { Tip } from "../components/Tip";
import { usePageTour } from "../components/Tour";

const TOUR = [
  { target: '[data-tour="dial"]', title: "The threshold dial", body: "One segment per required share. It fills live for everyone in the room as authenticated shares arrive." },
  { target: '[data-tour="seats"]', title: "Seats", body: "Each member opens their seat and pastes or uploads their share file. Copy the room link to let members join from their own devices." },
  { target: '[data-tour="log"]', title: "Live log", body: "Accepted and rejected shares appear here with the reason. Five rejections lock the ceremony and discard everything submitted." },
];

const REASONS = {
  format: "Not a share",
  checksum: "Typo detected",
  wrong_vault: "Wrong vault",
  revoked: "Revoked share",
  wrong_seat: "Wrong seat",
  forged: "Forged or altered",
  duplicate: "Already submitted",
  closed: "Ceremony closed",
  rate_limited: "Slow down",
};

export default function Ceremony() {
  const { cid } = useParams();
  usePageTour("ceremony", TOUR);
  const { ceremony: c, setCeremony, error, live } = useCeremony(cid);
  const now = useNow(1000);
  const [openSeat, setOpenSeat] = useState(null);
  const [cancelState, setCancel] = useState(null);

  if (error && !c) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 py-16 md:px-8">
        <ErrorNote error={error} />
        <Link to="/vaults" className="mt-4 inline-block text-sm text-accent-text">
          Back to vaults
        </Link>
      </div>
    );
  }
  if (!c) {
    return (
      <div className="mx-auto grid max-w-[1280px] gap-4 px-4 py-16 md:px-8">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-80" />
      </div>
    );
  }

  const serverNow = c.server_time + (now - (c._recv || now));
  const secondsLeft = Math.max(0, Math.floor(c.expires_at - serverNow));
  const dealer = tokens.dealer(cid);
  const isOpen = c.status === "open";

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-12 md:px-8 md:py-16">
      <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end">
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-ink">
              {c.purpose === "unlock" ? <LockSimpleOpenIcon size={14} /> : <ArrowsClockwiseIcon size={14} />}
              {c.purpose === "unlock" ? "Unlock ceremony" : "Rotation ceremony"}
            </span>
            <span className="inline-flex items-center gap-1.5" title={live ? "Live updates connected" : "Reconnecting"}>
              <span className={`size-2 rounded-full ${live ? "bg-ok" : "bg-faint"}`} />
              {live ? "Live" : "Reconnecting"}
            </span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">
            <Link to={`/vaults/${c.vault_id}`} className="hover:text-accent-text">
              {c.vault_name}
            </Link>
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isOpen && (
            <span className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 font-mono text-sm ${secondsLeft < 60 ? "border-bad/40 text-bad" : "border-line-strong text-ink"}`}>
              <ClockIcon size={16} /> {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
            </span>
          )}
          <CopyButton text={window.location.href} label="Copy room link" />
          {dealer && isOpen && (
            <Button
              variant="small"
              onClick={async () => {
                try {
                  const d = await api(`/api/ceremonies/${cid}/cancel`, { method: "POST", token: dealer });
                  setCeremony(d.ceremony);
                } catch (e) {
                  setCancel(e);
                }
              }}
            >
              <ProhibitIcon size={16} /> Cancel
            </Button>
          )}
        </div>
      </div>
      <ErrorNote error={cancelState} />

      {c.purpose === "rotate" && c.rekey && (
        <div className="panel mb-8 grid gap-2 p-5 text-sm">
          <span className="font-medium text-ink">You are approving this change</span>
          <span className="text-muted">
            New threshold <strong className="font-mono text-ink">{c.rekey.k} of {c.rekey.members.length}</strong>, members: {c.rekey.members.join(", ")}. Submitting your share counts as approval. All current shares will be revoked.
          </span>
        </div>
      )}

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="grid gap-6 lg:sticky lg:top-24">
          <div className="panel grid justify-items-center gap-5 p-8" data-tour="dial">
            <VaultDial k={c.k} filled={c.accepted} status={c.status} size={260} label={statusLabel(c.status)} />
            <StatusBanner c={c} />
            <div className="grid w-full grid-cols-3 gap-4 border-t border-line pt-5">
              <Stat label="Accepted" value={`${c.accepted}/${c.k}`} />
              <Stat label="Rejected" value={`${c.failed_attempts}/${c.max_failed_attempts}`} />
              <Stat label="Epoch" value={c.epoch} />
            </div>
          </div>
          <EventLog events={c.events} />
        </div>

        <div className="grid gap-6">
          {c.status === "complete" && <ResultPanel c={c} cid={cid} />}
          <section className="grid gap-3" data-tour="seats" aria-label="Seats">
            <h2 className="text-lg font-semibold text-ink">Seats</h2>
            {c.members.map((m) => (
              <Seat
                key={m.index}
                m={m}
                cid={cid}
                enabled={isOpen}
                open={openSeat === m.index}
                mine={!!tokens.participants(cid)[m.index]}
                onToggle={() => setOpenSeat(openSeat === m.index ? null : m.index)}
                onAccepted={(state) => {
                  setCeremony(state);
                  setOpenSeat(null);
                }}
              />
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}

function statusLabel(s) {
  return { open: "waiting for shares", combining: "reconstructing key", complete: "threshold met", locked: "locked", expired: "expired", cancelled: "cancelled", failed: "failed" }[s] || s;
}

function StatusBanner({ c }) {
  const map = {
    open: { tone: "muted", text: `${Math.max(0, c.k - c.accepted)} more authentic share${c.k - c.accepted === 1 ? "" : "s"} needed.` },
    combining: { tone: "muted", text: "Interpolating f(0) and verifying the AES-GCM tag..." },
    complete: { tone: "ok", text: c.purpose === "unlock" ? `Key rebuilt in ${c.result_meta?.reconstruct_ms} ms from seats ${c.result_meta?.seats_used?.join(", ")}, then wiped.` : `Vault re-keyed to epoch ${c.result_meta?.new_epoch}. Old shares are dead.` },
    locked: { tone: "bad", text: "Too many invalid shares. Locked, and every submitted share was discarded." },
    expired: { tone: "bad", text: "The 10 minute window passed. Submitted shares were discarded." },
    cancelled: { tone: "bad", text: "Cancelled by the member who opened it." },
    failed: { tone: "bad", text: "Reconstruction failed authentication." },
  }[c.status];
  if (!map) return null;
  const cls = map.tone === "ok" ? "text-ok" : map.tone === "bad" ? "text-bad" : "text-muted";
  return (
    <motion.p key={c.status} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className={`text-center text-sm ${cls}`}>
      {map.text}
    </motion.p>
  );
}

function Seat({ m, cid, enabled, open, mine, onToggle, onAccepted }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [scope, animate] = useAnimate();
  const fileRef = useRef(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const d = await api(`/api/ceremonies/${cid}/shares`, { method: "POST", body: { member_index: m.index, share: value } });
      tokens.addParticipant(cid, m.index, d.participant_token);
      setValue("");
      onAccepted(d.ceremony);
    } catch (e2) {
      setErr(e2);
      if (scope.current) animate(scope.current, { x: [0, -8, 8, -5, 5, 0] }, { duration: 0.4 });
    } finally {
      setBusy(false);
    }
  };

  const loadFile = async (file) => {
    const text = await file.text();
    const match = text.match(/SSS1-[0-9a-fA-F]{10}-\d+-\d+-[0-9a-fA-F]{64}-[0-9a-fA-F]{6}/);
    setValue(match ? match[0] : text.trim().slice(0, 300));
  };

  return (
    <motion.div
      ref={scope}
      layout
      className={`rounded-2xl border transition-colors ${m.submitted ? "border-accent/60 bg-accent-soft" : "border-line bg-surface"}`}
    >
      <div className="flex items-center gap-3 p-4">
        <span className={`grid size-9 shrink-0 place-items-center rounded-full font-mono text-sm ${m.submitted ? "bg-accent text-accent-ink" : "bg-bg text-muted"}`}>
          {m.submitted ? <CheckIcon size={16} weight="bold" /> : m.index}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-ink">{m.name}</div>
          <div className="text-xs text-faint">{m.submitted ? `share authenticated${mine ? " from this browser" : ""}` : `seat ${m.index}, waiting`}</div>
        </div>
        {!m.submitted && enabled && (
          <Button variant="small" onClick={onToggle} aria-expanded={open}>
            <KeyIcon size={16} /> {open ? "Close" : "Enter share"}
          </Button>
        )}
      </div>
      <AnimatePresence>
        {open && !m.submitted && enabled && (
          <motion.form onSubmit={submit} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="grid gap-3 border-t border-line p-4">
              <label htmlFor={`share-${m.index}`} className="text-sm font-medium text-ink">
                {m.name.split(" ")[0]}'s share
              </label>
              <textarea
                id={`share-${m.index}`}
                className={`${inputCls} min-h-20 font-mono text-xs`}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="SSS1-..."
                autoComplete="off"
                spellCheck={false}
                required
              />
              {err && (
                <div className="flex items-start gap-2 rounded-[10px] border border-bad/30 bg-bad-soft px-3 py-2.5 text-sm text-bad" role="alert">
                  <WarningIcon size={16} className="mt-0.5 shrink-0" />
                  <span>
                    <strong>{REASONS[err.code] || "Rejected"}.</strong> {err.message}
                  </span>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" loading={busy}>
                  Submit share
                </Button>
                <Button variant="secondary" type="button" onClick={() => fileRef.current?.click()}>
                  <UploadSimpleIcon size={16} /> Load .txt
                </Button>
                <input ref={fileRef} type="file" accept=".txt,text/plain" className="hidden" onChange={(e) => e.target.files[0] && loadFile(e.target.files[0])} />
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function EventLog({ events }) {
  const list = [...events].reverse().slice(0, 12);
  const tone = { accepted: "text-ok", unlocked: "text-ok", rotated: "text-ok", rejected: "text-bad", locked: "text-bad", failed: "text-bad", expired: "text-bad" };
  return (
    <section className="panel grid gap-3 p-5" data-tour="log" aria-live="polite">
      <h2 className="text-sm font-semibold text-ink">Live log</h2>
      <ol className="grid gap-2.5">
        <AnimatePresence initial={false}>
          {list.map((e) => (
            <motion.li key={`${e.ts}-${e.kind}`} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="grid gap-0.5 text-sm">
              <span className={`font-mono text-[11px] ${tone[e.kind] || "text-faint"}`}>
                {new Date(e.ts * 1000).toLocaleTimeString()} {e.kind}
              </span>
              <span className="text-muted">{e.message}</span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </section>
  );
}

function ResultPanel({ c, cid }) {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (c.purpose === "rotate") {
        const dealer = tokens.dealer(cid);
        if (!dealer) return setState({ error: { message: "The new shares go only to the member who opened this rotation." } });
        try {
          const d = await api(`/api/ceremonies/${cid}/result`, { token: dealer });
          if (!cancelled) setState({ data: d });
        } catch (e) {
          if (!cancelled) setState({ error: e });
        }
        return;
      }
      const mine = Object.values(tokens.participants(cid));
      if (!mine.length) return setState({ error: { message: "Only members who submitted a share in this ceremony can read the contents." } });
      try {
        const d = await api(`/api/ceremonies/${cid}/result`, { token: mine[0] });
        if (!cancelled) setState({ data: d });
        for (const t of mine.slice(1)) api(`/api/ceremonies/${cid}/result`, { token: t }).catch(() => {});
      } catch (e) {
        if (!cancelled) setState({ error: e });
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [c.purpose, cid]);

  if (state.loading) return <Skeleton className="h-40" />;
  if (state.error) return <ErrorNote error={state.error} />;

  if (c.purpose === "rotate") {
    return (
      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="grid gap-4">
        <h2 className="text-lg font-semibold text-ink">New shares for epoch {state.data.vault.epoch}</h2>
        <ShareReveal vault={state.data.vault} shares={state.data.shares} />
      </motion.section>
    );
  }
  return (
    <motion.section initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 160, damping: 20 }} className="panel grid gap-4 border-ok/40 p-6">
      <div className="flex items-center gap-2 text-ok">
        <LockSimpleOpenIcon size={20} weight="bold" />
        <h2 className="text-lg font-semibold">Vault contents</h2>
      </div>
      <pre className="rounded-[10px] border border-line bg-bg p-4 font-mono text-sm leading-relaxed whitespace-pre-wrap text-ink">
        <Scramble text={state.data.plaintext} duration={1200} />
      </pre>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-faint">
        <span>
          <Tip term="key fingerprint">Matches the fingerprint shown on the vault page, proving the same key was rebuilt.</Tip> <span className="font-mono text-ink">{state.data.meta.key_fingerprint}</span>
        </span>
        <span>seats {state.data.meta.seats_used.join(", ")}</span>
        <span className="inline-flex items-center gap-1">
          <LinkIcon size={12} /> wiped from server once every participant has read it
        </span>
      </div>
    </motion.section>
  );
}
