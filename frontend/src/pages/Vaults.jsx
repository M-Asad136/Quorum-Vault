import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowRightIcon, PlusIcon, TrashIcon, VaultIcon } from "@phosphor-icons/react";
import { api } from "../lib/api";
import { relTime, useAsync } from "../lib/hooks";
import { Button, ErrorNote, Field, inputCls, Skeleton } from "../components/ui";
import { Tip } from "../components/Tip";
import { usePageTour } from "../components/Tour";
import DealSequence from "../components/DealSequence";
import ShareReveal from "../components/ShareReveal";
import { BOARD } from "../components/ProcessExplainer";

const TOUR = [
  { target: '[data-tour="form"]', title: "Create a vault", body: "Name it, type the secret to protect, list the members and pick the threshold. The defaults match the brief: five board members, any three unlock." },
  { target: '[data-tour="threshold"]', title: "Choose k", body: "k is how many members must cooperate. Higher k resists more collusion but fails sooner when members are unavailable. The Trade-offs page quantifies this." },
  { target: '[data-tour="list"]', title: "Your vaults", body: "Vaults stored on this server appear here. Open one to start an unlock ceremony or rotate its shares." },
];

export default function Vaults() {
  usePageTour("vaults", TOUR);
  const [list, loadList] = useAsync();
  const [created, setCreated] = useState(null);
  const [dealt, setDealt] = useState(false);

  const refresh = useCallback(() => loadList(() => api("/api/vaults").then((d) => d.vaults)), [loadList]);
  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-12 md:px-8 md:py-16">
      <div className="mb-10 grid max-w-[65ch] gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">Vaults</h1>
        <p className="leading-relaxed text-muted">
          A vault holds AES-256-GCM ciphertext. Its key exists only as{" "}
          <Tip term="shares">Each share is a point on a secret polynomial, encoded as SSS1-vault-epoch-seat-value-checksum. The checksum catches typos; the server-side HMAC catches forgeries.</Tip>{" "}
          held by the members.
        </p>
      </div>

      {created ? (
        <div className="grid max-w-[920px] gap-6">
          {!dealt ? (
            <DealSequence vault={created.vault} onDone={() => setDealt(true)} />
          ) : (
            <>
              <ShareReveal vault={created.vault} shares={created.shares} />
              <div className="flex flex-wrap gap-3">
                <Link to={`/vaults/${created.vault.id}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-medium text-accent-ink">
                  Go to vault <ArrowRightIcon size={16} />
                </Link>
                <Button variant="secondary" onClick={() => { setCreated(null); setDealt(false); refresh(); }}>
                  Create another
                </Button>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <CreateForm onCreated={(d) => setCreated(d)} />
          <VaultList state={list} />
        </div>
      )}
    </div>
  );
}

function CreateForm({ onCreated }) {
  const [name, setName] = useState("Emergency treasury vault");
  const [description, setDescription] = useState("Master decryption key for the board's emergency reserve.");
  const [secret, setSecret] = useState("Escrow release code: 7731-0492-5518\nBackup signer: Treasury HSM slot 4");
  const [members, setMembers] = useState(BOARD);
  const [k, setK] = useState(3);
  const [state, run] = useAsync();
  const n = members.length;
  const kk = Math.min(k, n);

  const submit = async (e) => {
    e.preventDefault();
    const d = await run(() => api("/api/vaults", { method: "POST", body: { name, description, secret, members, threshold: kk } }));
    if (d) onCreated(d);
  };

  return (
    <form onSubmit={submit} className="panel grid gap-6 p-6 md:p-8" data-tour="form">
      <h2 className="text-lg font-semibold text-ink">New vault</h2>
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Vault name" htmlFor="v-name">
          <input id="v-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
        </Field>
        <Field label="Description" htmlFor="v-desc" help="Visible to anyone who opens the vault page.">
          <input id="v-desc" className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
        </Field>
      </div>
      <Field label="Secret contents" htmlFor="v-secret" help={`Encrypted with AES-256-GCM before storage. ${new Blob([secret]).size} / 8192 bytes.`}>
        <textarea id="v-secret" className={`${inputCls} min-h-28 font-mono`} value={secret} onChange={(e) => setSecret(e.target.value)} required />
      </Field>

      <div className="grid gap-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-ink">Members (n = {n})</span>
          <Button variant="ghost" type="button" disabled={n >= 10} onClick={() => setMembers([...members, ""])}>
            <PlusIcon size={16} /> Add member
          </Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {members.map((m, i) => (
            <motion.div key={i} layout className="flex items-center gap-2">
              <span className="w-7 shrink-0 text-right font-mono text-xs text-faint">{i + 1}</span>
              <label className="sr-only" htmlFor={`m-${i}`}>
                Member {i + 1}
              </label>
              <input id={`m-${i}`} className={inputCls} value={m} onChange={(e) => setMembers(members.map((x, j) => (j === i ? e.target.value : x)))} placeholder="Full name" required />
              <button type="button" disabled={n <= 2} onClick={() => setMembers(members.filter((_, j) => j !== i))} className="grid size-9 shrink-0 place-items-center rounded-full text-faint hover:text-bad disabled:opacity-30" aria-label={`Remove member ${i + 1}`}>
                <TrashIcon size={16} />
              </button>
            </motion.div>
          ))}
        </div>
      </div>

      <div className="grid gap-3" data-tour="threshold">
        <label htmlFor="v-k" className="flex items-center justify-between text-sm font-medium text-ink">
          <span>
            <Tip term="Threshold k">The minimum number of members who must submit shares together. With k - 1 shares the key is information-theoretically hidden.</Tip>
          </span>
          <span className="font-mono text-accent-text">
            {kk} of {n}
          </span>
        </label>
        <input id="v-k" type="range" min={2} max={n} value={kk} onChange={(e) => setK(Number(e.target.value))} />
        <div className="flex gap-1.5" aria-hidden>
          {members.map((_, i) => (
            <motion.span key={i} layout className={`h-1.5 flex-1 rounded-full ${i < kk ? "bg-accent" : "bg-line"}`} />
          ))}
        </div>
        <p className="text-xs text-faint">
          Tolerates {kk - 1} colluding or compromised members, and {n - kk} unavailable ones.
        </p>
      </div>

      <ErrorNote error={state.error} />
      <div>
        <Button type="submit" loading={state.loading}>
          <VaultIcon size={16} /> Seal and split
        </Button>
      </div>
    </form>
  );
}

function VaultList({ state }) {
  const vaults = state.data || [];
  return (
    <section className="grid gap-3" data-tour="list" aria-label="Existing vaults">
      <h2 className="text-lg font-semibold text-ink">On this server</h2>
      {state.loading && !state.data && [0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}
      <ErrorNote error={state.error} />
      {state.data && vaults.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line-strong p-8 text-center">
          <VaultIcon size={28} className="mx-auto text-faint" />
          <p className="mt-3 text-sm text-ink">No vaults yet</p>
          <p className="mt-1 text-sm text-muted">Seal your first secret with the form. It takes a second.</p>
        </div>
      )}
      {vaults.map((v, i) => (
        <motion.div key={v.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
          <Link to={`/vaults/${v.id}`} className="panel group grid gap-2 p-5 transition-transform hover:-translate-y-0.5">
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium text-ink">{v.name}</span>
              <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-0.5 font-mono text-xs text-ink">
                {v.k} of {v.n}
              </span>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-faint">
              <span>epoch {v.epoch}</span>
              <span>{v.unlock_count} unlocks</span>
              <span>created {relTime(v.created_at)}</span>
            </div>
          </Link>
        </motion.div>
      ))}
    </section>
  );
}
