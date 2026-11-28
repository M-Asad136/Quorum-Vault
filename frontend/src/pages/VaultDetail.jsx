import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowsClockwiseIcon,
  CheckCircleIcon,
  KeyIcon,
  LockSimpleOpenIcon,
  PlusIcon,
  ProhibitIcon,
  SealCheckIcon,
  TrashIcon,
  UsersIcon,
  VaultIcon,
  WarningIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import { api, tokens } from "../lib/api";
import { formatTime, relTime, useAsync } from "../lib/hooks";
import { Button, ErrorNote, Field, inputCls, Skeleton, Stat } from "../components/ui";
import { Tip } from "../components/Tip";
import { usePageTour } from "../components/Tour";

const TOUR = [
  { target: '[data-tour="facts"]', title: "What the server stores", body: "Ciphertext, a nonce, a key fingerprint and one HMAC tag per member. No key, no shares." },
  { target: '[data-tour="unlock"]', title: "Unlock ceremony", body: "Opens a 10 minute window. Members submit shares from any device; once k authentic shares arrive the key is rebuilt and the vault decrypts." },
  { target: '[data-tour="rotate"]', title: "Rotate or revoke", body: "To remove a member or change k, open a rotation ceremony. k current members approve it with their shares, and every old share is revoked." },
  { target: '[data-tour="audit"]', title: "Audit trail", body: "Every ceremony, accepted share and rejection is logged, never the share values themselves." },
];

const EVENT_ICON = {
  created: VaultIcon,
  ceremony_opened: UsersIcon,
  share_accepted: CheckCircleIcon,
  share_rejected: XCircleIcon,
  unlocked: LockSimpleOpenIcon,
  rotated: ArrowsClockwiseIcon,
  ceremony_locked: ProhibitIcon,
  ceremony_expired: WarningIcon,
  ceremony_cancelled: ProhibitIcon,
};

export default function VaultDetail() {
  const { id } = useParams();
  usePageTour("vault-detail", TOUR);
  const navigate = useNavigate();
  const [vault, loadVault] = useAsync();
  const [audit, loadAudit] = useAsync();
  const [opening, open] = useAsync();
  const [rotating, setRotating] = useState(false);

  useEffect(() => {
    loadVault(() => api(`/api/vaults/${id}`).then((d) => d.vault));
    loadAudit(() => api(`/api/vaults/${id}/audit`).then((d) => d.events));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const startCeremony = async (body) => {
    const d = await open(() => api(`/api/vaults/${id}/ceremonies`, { method: "POST", body }));
    if (d) {
      tokens.setDealer(d.ceremony.id, d.dealer_token);
      navigate(`/ceremony/${d.ceremony.id}`);
    }
  };

  if (vault.error) return <div className="mx-auto max-w-[1280px] px-4 py-16 md:px-8"><ErrorNote error={vault.error} /></div>;
  const v = vault.data;

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-12 md:px-8 md:py-16">
      {!v ? (
        <div className="grid gap-4">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-32" />
          <Skeleton className="h-64" />
        </div>
      ) : (
        <div className="grid gap-10">
          <div className="grid gap-3">
            <h1 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">{v.name}</h1>
            {v.description && <p className="max-w-[65ch] leading-relaxed text-muted">{v.description}</p>}
          </div>

          <div className="panel grid grid-cols-2 gap-6 p-6 md:grid-cols-5" data-tour="facts">
            <Stat label="Threshold" value={`${v.k} of ${v.n}`} />
            <Stat label="Key epoch" value={v.epoch} />
            <Stat label="Unlocks" value={v.unlock_count} />
            <Stat label="Ciphertext" value={`${v.ciphertext_bytes} B`} />
            <div className="col-span-2 grid gap-1 md:col-span-1">
              <span className="text-xs text-faint">
                <Tip term="Key fingerprint">SHA-256 of a domain tag plus the key, truncated. It identifies the key without revealing it, so you can see it change after rotation.</Tip>
              </span>
              <span className="font-mono text-sm break-all text-ink">{v.key_fingerprint}</span>
            </div>
          </div>

          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <div className="grid gap-8">
              <section className="grid gap-4">
                <h2 className="text-lg font-semibold text-ink">Members</h2>
                <div className="grid gap-2 sm:grid-cols-2">
                  {v.members.map((m) => (
                    <div key={m.index} className="flex items-center gap-3 rounded-[10px] border border-line bg-raised px-4 py-3">
                      <span className="grid size-8 place-items-center rounded-full bg-bg font-mono text-xs text-muted">{m.index}</span>
                      <span className="text-sm text-ink">{m.name}</span>
                      <KeyIcon size={16} className="ml-auto text-faint" />
                    </div>
                  ))}
                </div>
              </section>

              <section className="grid gap-4 sm:grid-cols-2">
                <div className="panel grid content-between gap-5 p-6" data-tour="unlock">
                  <div className="grid gap-2">
                    <LockSimpleOpenIcon size={24} className="text-accent-text" />
                    <h3 className="font-semibold text-ink">Unlock ceremony</h3>
                    <p className="text-sm leading-relaxed text-muted">Collect {v.k} shares within 10 minutes to decrypt the contents.</p>
                  </div>
                  <Button onClick={() => startCeremony({ purpose: "unlock" })} loading={opening.loading && !rotating}>
                    Start ceremony
                  </Button>
                </div>
                <div className="panel grid content-between gap-5 p-6" data-tour="rotate">
                  <div className="grid gap-2">
                    <ArrowsClockwiseIcon size={24} className="text-accent-text" />
                    <h3 className="font-semibold text-ink">Rotate or revoke</h3>
                    <p className="text-sm leading-relaxed text-muted">New key, new shares, new epoch. Use it when a member leaves or a share leaks.</p>
                  </div>
                  <Button variant="secondary" onClick={() => setRotating((r) => !r)}>
                    {rotating ? "Close" : "Plan rotation"}
                  </Button>
                </div>
              </section>
              <ErrorNote error={opening.error} />
              <AnimatePresence>
                {rotating && (
                  <RotationPlanner vault={v} busy={opening.loading} onStart={(members, k) => startCeremony({ purpose: "rotate", rekey: { members, k } })} />
                )}
              </AnimatePresence>
            </div>

            <section className="grid gap-4" data-tour="audit">
              <h2 className="text-lg font-semibold text-ink">Audit trail</h2>
              {audit.loading && !audit.data && <Skeleton className="h-48" />}
              <ol className="relative grid gap-4 border-l border-line pl-5">
                {(audit.data || []).map((e, i) => {
                  const Icon = EVENT_ICON[e.event] || SealCheckIcon;
                  const bad = ["share_rejected", "ceremony_locked"].includes(e.event);
                  return (
                    <motion.li key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }} className="relative">
                      <span className={`absolute -left-[31px] grid size-5 place-items-center rounded-full bg-bg ${bad ? "text-bad" : "text-muted"}`}>
                        <Icon size={16} />
                      </span>
                      <div className="text-sm text-ink">{e.event.replaceAll("_", " ")}</div>
                      <div className="text-xs text-faint" title={formatTime(e.ts)}>
                        {relTime(e.ts)} {e.detail && <span className="font-mono">{e.detail}</span>}
                      </div>
                    </motion.li>
                  );
                })}
              </ol>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

function RotationPlanner({ vault, onStart, busy }) {
  const [members, setMembers] = useState(vault.members.map((m) => m.name));
  const [k, setK] = useState(vault.k);
  const n = members.length;
  const kk = Math.min(k, n);
  const removed = vault.members.filter((m) => !members.includes(m.name));
  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
      <div className="panel grid gap-5 p-6">
        <div className="grid gap-1">
          <h3 className="font-semibold text-ink">New member set</h3>
          <p className="text-sm text-muted">
            Needs {vault.k} current members to approve. The member who opens the ceremony receives the new shares once, acting as dealer.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {members.map((m, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-6 text-right font-mono text-xs text-faint">{i + 1}</span>
              <label className="sr-only" htmlFor={`r-${i}`}>New member {i + 1}</label>
              <input id={`r-${i}`} className={inputCls} value={m} onChange={(e) => setMembers(members.map((x, j) => (j === i ? e.target.value : x)))} />
              <button type="button" disabled={n <= 2} onClick={() => setMembers(members.filter((_, j) => j !== i))} className="grid size-9 shrink-0 place-items-center rounded-full text-faint hover:text-bad disabled:opacity-30" aria-label={`Remove ${m}`}>
                <TrashIcon size={16} />
              </button>
            </div>
          ))}
        </div>
        <div>
          <Button variant="ghost" type="button" disabled={n >= 10} onClick={() => setMembers([...members, ""])}>
            <PlusIcon size={16} /> Add member
          </Button>
        </div>
        <Field label={`New threshold: ${kk} of ${n}`} htmlFor="r-k">
          <input id="r-k" type="range" min={2} max={n} value={kk} onChange={(e) => setK(Number(e.target.value))} />
        </Field>
        {removed.length > 0 && (
          <p className="flex items-center gap-2 text-sm text-bad">
            <ProhibitIcon size={16} /> Revoking: {removed.map((m) => m.name).join(", ")}
          </p>
        )}
        <div>
          <Button onClick={() => onStart(members.map((m) => m.trim()), kk)} loading={busy}>
            <ArrowsClockwiseIcon size={16} /> Open rotation ceremony
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
