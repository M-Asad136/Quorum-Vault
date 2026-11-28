import { useState } from "react";
import { motion } from "motion/react";
import { CheckIcon, DownloadSimpleIcon, EyeIcon, EyeSlashIcon, WarningIcon } from "@phosphor-icons/react";
import { CopyButton, Button } from "./ui";
import { download } from "../lib/hooks";

/** One envelope per member. Shares are shown exactly once. */
export default function ShareReveal({ vault, shares }) {
  const [handed, setHanded] = useState({});
  const [shown, setShown] = useState({});
  const count = Object.values(handed).filter(Boolean).length;

  return (
    <div className="grid gap-5">
      <div className="flex items-start gap-3 rounded-2xl border border-accent/40 bg-accent-soft p-4 text-sm text-ink">
        <WarningIcon size={20} className="mt-0.5 shrink-0 text-accent-text" />
        <p className="leading-relaxed">
          These shares are shown <strong>once</strong>. The server kept only an HMAC tag for each, so a lost share cannot be recovered. Give each member their own share and nothing else. Any{" "}
          <strong>{vault.k}</strong> of these <strong>{shares.length}</strong> open the vault.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {shares.map((s, i) => (
          <motion.div
            key={s.index}
            initial={{ opacity: 0, y: 18, rotate: -1.5 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={{ delay: 0.12 * i, type: "spring", stiffness: 140, damping: 18 }}
            className={`panel grid gap-3 p-4 ${handed[s.index] ? "opacity-70" : ""}`}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-ink">{s.member}</div>
                <div className="font-mono text-xs text-faint">seat {s.index}, epoch {vault.epoch}</div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
                <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={!!handed[s.index]} onChange={(e) => setHanded({ ...handed, [s.index]: e.target.checked })} />
                Handed over
              </label>
            </div>
            <div className="relative rounded-[10px] border border-line bg-bg px-3 py-2.5 font-mono text-[11.5px] leading-relaxed break-all text-ink">
              <span className={shown[s.index] ? "" : "blur-[5px] select-none"}>{s.share}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="small" type="button" onClick={() => setShown({ ...shown, [s.index]: !shown[s.index] })}>
                {shown[s.index] ? <EyeSlashIcon size={16} /> : <EyeIcon size={16} />}
                {shown[s.index] ? "Hide" : "Reveal"}
              </Button>
              <CopyButton text={s.share} />
              <Button
                variant="small"
                type="button"
                onClick={() =>
                  download(
                    `${vault.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-seat${s.index}-${s.member.split(" ")[0].toLowerCase()}.txt`,
                    `Quorum Vault share\nVault: ${vault.name} (${vault.id})\nHolder: ${s.member}, seat ${s.index}\nThreshold: ${vault.k} of ${shares.length}\nEpoch: ${vault.epoch}\n\n${s.share}\n\nKeep this offline. Anyone holding ${vault.k} shares can open the vault.\n`
                  )
                }
              >
                <DownloadSimpleIcon size={16} /> Download
              </Button>
            </div>
          </motion.div>
        ))}
      </div>
      <p className="flex items-center gap-2 text-sm text-muted">
        <CheckIcon size={16} className={count === shares.length ? "text-ok" : "text-faint"} />
        {count} of {shares.length} shares marked as handed over
      </p>
    </div>
  );
}
