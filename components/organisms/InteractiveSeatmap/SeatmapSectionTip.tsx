"use client";

import { useEffect, useMemo, useState } from "react";
import { secName } from "@/lib/secName";
import FloatingCard from "./FloatingCard";
import { money } from "@/lib/money";
import useSeatmapStore from "@/stores/seatmapStore";


export type SectionTipTarget = { sectionId: string; x: number; y: number } | null;

/* The tip that follows the pointer over a section (taken from the map player's section tooltip, adjusted to this map): the section's name on top, then
   "From ● $41.97" with a dot that says whether seats are left (green: seats, amber: a few left, red: sold out). A glass card that hugs its text. */
export default function SeatmapSectionTip({ target, preview }: { target: SectionTipTarget; preview?: (section: string) => string | null }) {
  const data = useSeatmapStore((s) => s.data);
  const seatLookup = useSeatmapStore((s) => s.seatLookupTable);
  const sectionLookup = useSeatmapStore((s) => s.sectionLookupTable);
  const filter = useSeatmapStore((s) => s.sectionFilter);

  const info = useMemo(() => {
    if (!target || !data?.sections) return null;
    const sec = data.sections[target.sectionId];
    if (!sec) return null;
    const prices: number[] = [];
    const ga = sectionLookup[target.sectionId];
    if (ga?.length) ga.forEach((g) => { if (typeof g.price === "number") prices.push(g.price); });
    else for (const rid of sec.rows ?? []) for (const id of data.rows?.[rid]?.seats ?? []) {
      const g = seatLookup[String(id)];
      if (g && typeof g.price === "number") prices.push(g.price);
    }
    const name = String(sec.sectionNumber ?? target.sectionId);
    /* a code like MAROON_PARTY_DECK reads as words: underscores become spaces and a name shouted in capitals is set in sentence case; then the one section-naming rule (lib/secName.ts) */
    const words = name.replace(/_/g, " ").trim();
    const nice = words.length > 3 && words === words.toUpperCase() ? words.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : words;
    const label = secName(nice);
    const key = name;
    const lo = prices.length ? Math.min(...prices) : null;
    return { label, key, from: lo, fixed: prices.length > 0 && Math.max(...prices) === lo, left: prices.length };
  }, [target, data, seatLookup, sectionLookup]);

  /* the venue's own picture of the section, when the page has one: it fades in once it has loaded and is left out when there is none */
  const src = info && preview ? preview(info.key) : null;
  const [shown, setShown] = useState(false);
  const [bad, setBad] = useState(false);
  useEffect(() => { setShown(false); setBad(false); }, [src]);

  if (!target || !info) return null;
  const w = typeof window === "undefined" ? 1200 : window.innerWidth;
  /* a section the page's filter hides still has seats, so it is not "sold out": it says what the filter leaves out */
  const filtered = info.left === 0 && !!filter?.hidden[target.sectionId];
  const state = filtered ? "filtered" : info.left === 0 ? "sold" : info.left <= 8 ? "few" : "ok";
  const dot = state === "filtered" ? "bg-h-foreground/40" : state === "sold" ? "bg-[#b3382c]" : state === "few" ? "bg-[#f5a524]" : "bg-[#97dd62]";
  const withPicture = Boolean(src) && !bad;
  const cardW = Math.min(withPicture ? 272 : 232, w - 16);
  /* the card that follows the pointer: the venue's picture of the section on top, the full name under it (a long one wraps, nothing is cut), then "From ● $41.97" */
  const card = (
    <div
      aria-hidden
      className="pointer-events-none grid grid-cols-[auto_minmax(0,1fr)] items-center justify-start gap-x-1.5 gap-y-1 rounded-[20px] glass glass-panel p-2 text-h-foreground [--glass-fill-panel:color-mix(in_oklab,var(--h-overlay)_96%,transparent)] [animation:bt-tip-in_140ms_var(--e-out,cubic-bezier(0.23,1,0.32,1))_both] motion-reduce:animate-none"
      style={{ width: cardW }}
    >
      {withPicture ? (
        <span className="relative col-span-2 block aspect-[16/10] overflow-hidden rounded-[14px] bg-h-default">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src!} alt="" decoding="async" onLoad={() => setShown(true)} onError={() => setBad(true)} className={`absolute inset-0 size-full object-cover transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`} />
        </span>
      ) : null}
      <span className="col-span-2 px-2 pt-1 text-base font-semibold leading-[22px] tracking-[-0.01em] tabular-nums [overflow-wrap:anywhere]">{info.label}</span>
      {state === "sold" || state === "filtered" ? (
        <strong className="col-span-2 flex items-center gap-2 px-2 pb-1 text-sm font-medium text-h-foreground/80"><i className={`size-2 shrink-0 rounded-full ${dot}`} />{state === "filtered" ? filter!.reason : "Sold out"}</strong>
      ) : (
        <>
          {info.fixed && state !== "few" ? null : <span className="whitespace-nowrap pb-1 pl-2 text-sm font-medium text-h-foreground/75">{state === "few" ? (info.fixed ? "Few left" : "Few left from") : "From"}</span>}
          <strong className={`flex items-center gap-2 pb-1 pr-2 text-sm font-medium tabular-nums ${info.fixed && state !== "few" ? "col-span-2 pl-2" : ""}`}><i className={`size-2 shrink-0 rounded-full ${dot}`} />{info.from === null ? "Price pending" : money(info.from)}</strong>
        </>
      )}
    </div>
  );
  return <FloatingCard x={target.x} y={target.y} pointerEvents="none">{card}</FloatingCard>;
}
