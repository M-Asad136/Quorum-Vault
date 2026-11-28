import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRightIcon, ArrowsClockwiseIcon, DetectiveIcon, FingerprintIcon, TimerIcon } from "@phosphor-icons/react";
import HeroVault from "../components/HeroVault";
import ProcessExplainer from "../components/ProcessExplainer";
import { Reveal } from "../components/ui";
import { Tip } from "../components/Tip";
import { usePageTour } from "../components/Tour";

const TOUR = [
  { target: '[data-tour="hero"]', title: "Welcome to Quorum Vault", body: "This app protects a secret with a master key that no single person holds. Five board members each get one share; any three can unlock." },
  { target: '[data-tour="explainer"]', title: "Watch the math", body: "This walkthrough animates every step: key generation, splitting, why two shares fail, and how three rebuild the key. Click a step or let it play." },
  { target: '[data-tour="guarantees"]', title: "What the system promises", body: "Each guarantee is backed by code you can test in the Attack lab." },
  { target: '[data-tour="cta"]', title: "Try it yourself", body: "Create a vault, hand out the shares, then open an unlock ceremony. You can play all five members from one browser or share the link." },
];

export default function Home() {
  usePageTour("home", TOUR);
  const reduce = useReducedMotion();
  const enter = (d) => (reduce ? {} : { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.7, delay: d, ease: [0.16, 1, 0.3, 1] } });

  return (
    <>
      <section className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-[1280px] items-center gap-10 px-4 pt-10 pb-16 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] md:px-8 md:pt-16" data-tour="hero">
        <div className="grid max-w-[600px] gap-7">
          <motion.h1 {...enter(0)} className="text-4xl leading-[1.04] font-semibold tracking-tighter text-ink md:text-5xl lg:text-6xl">
            Three of five keys.
            <br />
            One vault.
          </motion.h1>
          <motion.p {...enter(0.1)} className="max-w-[46ch] text-lg leading-relaxed text-muted">
            Split a master key among five board members with Shamir's Secret Sharing. Any three unlock it. Two learn nothing.
          </motion.p>
          <motion.div {...enter(0.2)} className="flex flex-wrap gap-3">
            <Link to="/vaults" className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-medium text-accent-ink transition-transform active:scale-[0.98]">
              Create a vault <ArrowRightIcon size={16} />
            </Link>
            <a href="#how" className="inline-flex h-11 items-center rounded-full border border-line-strong bg-raised px-5 text-sm font-medium text-ink transition-transform hover:border-ink/40 active:scale-[0.98]">
              See how it works
            </a>
          </motion.div>
        </div>
        <motion.div initial={reduce ? false : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.9, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}>
          <HeroVault />
        </motion.div>
      </section>

      <section id="how" className="mx-auto max-w-[1280px] scroll-mt-20 px-4 py-16 md:px-8 md:py-24">
        <Reveal className="mb-10 grid max-w-[65ch] gap-3">
          <h2 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">From one key to five shares and back</h2>
          <p className="leading-relaxed text-muted">
            A <Tip term="(k, n) threshold scheme">n people each hold a share. Any k of them together can rebuild the secret. Any k - 1 of them together learn nothing at all about it.</Tip> built
            on polynomial interpolation. Here k = 3 and n = 5.
          </p>
        </Reveal>
        <ProcessExplainer />
      </section>

      <section className="mx-auto max-w-[1280px] px-4 py-16 md:px-8" data-tour="guarantees">
        <Reveal className="mb-10 max-w-[65ch]">
          <h2 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">What holds under attack</h2>
        </Reveal>
        <div className="grid gap-4 md:grid-cols-6 md:grid-rows-[auto_auto]">
          <Reveal className="md:col-span-4">
            <div className="relative h-full overflow-hidden rounded-2xl bg-accent p-7 text-accent-ink md:p-9">
              <div className="grid-paper absolute inset-0 opacity-[0.12] mix-blend-multiply" />
              <DetectiveIcon size={28} weight="bold" className="relative" />
              <h3 className="relative mt-6 text-2xl font-semibold tracking-tight">Two stolen shares reveal nothing</h3>
              <p className="relative mt-2 max-w-[48ch] leading-relaxed opacity-85">
                Below the threshold every possible key is equally consistent with what the attacker holds. Brute force means guessing all 2^256 keys.
              </p>
            </div>
          </Reveal>
          <Reveal className="md:col-span-2" delay={0.06}>
            <div className="panel h-full p-7">
              <FingerprintIcon size={26} className="text-accent-text" />
              <h3 className="mt-6 text-lg font-semibold text-ink">Forged shares are caught</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">Every share carries an HMAC tag checked in constant time before it touches the key.</p>
            </div>
          </Reveal>
          <Reveal className="md:col-span-3" delay={0.1}>
            <div className="panel grid-paper h-full p-7">
              <TimerIcon size={26} className="text-accent-text" />
              <h3 className="mt-6 text-lg font-semibold text-ink">The key lives for milliseconds</h3>
              <p className="mt-2 max-w-[44ch] text-sm leading-relaxed text-muted">
                Shares stay in memory only during a time-boxed ceremony. The rebuilt key is used once, then overwritten.
              </p>
            </div>
          </Reveal>
          <Reveal className="md:col-span-3" delay={0.14}>
            <div className="h-full rounded-2xl border border-line bg-raised p-7">
              <ArrowsClockwiseIcon size={26} className="text-accent-text" />
              <h3 className="mt-6 text-lg font-semibold text-ink">Old shares die on rotation</h3>
              <p className="mt-2 max-w-[44ch] text-sm leading-relaxed text-muted">
                Removing a board member re-keys the vault under a new epoch. Every earlier share stops working at once.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-[1280px] px-4 pt-8 md:px-8" data-tour="cta">
        <Reveal>
          <div className="panel flex flex-col items-start justify-between gap-6 p-8 md:flex-row md:items-center md:p-10">
            <div className="grid max-w-[56ch] gap-2">
              <h2 className="text-2xl font-semibold tracking-tight text-ink">Break it before your examiner does</h2>
              <p className="leading-relaxed text-muted">The Attack lab runs four real attacks against throwaway secrets, each beside its patch.</p>
            </div>
            <Link to="/lab" className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-line-strong bg-raised px-5 text-sm font-medium text-ink hover:border-ink/40">
              Open the Attack lab <ArrowRightIcon size={16} />
            </Link>
          </div>
        </Reveal>
      </section>
    </>
  );
}
