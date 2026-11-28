import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { PlayIcon } from "@phosphor-icons/react";
import { api } from "../lib/api";
import { useAsync } from "../lib/hooks";
import { Button, ErrorNote, Reveal, Skeleton } from "../components/ui";
import { LineChart } from "../components/Charts";
import { Tip } from "../components/Tip";
import { usePageTour } from "../components/Tour";

const TOUR = [
  { target: '[data-tour="model"]', title: "Pick k with numbers", body: "Move the sliders. Raising k makes a breach less likely but makes it more likely that not enough members show up." },
  { target: '[data-tour="bench"]', title: "Measured on this server", body: "These timings come from the live backend: Shamir split and combine at different k and n, plus AES-GCM cost by payload size." },
];

function choose(n, r) {
  let c = 1;
  for (let i = 1; i <= r; i++) c = (c * (n - r + i)) / i;
  return c;
}
function atLeast(n, k, p) {
  let s = 0;
  for (let i = k; i <= n; i++) s += choose(n, i) * p ** i * (1 - p) ** (n - i);
  return s;
}

export default function Tradeoffs() {
  usePageTour("tradeoffs", TOUR);
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-12 md:px-8 md:py-16">
      <div className="mb-12 grid max-w-[65ch] gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">Security vs usability</h1>
        <p className="leading-relaxed text-muted">
          A higher threshold resists more collusion and costs availability and latency. Here is how much, for this system.
        </p>
      </div>
      <ThresholdModel />
      <Benchmarks />
      <Reveal>
        <section className="mt-16 grid gap-4 md:grid-cols-2">
          {[
            ["Share authentication", "One HMAC per submitted share adds microseconds and lets the ceremony name a cheater. Without it a single member can silently block every unlock."],
            ["Ceremony window", "Ten minutes is long enough for members on different devices and short enough that submitted shares do not linger in memory. Shorter is safer but harder to coordinate."],
            ["Lockout after 5 failures", "Stops online guessing and share fishing. The cost is that a clumsy member can force the group to open a new ceremony."],
            ["Server-side reconstruction", "Members only paste a string, which keeps the app usable on any device. The cost is that the server sees the key for a few milliseconds; client-side combine would remove that trust at the price of shipping crypto to every browser."],
          ].map(([t, b]) => (
            <div key={t} className="rounded-2xl border border-line bg-raised p-6">
              <h3 className="font-semibold text-ink">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{b}</p>
            </div>
          ))}
        </section>
      </Reveal>
    </div>
  );
}

function ThresholdModel() {
  const [n, setN] = useState(5);
  const [avail, setAvail] = useState(85);
  const [comp, setComp] = useState(10);
  const rows = useMemo(
    () =>
      Array.from({ length: n - 1 }, (_, i) => {
        const k = i + 2;
        return { k, unlock: atLeast(n, k, avail / 100) * 100, breach: atLeast(n, k, comp / 100) * 100 };
      }),
    [n, avail, comp]
  );
  return (
    <section className="panel grid gap-8 p-6 md:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] md:p-8" data-tour="model">
      <div className="grid content-start gap-6">
        <h2 className="text-xl font-semibold tracking-tight text-ink">Choosing the threshold</h2>
        {[
          ["Members n", n, setN, 3, 10, ""],
          ["Chance a member is reachable", avail, setAvail, 50, 99, "%"],
          ["Chance a member is compromised", comp, setComp, 1, 40, "%"],
        ].map(([label, v, set, min, max, unit]) => (
          <label key={label} className="grid gap-2 text-sm text-ink">
            <span className="flex justify-between">
              {label}
              <span className="font-mono text-accent-text">
                {v}
                {unit}
              </span>
            </span>
            <input type="range" min={min} max={max} value={v} onChange={(e) => set(Number(e.target.value))} />
          </label>
        ))}
        <p className="text-xs leading-relaxed text-faint">
          Members are modelled as independent. <Tip term="Binomial model">P(at least k of n) = sum over i from k to n of C(n, i) p^i (1 - p)^(n - i).</Tip>
        </p>
      </div>
      <div className="grid gap-5">
        <LineChart
          xLabel="threshold k"
          yLabel="probability %"
          format={(v) => `${Math.round(v)}`}
          series={[
            { name: "Can unlock when needed", points: rows.map((r) => ({ x: r.k, y: r.unlock })) },
            { name: "Attackers reach threshold", points: rows.map((r) => ({ x: r.k, y: r.breach })) },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          {rows.map((r) => (
            <motion.div layout key={r.k} className={`rounded-[10px] border px-3 py-2 text-xs ${r.k === 3 && n === 5 ? "border-accent bg-accent-soft" : "border-line bg-raised"}`}>
              <div className="font-mono text-ink">
                k = {r.k}
              </div>
              <div className="text-muted">unlock {r.unlock.toFixed(1)}%</div>
              <div className="text-muted">breach {r.breach < 0.01 ? r.breach.toExponential(1) : r.breach.toFixed(2)}%</div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Benchmarks() {
  const [st, run] = useAsync();
  const go = () => run(() => api("/api/bench", { method: "POST" }));
  useEffect(() => {
    go();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const d = st.data;
  const byN = (n) => (d ? d.shamir.filter((r) => r.n === n).map((r) => ({ x: r.k, y: r.combine_ms })) : []);
  const splitK3 = d ? d.shamir.filter((r) => r.k === 3).map((r) => ({ x: r.n, y: r.split_ms })) : [];
  return (
    <section className="mt-16 grid gap-6" data-tour="bench">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid max-w-[65ch] gap-2">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Measured cost</h2>
          <p className="text-sm text-muted">Median of 5 runs on the live server. Combining is dominated by field inversions, so it grows with k, not n.</p>
        </div>
        <Button variant="secondary" onClick={go} loading={st.loading}>
          <PlayIcon size={16} /> Run again
        </Button>
      </div>
      <ErrorNote error={st.error} />
      {!d && st.loading && <Skeleton className="h-72" />}
      {d && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="panel p-6">
            <h3 className="mb-4 text-sm font-semibold text-ink">Reconstruct time vs k</h3>
            <LineChart xLabel="threshold k" yLabel="combine ms" format={(v) => v.toFixed(1)} series={[{ name: "n = 16", points: byN(16) }, { name: "n = 8", points: byN(8) }]} />
          </div>
          <div className="panel p-6">
            <h3 className="mb-4 text-sm font-semibold text-ink">Dealing time vs n (k = 3)</h3>
            <LineChart xLabel="members n" yLabel="split ms" format={(v) => v.toFixed(2)} series={[{ name: "split", points: splitK3 }]} />
          </div>
          <div className="panel p-6 lg:col-span-2">
            <h3 className="mb-4 text-sm font-semibold text-ink">Per-operation detail</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {d.shamir
                .filter((r) => [5, 16].includes(r.n))
                .map((r) => (
                  <div key={`${r.k}-${r.n}`} className="rounded-[10px] border border-line bg-raised p-3 text-xs">
                    <div className="font-mono text-sm text-ink">
                      {r.k} of {r.n}
                    </div>
                    <div className="mt-1 text-muted">split {r.split_ms} ms</div>
                    <div className="text-muted">combine {r.combine_ms} ms</div>
                    <div className="text-muted">verify {r.verify_ms} ms</div>
                    <div className="text-faint">{r.total_share_bytes} B of shares</div>
                  </div>
                ))}
            </div>
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted">
              {d.aes_gcm.map((a) => (
                <span key={a.bytes}>
                  AES-GCM {a.bytes >= 1048576 ? "1 MiB" : a.bytes >= 1024 ? `${a.bytes / 1024} KiB` : `${a.bytes} B`}: <span className="font-mono text-ink">{a.roundtrip_ms} ms</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
