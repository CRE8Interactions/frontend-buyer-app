"use client";

/**
 * The team account's own front door: one compact card in the team's colour. The next game as a countdown, the matchup
 * poster, and the season as a row of dots. The whole card opens that game's ticket (code, seats, send and sell),
 * so nothing here only scrolls to another card.
 */
import { motion, useReducedMotion } from "framer-motion";
import { CaretRight } from "@phosphor-icons/react";
import { PACKAGES, type WalletEvent } from "@/lib/walletDemo";
import { TEAMS } from "@/app/[slug]/teams";
import { copyFor } from "@/lib/teamProfile";
import { EASE_OUT } from "@/lib/motion";

export default function TeamHero({ team, next, onOpen }: { team: string; next?: WalletEvent; onOpen: () => void }) {
  const reduce = useReducedMotion();
  const t = TEAMS[team];
  const copy = copyFor(team);
  const games = PACKAGES.find((p) => p.team === team)?.games ?? [];
  const ahead = games.filter((g) => g.state === "upcoming").length;
  const opp = next ? next.title.replace(/^.*? vs\.? /, "") : "";
  const days = next?.inDays ?? 0;
  const rise = (i: number) => (reduce ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, ease: EASE_OUT, delay: 0.04 + i * 0.06 } });

  return (
    <motion.button type="button" onClick={onOpen} disabled={!next} aria-label={next ? `Open tickets for ${next.title}` : undefined} {...rise(0)}
      className="group relative isolate flex w-full items-stretch gap-5 overflow-hidden rounded-[28px] p-4 pl-6 text-left transition-transform active:scale-[.99] max-sm:flex-col sm:p-5 sm:pl-8"
      style={{ background: "var(--t)", color: "var(--on-t)" }}>
      <span aria-hidden className="absolute inset-0 -z-10 opacity-[.08]" style={{ backgroundImage: "repeating-linear-gradient(115deg,currentColor 0 2px,transparent 2px 22px)" }} />
      <span aria-hidden className="absolute -left-20 -top-24 -z-10 size-72 rounded-full opacity-25 blur-3xl" style={{ background: "var(--on-t)" }} />

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-4 py-1.5 max-sm:pr-2">
        <span className="inline-flex w-fit items-center gap-2 rounded-full py-1 pl-1 pr-3 text-[13px] font-medium" style={{ background: "color-mix(in srgb,var(--on-t) 16%,transparent)" }}>
          {t && <img src={t.logo} alt="" className="size-5 rounded-full bg-white object-contain p-px" />}
          {copy.short} season member
        </span>
        <div>
          {next ? (
            <>
              <h1 className="text-[clamp(30px,4.4vw,48px)] font-semibold leading-none tracking-[-0.04em]">
                {days === 0 ? "Tonight." : <>{days} <span className="opacity-70">{days === 1 ? "day" : "days"} to go</span></>}
              </h1>
              <p className="mt-2 text-[15px] font-medium">vs. {opp}<span className="font-normal opacity-75"> · {next.date} · {next.time}</span></p>
            </>
          ) : (
            <h1 className="text-[clamp(28px,4vw,44px)] font-semibold leading-none tracking-[-0.04em]">{copy.welcome}</h1>
          )}
        </div>
        {games.length > 0 && (
          <div className="flex items-center gap-3">
            <ul className="flex w-40 gap-1" aria-label="Season games">
              {games.map((g) => (
                <li key={g.id} title={`${g.title} · ${g.date}`} className="h-1.5 flex-1 rounded-full" style={{ background: "var(--on-t)", opacity: g.state === "upcoming" ? 1 : g.state === "attended" ? 0.55 : 0.25 }} />
              ))}
            </ul>
            <span className="text-[13px] opacity-80">{ahead} of {games.length} games ahead</span>
          </div>
        )}
        <span className="inline-flex h-10 w-fit items-center gap-1 rounded-full pl-5 pr-4 text-[15px] font-semibold transition-transform group-active:scale-[.97]" style={{ background: "var(--on-t)", color: "var(--t)" }}>
          Open tickets<CaretRight weight="bold" className="size-3.5" />
        </span>
      </div>

      {next && (
        <div aria-hidden className="relative flex shrink-0 items-center justify-center gap-3 self-center py-1 max-sm:order-first max-sm:self-start max-sm:justify-start max-sm:pl-1 sm:w-[300px]">
          {[t?.crest?.replace(/\.png$/, "-card.png"), next.art ?? next.crest].map((src, i) => (
            <span key={i} className={`contents`}>
              {i === 1 && <span className="z-10 -mx-5 grid size-9 place-items-center rounded-full bg-[#0a0508] text-[13px] font-semibold text-white shadow-[0_0_0_1.5px_rgb(255_255_255/.9),0_10px_30px_-8px_rgb(0_0_0/.5)]">vs</span>}
              <span className={`grid size-[84px] shrink-0 sm:size-[112px] place-items-center overflow-hidden rounded-[18px] bg-white shadow-[0_0_0_1.5px_#fff,0_14px_26px_-10px_rgb(0_0_0/.6)] sm:rounded-[22px] ${i === 0 ? "-rotate-6" : "rotate-6"}`}>
                {src && <img src={src} alt="" className="size-[calc(100%-4px)] rounded-[16px] object-cover" />}
              </span>
            </span>
          ))}
        </div>
      )}
    </motion.button>
  );
}
