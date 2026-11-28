import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  CheckCircleIcon,
  DetectiveIcon,
  FingerprintIcon,
  InfoIcon,
  LightningIcon,
  PlayIcon,
  ShuffleIcon,
  TimerIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import { api } from "../lib/api";
import { useAsync } from "../lib/hooks";
import { Button, ErrorNote, Segmented, Skeleton, Stat } from "../components/ui";
import { BarStrip } from "../components/Charts";
import { Tip } from "../components/Tip";
import { usePageTour } from "../components/Tour";

const ATTACKS = [
  { id: "threshold", title: "Below-threshold guessing", icon: DetectiveIcon },
  { id: "malicious", title: "Malicious share injection", icon: FingerprintIcon },
  { id: "timing", title: "Timing side channel", icon: TimerIcon },
  { id: "rng", title: "Predictable randomness", icon: ShuffleIcon },
];

const TOUR = [
  { target: '[data-tour="lab-nav"]', title: "Four attacks", body: "Each targets a different layer: the math, share integrity, the comparison code, and the random number generator." },
  { target: '[data-tour="lab-toggle"]', title: "Vulnerable vs patched", body: "Flip between the naive design and the one the vault actually uses, then run the attack against both." },
];

export default function Lab() {
  usePageTour("lab", TOUR);
  const [active, setActive] = useState("threshold");
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-12 md:px-8 md:py-16">
      <div className="mb-10 grid max-w-[65ch] gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">Attack lab</h1>
        <p className="leading-relaxed text-muted">
          Every run creates a throwaway secret on the server and attacks it for real. Real vaults are never touched.
        </p>
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <nav className="grid gap-1 lg:sticky lg:top-24" aria-label="Attacks" data-tour="lab-nav">
          {ATTACKS.map((a) => {
            const Icon = a.icon;
            const on = a.id === active;
            return (
              <button key={a.id} onClick={() => setActive(a.id)} className={`relative flex items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm transition-colors ${on ? "text-ink" : "text-muted hover:text-ink"}`}>
                {on && <motion.span layoutId="lab-active" className="absolute inset-0 rounded-2xl bg-surface shadow-panel ring-1 ring-line" transition={{ type: "spring", stiffness: 380, damping: 34 }} />}
                <Icon size={18} className={`relative ${on ? "text-accent-text" : ""}`} />
                <span className="relative font-medium">{a.title}</span>
              </button>
            );
          })}
        </nav>
        <AnimatePresence mode="wait">
          <motion.div key={active} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
            {active === "threshold" && <ThresholdAttack />}
            {active === "malicious" && <MaliciousAttack />}
            {active === "timing" && <TimingAttack />}
            {active === "rng" && <RngAttack />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function Frame({ title, threat, children, controls, onRun, loading, error }) {
  return (
    <section className="panel grid gap-6 p-6 md:p-8">
      <div className="grid gap-2">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">{title}</h2>
        <p className="max-w-[70ch] text-sm leading-relaxed text-muted">{threat}</p>
      </div>
      <div className="flex flex-wrap items-end gap-4" data-tour="lab-toggle">
        {controls}
        <Button onClick={onRun} loading={loading}>
          <PlayIcon size={16} weight="fill" /> Run attack
        </Button>
      </div>
      <ErrorNote error={error} />
      {loading && <Skeleton className="h-56" />}
      {!loading && children}
    </section>
  );
}

function Verdict({ ok, children }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${ok ? "border-ok/30 bg-ok-soft text-ok" : "border-bad/30 bg-bad-soft text-bad"}`}>
      {ok ? <CheckCircleIcon size={20} className="shrink-0" /> : <XCircleIcon size={20} className="shrink-0" />}
      <div className="leading-relaxed">{children}</div>
    </motion.div>
  );
}

function ThresholdAttack() {
  const [secret, setSecret] = useState(42);
  const [revealed, setRevealed] = useState(2);
  const [st, run] = useAsync();
  const r = st.data;
  return (
    <Frame
      title="Below-threshold guessing"
      threat="An attacker steals k - 1 shares and tries to narrow down the secret. We use the tiny field GF(257) so every possible secret can be checked by hand."
      loading={st.loading}
      error={st.error}
      onRun={() => run(() => api("/api/lab/threshold", { method: "POST", body: { secret, k: 3, n: 5, revealed } }))}
      controls={
        <>
          <label className="grid gap-2 text-sm text-ink">
            <span>
              Secret <span className="font-mono text-accent-text">{secret}</span>
            </span>
            <input type="range" min={0} max={256} value={secret} onChange={(e) => setSecret(Number(e.target.value))} className="w-44" />
          </label>
          <div className="grid gap-2 text-sm text-ink">
            <span>Shares stolen (k = 3)</span>
            <Segmented label="revealed" value={revealed} onChange={setRevealed} options={[1, 2, 3].map((v) => ({ value: v, label: String(v) }))} />
          </div>
        </>
      }
    >
      {r && (
        <div className="grid gap-6">
          <div className="flex flex-wrap gap-2">
            {r.shares.map(([x, y]) => (
              <span key={x} className="rounded-full border border-line-strong bg-raised px-3 py-1 font-mono text-xs text-ink">
                share ({x}, {y})
              </span>
            ))}
          </div>
          {r.recovered ? (
            <Verdict ok={false}>
              With {r.revealed} shares the attacker interpolates f(0) = <strong className="font-mono">{r.recovered_secret}</strong>. At the threshold the secret is fully exposed, which is why k shares must never sit in one place.
            </Verdict>
          ) : (
            <>
              <BarStrip values={r.histogram} label={`Each of the ${r.candidates} possible secrets fits exactly one valid polynomial through the stolen shares. The distribution is flat: zero information.`} height={110} yLabel="polynomials per candidate" />
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {r.sample_polynomials.map((p) => (
                  <div key={p.secret} className={`rounded-[10px] border px-3 py-2 font-mono text-xs ${p.secret === secret ? "border-accent bg-accent-soft text-ink" : "border-line bg-raised text-muted"}`}>
                    s = {p.secret}: f(x) = {p.coeffs[0]} + {p.coeffs[1]}x + {p.coeffs[2]}x²
                  </div>
                ))}
              </div>
              <Verdict ok>
                The true secret ({secret}) looks exactly like every other candidate. Holding {r.revealed} of 3 shares is the same as holding none.
              </Verdict>
            </>
          )}
          <div className="grid gap-4 rounded-2xl border border-line bg-raised p-5 sm:grid-cols-3">
            <Stat label="Real key space" value={`2^${r.real_system.keyspace_bits}`} />
            <Stat label="Measured AES-GCM trials/s" value={r.real_system.measured_trials_per_second.toLocaleString()} />
            <Stat label="Brute force time" value={`${r.real_system.brute_force_years} years`} />
          </div>
        </div>
      )}
    </Frame>
  );
}

function MaliciousAttack() {
  const [verified, setVerified] = useState(false);
  const [seat, setSeat] = useState(2);
  const [st, run] = useAsync();
  const r = st.data;
  return (
    <Frame
      title="Malicious share injection"
      threat="A board member submits a modified share during unlock. Plain Shamir has no way to detect this: the math happily interpolates a wrong key."
      loading={st.loading}
      error={st.error}
      onRun={() => run(() => api("/api/lab/malicious", { method: "POST", body: { verified, cheater_seat: seat } }))}
      controls={
        <>
          <div className="grid gap-2 text-sm text-ink">
            <span>Share authentication</span>
            <Segmented label="verify" value={verified} onChange={setVerified} options={[{ value: false, label: "Off (naive)" }, { value: true, label: "HMAC tags" }]} />
          </div>
          <div className="grid gap-2 text-sm text-ink">
            <span>Cheating seat</span>
            <Segmented label="seat" value={seat} onChange={setSeat} options={[1, 2, 3].map((v) => ({ value: v, label: String(v) }))} />
          </div>
        </>
      }
    >
      {r && (
        <div className="grid gap-5">
          <ol className="grid gap-2.5">
            {r.steps.map((s, i) => (
              <motion.li key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.35 }} className="flex items-start gap-3 text-sm">
                <span className={`mt-0.5 shrink-0 ${s.kind === "ok" ? "text-ok" : s.kind === "fail" || s.kind === "attack" ? "text-bad" : "text-faint"}`}>
                  {s.kind === "ok" ? <CheckCircleIcon size={18} /> : s.kind === "fail" ? <XCircleIcon size={18} /> : s.kind === "attack" ? <LightningIcon size={18} /> : <InfoIcon size={18} />}
                </span>
                <span className="leading-relaxed text-ink">{s.text}</span>
              </motion.li>
            ))}
          </ol>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: r.steps.length * 0.35 }} className="grid gap-4">
            <div className="grid gap-3 rounded-2xl border border-line bg-raised p-5 sm:grid-cols-2">
              <Stat label="True key fingerprint" value={r.true_key_fp} />
              <div className="grid gap-1">
                <span className="text-xs text-faint">Reconstructed key fingerprint</span>
                <span className={`font-mono text-base ${r.reconstructed_key_fp === r.true_key_fp ? "text-ok" : "text-bad line-through"}`}>{r.reconstructed_key_fp}</span>
              </div>
            </div>
            {r.verified ? (
              <Verdict ok>The forged share was rejected by its HMAC tag before it could poison the interpolation. The ceremony simply asked for another member.</Verdict>
            ) : (
              <Verdict ok={false}>Wrong key, and no one knows which member cheated. AES-GCM at least refuses to decrypt garbage, but every unlock can be blocked.</Verdict>
            )}
          </motion.div>
        </div>
      )}
    </Frame>
  );
}

function TimingAttack() {
  const [ct, setCt] = useState(false);
  const [st, run] = useAsync();
  const r = st.data;
  const hl = {};
  if (r) {
    hl[r.actual_byte0] = "actual";
    if (r.per_position[0].guessed !== r.actual_byte0) hl[r.per_position[0].guessed] = "guess";
  }
  return (
    <Frame
      title="Timing side channel"
      threat="A naive server compares a submitted share to a stored one with an early-exit loop. Responses get slower as more leading bytes match, so the attacker recovers the stored share byte by byte."
      loading={st.loading}
      error={st.error}
      onRun={() => run(() => api("/api/lab/timing", { method: "POST", body: { constant_time: ct, positions: 3 } }))}
      controls={
        <div className="grid gap-2 text-sm text-ink">
          <span>Comparison</span>
          <Segmented label="compare" value={ct} onChange={setCt} options={[{ value: false, label: "Early exit ==" }, { value: true, label: "compare_digest" }]} />
        </div>
      }
    >
      {r && (
        <div className="grid gap-6">
          <BarStrip values={r.profile_byte0_us} highlight={hl} label={`Median response time (us) for all 256 guesses of byte 0. Green is the true byte ${r.actual_byte0}.${r.per_position[0].guessed !== r.actual_byte0 ? " Orange is the attacker's wrong pick." : ""}`} yLabel="microseconds" />
          <div className="grid gap-2 sm:grid-cols-3">
            {r.per_position.map((p) => (
              <div key={p.position} className={`rounded-2xl border p-4 ${p.correct ? "border-bad/30 bg-bad-soft" : "border-ok/30 bg-ok-soft"}`}>
                <div className="text-xs text-faint">byte {p.position}</div>
                <div className="font-mono text-lg text-ink">
                  guessed {p.guessed} / real {p.actual}
                </div>
                <div className="text-xs text-muted">lead over runner-up {p.margin_us} us</div>
              </div>
            ))}
          </div>
          <div className="grid gap-4 rounded-2xl border border-line bg-raised p-5 sm:grid-cols-3">
            <Stat label="Queries sent" value={r.queries.toLocaleString()} />
            <Stat label="Bytes recovered" value={`${r.recovered_bytes} / ${r.positions}`} />
            <Stat label="Full 32-byte share" value={`${r.full_attack_queries.toLocaleString()} queries`} />
          </div>
          <Verdict ok={r.constant_time}>
            {r.constant_time
              ? "hmac.compare_digest takes the same time for every guess. The timing profile is flat and the attacker's picks are random."
              : `The correct byte stands out by about ${r.per_position[0].margin_us} us. ${r.recovered_bytes} of ${r.positions} bytes recovered without ever seeing the share.`}{" "}
            <span className="text-muted">
              Per-byte cost is amplified to 30 us so the leak shows through Python noise; over a network an attacker averages more samples instead.{" "}
              <Tip term="Why the vault is immune">The vault never stores raw shares. It stores HMAC tags and compares them with compare_digest, so there is nothing to leak byte by byte.</Tip>
            </span>
          </Verdict>
        </div>
      )}
    </Frame>
  );
}

function RngAttack() {
  const [secure, setSecure] = useState(false);
  const [st, run] = useAsync();
  const r = st.data;
  return (
    <Frame
      title="Predictable randomness"
      threat="A careless dealer generates the master key with Python's random module seeded by the current time. The attacker knows roughly when the vault was created."
      loading={st.loading}
      error={st.error}
      onRun={() => run(() => api("/api/lab/weak-rng", { method: "POST", body: { secure, window: 300 } }))}
      controls={
        <div className="grid gap-2 text-sm text-ink">
          <span>Dealer RNG</span>
          <Segmented label="rng" value={secure} onChange={setSecure} options={[{ value: false, label: "random.seed(time)" }, { value: true, label: "get_random_bytes" }]} />
        </div>
      }
    >
      {r && (
        <div className="grid gap-6">
          <div className="grid gap-2">
            <div className="flex justify-between text-xs text-faint">
              <span>searching seeds in the last {r.window_seconds} s</span>
              <span className="font-mono">{r.seeds_tried} tried</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full">
              <motion.div className={`h-full origin-left rounded-full ${r.found ? "bg-bad" : "bg-ok"}`} initial={{ scaleX: 0 }} animate={{ scaleX: r.seeds_tried / (r.window_seconds + 1) }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }} />
            </div>
          </div>
          <div className="grid gap-4 rounded-2xl border border-line bg-raised p-5 sm:grid-cols-3">
            <Stat label="Dealer RNG" value={r.dealer_rng} mono={false} />
            <Stat label="Shares the attacker holds" value={r.shares_used_by_attacker} />
            <Stat label="Search time" value={`${r.elapsed_ms} ms`} />
          </div>
          {r.found ? (
            <Verdict ok={false}>
              Seed <span className="font-mono">{r.found.seed}</span> regenerated the exact key and AES-GCM accepted it: <span className="font-mono">"{r.found.plaintext}"</span>. Perfect secret sharing was bypassed with zero shares.
            </Verdict>
          ) : (
            <Verdict ok>{r.lesson}</Verdict>
          )}
        </div>
      )}
    </Frame>
  );
}
