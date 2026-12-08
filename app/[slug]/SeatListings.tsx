"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { createPortal } from "react-dom";
import { AnimatePresence, animate, motion, useDragControls, useMotionValue, useReducedMotion, type PanInfo } from "framer-motion";
import { ArrowRight, ArrowsClockwise, ArrowsOut, CaretDown, Eye, CaretLeft, CaretRight, CaretUp, Check, Crosshair, ListBullets, MapPin, Sparkle, Tag, Ticket, Wheelchair, X } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import { NumberStepper, NumberStepperDecrementButton, NumberStepperGroup, NumberStepperIncrementButton, NumberStepperValue } from "@/components/ui/number-stepper";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { sectionImageIdentifiers } from "@/lib/seatView";
import { money } from "./Checkout";
import useFiltersStore from "@/stores/filtersStore";
import { priceIncludes } from "@/lib/priceNote";
import { floatHost } from "@/components/organisms/InteractiveSeatmap/FloatingCard";
import { seatNumberOf, seatsAt, slideMax, type Listing, type ListingSort } from "./SeasonSeatmap";

/* The listings: every place to sit that fits the filters, as a list to go with the map, for the people who buy from a list and not from a map. Each one shows the venue's own picture of the
   view from that section, where it is, what it costs and what kind of seat it is, with a badge when it is the best match, the cheapest or the closest to the action. Tapping one opens it:
   the list slides away for a closer look (bigger pictures, your exact seats, a slider to move them along the row, why this one) and the map flies to the seats. On a phone the list is a sheet
   over the map that rests low, opens to half or all of the screen, folds to a slim bar, and is dragged by its handle; on a wide screen it is a panel beside the map. */

/** mini: just the count and a way back (the map has the whole screen); peek: one listing; half; full. On a wide screen only mini (the panel folded away) and the rest (the panel open) apply. */
export type Snap = "mini" | "peek" | "half" | "full";
const SPRING = { duration: 0.38, ease: [0.23, 1, 0.32, 1] } as const; /* same length and curve as the map glide, so both settle together */
const EASE = [0.23, 1, 0.32, 1] as const;
/** how much of the sheet shows at rest on a phone: the handle, the count, one listing and the footer */
export const PEEK = 316;
/** minimized: the handle and the count above the footer */
export const MINI = 142;

/** the home-indicator room at the bottom of a notched phone (0 elsewhere), read once */
export function useSafeBottom() {
  const [px, setPx] = useState(0);
  useEffect(() => {
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;visibility:hidden;padding-bottom:env(safe-area-inset-bottom, 0px)";
    document.body.appendChild(el);
    setPx(parseFloat(getComputedStyle(el).paddingBottom) || 0);
    el.remove();
  }, []);
  return px;
}

/** how much of the screen the sheet covers from the bottom in each state, so the map can be zoomed into what is left above it */
export function sheetCover(snap: Snap, vh: number, safe: number) {
  return snap === "mini" ? MINI + safe : snap === "peek" ? PEEK + safe : Math.round(vh * 0.54);
}

/** the address of the venue's view from a section (what the listing cards and the map's hover card show), or null when the venue is not known */
export function sectionPreviewSrc(venueSlug: string | undefined, section: string): string | null {
  const id = sectionImageIdentifiers(null, section).find((x) => /^[a-z0-9-]+$/.test(x));
  return venueSlug && id ? `/api/seat-view/?venue=${encodeURIComponent(venueSlug)}&section=${encodeURIComponent(id)}&type=seat-view&w=480` : null;
}

/* the venue's picture of a section: the view from the seats, else the section on the venue map, else a plain tile with the section on it */
function useSectionPictures(venueSlug: string | undefined, section: string) {
  const id = useMemo(() => sectionImageIdentifiers(null, section).find((x) => /^[a-z0-9-]+$/.test(x)), [section]);
  const [bad, setBad] = useState<string[]>([]);
  useEffect(() => setBad([]), [id, venueSlug]);
  const src = (t: "seat-view" | "highlights", w: number) => `/api/seat-view/?venue=${encodeURIComponent(venueSlug ?? "")}&section=${encodeURIComponent(id ?? "")}&type=${t}&w=${w}`;
  const all = id && venueSlug ? [{ k: "view", t: "seat-view" as const, alt: `The view from section ${section}` }, { k: "where", t: "highlights" as const, alt: `Section ${section} on the venue map` }] : [];
  return { slides: all.filter((s) => !bad.includes(s.k)), src, drop: (k: string) => setBad((b) => (b.includes(k) ? b : [...b, k])) };
}

function SectionTile({ section }: { section: string }) {
  return (
    <span className="grid justify-items-center gap-0.5 leading-none text-h-foreground/70">
      <MapPin weight="bold" className="size-4" />
      <b className="text-lg font-semibold tabular-nums">{section}</b>
    </span>
  );
}

/* the small picture on a listing (the whole card is one button, so the picture carries no controls of its own; the carousel is in the opened listing) */
function ViewThumb({ venueSlug, section, badge }: { venueSlug?: string; section: string; badge?: string }) {
  const { slides, src, drop } = useSectionPictures(venueSlug, section);
  const [loaded, setLoaded] = useState(false);
  const first = slides[0];
  useEffect(() => setLoaded(false), [first?.k, section]);
  return (
    <span className="relative isolate grid aspect-[4/3] w-[104px] shrink-0 place-items-center overflow-hidden rounded-[16px] bg-[color-mix(in_oklab,var(--t,var(--green))_16%,var(--h-default))] max-[380px]:w-[88px]" aria-hidden>
      {first ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={first.k} src={src(first.t, 480)} alt="" loading="lazy" decoding="async" onLoad={() => setLoaded(true)} onError={() => drop(first.k)}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`} />
      ) : null}
      {!first || !loaded ? <SectionTile section={section} /> : null}
      {badge ? <span className="absolute left-1.5 top-1.5 max-w-[calc(100%-12px)] truncate rounded-full bg-[var(--t,var(--green))] px-1.5 py-1 text-[12px] font-semibold leading-none text-white">{badge}</span> : null}
    </span>
  );
}

const TAG = "inline-flex items-center gap-1 rounded-full bg-h-default [:root[data-nt=light]_&]:bg-black/[0.045] px-2.5 py-1.5 text-[13px] font-medium leading-none text-h-foreground/80";

/** the tags that say what kind of seat a listing is */
function Tags({ l, extra = [] }: { l: Listing; extra?: string[] }) {
  const offers = l.kinds.filter((k) => k.startsWith("offer:")).map((k) => k.slice(6));
  return (
    <span className="flex flex-wrap gap-1">
      {l.kinds.includes("resale") ? <span className={TAG}><ArrowsClockwise weight="bold" className="size-3 text-[#E06C35]" aria-hidden />Resale</span> : null}
      {l.parts ? <span className={TAG}>{l.parts.length} rows</span> : null}
      {offers.map((o) => <span key={o} className={TAG}><Tag weight="bold" className="size-3" aria-hidden />{o}</span>)}
      {extra.map((e) => <span key={e} className={TAG}><Sparkle weight="bold" className="size-3 text-[var(--t,var(--green))]" aria-hidden />{e}</span>)}
    </span>
  );
}

function ListingCard({ l, selected, viewed, lit, onHover, badges, unit, venueSlug, party, onPick, still }: { l: Listing; selected: boolean; viewed?: boolean; lit?: boolean; onHover?: (on: boolean) => void; badges: string[]; unit: string; venueSlug?: string; party: number; onPick: () => void; still: boolean }) {
  return (
    /* a listing glides to its new place when the sort or a filter changes, and rises in when it first shows */
    <motion.li layout={still ? false : "position"} initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={SPRING}>
      <button
        type="button" onClick={onPick}
        onPointerEnter={() => onHover?.(true)} onPointerLeave={() => onHover?.(false)} onFocus={() => onHover?.(true)} onBlur={() => onHover?.(false)}
        aria-label={`Section ${l.section}, ${l.row.toLowerCase()}, seats ${l.seats}, ${money(l.price)} ${unit}. Open it`}
        className={`group relative grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[22px] p-2 pr-3.5 text-left outline-none transition-[transform,background-color,box-shadow] duration-150 [transition-timing-function:var(--e-out)] active:scale-[0.985] focus-visible:shadow-[0_0_0_2px_var(--h-focus)] ${lit ? "bg-[color-mix(in_oklab,var(--h-foreground)_12%,transparent)] shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--h-foreground)_35%,transparent)]" : "bg-[color-mix(in_oklab,var(--h-foreground)_6%,transparent)] [:root[data-nt=light]_&]:bg-white [:root[data-nt=light]_&]:shadow-[inset_0_0_0_1px_rgb(0_0_0/0.05)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[color-mix(in_oklab,var(--h-foreground)_10%,transparent)]"}`}
      >
        <ViewThumb venueSlug={venueSlug} section={l.section} badge={badges[0]} />
        <span className="grid min-w-0 gap-1 leading-tight">
          <b className="truncate text-[16px] font-semibold tracking-[-0.015em]">Sec {l.section} · {l.row}</b>
          <span className="truncate text-[14px] text-h-foreground/70">{l.parts ? "Seats" : party === 1 ? "Seat" : "Seats"} {l.seats}{!l.parts && l.open > party ? ` · ${l.open} open` : ""}</span>
          <Tags l={l} extra={badges.slice(1)} />
        </span>
        <span className="grid justify-items-end gap-0.5 whitespace-nowrap leading-none tabular-nums">
          <b className="text-[19px] font-semibold tracking-[-0.025em]">{money(l.price)}</b>
          <small className="text-[14px] text-h-foreground/70">{unit}</small>
          <CaretRight weight="bold" className="mt-1.5 size-3.5 text-h-foreground/40" aria-hidden />
        </span>
      </button>
    </motion.li>
  );
}

/* a picture opened full size: the venue's view of the section on a dark layer, arrows and keys to go through them, a tap on the dark or Escape to close */
function Lightbox({ slides, src, index, onIndex, onClose }: { slides: { k: string; t: "seat-view" | "highlights"; alt: string }[]; src: (t: "seat-view" | "highlights", w: number) => string; index: number; onIndex: (n: number) => void; onClose: () => void }) {
  const reduce = useReducedMotion() ?? false;
  const host = floatHost();
  const go = (d: number) => onIndex((index + d + slides.length) % slides.length);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); else if (e.key === "ArrowRight" && slides.length > 1) go(1); else if (e.key === "ArrowLeft" && slides.length > 1) go(-1); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const s = slides[index];
  const node = (
    <motion.div role="dialog" aria-modal="true" aria-label={s.alt} className="fixed inset-0 z-[3000] grid place-items-center bg-black/88 p-4 backdrop-blur-md" onClick={onClose}
      initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease: EASE }}>
      <motion.div className="relative grid max-h-full w-full max-w-[min(1200px,100%)] place-items-center" onClick={(e) => e.stopPropagation()}
        initial={reduce ? false : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.26, ease: EASE }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={s.k} src={src(s.t, 1400)} alt={s.alt} className="max-h-[calc(100dvh-8rem)] w-auto max-w-full rounded-[22px] object-contain shadow-[0_30px_80px_-20px_rgb(0_0_0/0.8)]" />
        <p className="m-0 mt-3 flex items-center gap-3 text-[15px] font-medium text-white/85">{s.k === "view" ? "View from the seats" : "On the map"}{slides.length > 1 ? <span className="tabular-nums text-white/55">{index + 1} / {slides.length}</span> : null}</p>
      </motion.div>
      <button type="button" aria-label="Close the picture" onClick={onClose} className="absolute right-4 top-4 grid size-11 place-items-center rounded-full bg-white/12 text-white outline-none transition-[background-color,transform] duration-150 hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white active:scale-95"><X weight="bold" className="size-5" aria-hidden /></button>
      {slides.length > 1 ? (
        <>
          <button type="button" aria-label="Previous picture" onClick={(e) => { e.stopPropagation(); go(-1); }} className="absolute left-4 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/12 text-white outline-none transition-[background-color,transform] duration-150 hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white active:scale-95"><CaretLeft weight="bold" className="size-5" aria-hidden /></button>
          <button type="button" aria-label="Next picture" onClick={(e) => { e.stopPropagation(); go(1); }} className="absolute right-4 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/12 text-white outline-none transition-[background-color,transform] duration-150 hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white active:scale-95"><CaretRight weight="bold" className="size-5" aria-hidden /></button>
        </>
      ) : null}
    </motion.div>
  );
  return host ? createPortal(node, host) : node;
}

/* One picture of the carousel, as in the map player's seat card: the picture follows the pointer in a small tilt and grows a little while the pointer is on it, settling back slowly when it leaves; a glass label sits bottom left and goes solid under the pointer. */
function ViewSlide({ label, icon, src, bad, onOpen, contain }: { label: string; icon: ReactNode; src: string; bad: () => void; onOpen: () => void; contain?: boolean }) {
  const shot = useRef<HTMLSpanElement>(null);
  const [ready, setReady] = useState(false);
  const rest = "perspective(700px) rotateX(0deg) rotateY(0deg) scale(1.001)";
  const tilt = (e: React.MouseEvent<HTMLButtonElement>) => {
    const el = shot.current;
    if (!el || !ready) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1;
    el.style.transitionDuration = "450ms";
    el.style.transform = `perspective(700px) rotateX(${y * -3}deg) rotateY(${x * 4}deg) translate(${x * -6}px, ${y * -4}px) scale(1.09)`;
  };
  const leave = () => { const el = shot.current; if (!el) return; el.style.transitionDuration = "700ms"; el.style.transform = rest; };
  return (
    <button type="button" aria-label={`Open the picture full size: ${label}`} onClick={onOpen} onMouseMove={tilt} onMouseLeave={leave}
      className={`group/slide relative block size-full flex-[0_0_100%] cursor-pointer snap-start overflow-hidden border-0 p-0 text-left outline-none [scroll-snap-stop:always] focus-visible:shadow-[inset_0_0_0_2px_var(--h-focus)] ${contain ? "bg-[#f3f5f7]" : "bg-transparent"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="hidden" onLoad={() => setReady(true)} onError={bad} />
      <span ref={shot} aria-hidden className={`absolute inset-0 bg-center bg-no-repeat transition-[transform,opacity] duration-700 [transition-timing-function:cubic-bezier(.22,1,.36,1)] will-change-transform ${contain ? "bg-contain" : "bg-cover"} ${ready ? "opacity-100" : "opacity-0"}`} style={{ backgroundImage: ready ? `url("${src}")` : undefined, transform: rest }} />
      <span className="absolute bottom-3 left-3 inline-flex h-8 max-w-[calc(100%-72px)] items-center gap-2 overflow-hidden text-ellipsis whitespace-nowrap rounded-full glass glass-float px-3 text-[13px] font-medium leading-4 text-h-foreground transition-[background-color] duration-150 [--glass-fill-float:color-mix(in_oklab,var(--h-overlay)_88%,transparent)] group-hover/slide:[--glass-fill-float:var(--h-background)]">{icon}{label}</span>
    </button>
  );
}

/* the pictures of a section at the top of a listing, the way the map player's seat card shows its pictures: a row that snaps picture by picture (drag, swipe or scroll), a round arrow on each side that goes away at the first and last picture, and dots at the bottom right that stretch for the one you are on */
export function Pictures({ venueSlug, section, tall }: { venueSlug?: string; section: string; tall?: boolean }) {
  const { slides, src, drop } = useSectionPictures(venueSlug, section);
  const [big, setBig] = useState<number | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const reduce = useReducedMotion() ?? false;
  const mark = () => {
    const t = track.current;
    if (!t) return 0;
    const i = Math.min(slides.length - 1, Math.max(0, Math.round(t.scrollLeft / Math.max(1, t.clientWidth))));
    setAt(i);
    return i;
  };
  const go = (d: number) => { const t = track.current; if (!t) return; t.scrollTo({ left: (mark() + d) * t.clientWidth, behavior: reduce ? "auto" : "smooth" }); };
  if (!slides.length) return <div className="grid aspect-[16/9] place-items-center rounded-[22px] bg-[color-mix(in_oklab,var(--t,var(--green))_16%,var(--h-default))]"><SectionTile section={section} /></div>;
  const cur = Math.min(at, slides.length - 1);
  const NAV = "[&[hidden]]:!hidden absolute top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full border-0 bg-[color-mix(in_oklab,var(--h-background)_86%,transparent)] p-0 text-h-foreground outline-none backdrop-blur-[10px] transition-[scale,background-color] duration-150 [transition-timing-function:var(--e-out)] hover:bg-h-background focus-visible:shadow-[0_0_0_2px_var(--h-focus)] active:scale-[0.94]";
  return (
    <div className="relative w-full min-w-0 max-w-full overflow-hidden rounded-[22px] bg-[color-mix(in_oklab,var(--h-foreground)_8%,transparent)]" role="region" aria-roledescription="carousel" aria-label={`Pictures of section ${section}`}>
      <div ref={track} onScroll={mark} className={`flex ${tall ? "h-[360px]" : "aspect-[16/9]"} touch-pan-x snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
        onKeyDown={(e) => { if (e.key === "ArrowLeft" && cur > 0) { e.preventDefault(); go(-1); } else if (e.key === "ArrowRight" && cur < slides.length - 1) { e.preventDefault(); go(1); } }}>
        {slides.map((sl, n) => (
          <ViewSlide key={sl.k} label={sl.k === "view" ? "View from the seats" : "On the map"} contain={sl.k === "where"} src={src(sl.t, 1400)} bad={() => drop(sl.k)} onOpen={() => setBig(n)}
            icon={sl.k === "view" ? <Eye weight="bold" className="size-4 shrink-0" aria-hidden /> : <MapPin weight="bold" className="size-4 shrink-0" aria-hidden />} />
        ))}
      </div>
      {slides.length > 1 ? (
        <>
          <button type="button" className={`${NAV} left-2`} aria-label="Previous picture" hidden={cur === 0} onClick={(e) => { e.stopPropagation(); go(-1); }}><CaretLeft weight="bold" className="size-4" aria-hidden /></button>
          <button type="button" className={`${NAV} right-2`} aria-label="Next picture" hidden={cur === slides.length - 1} onClick={(e) => { e.stopPropagation(); go(1); }}><CaretRight weight="bold" className="size-4" aria-hidden /></button>
          <div aria-hidden className="pointer-events-none absolute bottom-[25px] right-3.5 flex gap-[5px]">
            {slides.map((sl, n) => <i key={sl.k} className={`h-1.5 rounded-full shadow-[0_0_0_1px_color-mix(in_oklab,var(--h-foreground)_14%,transparent)] transition-[width,background-color] duration-200 [transition-timing-function:var(--e-out)] ${n === cur ? "w-4 bg-h-background" : "w-1.5 bg-[color-mix(in_oklab,var(--h-background)_60%,transparent)]"}`} />)}
          </div>
        </>
      ) : null}
      <AnimatePresence>{big != null ? <Lightbox key="lb" slides={slides} src={src} index={big} onIndex={setBig} onClose={() => setBig(null)} /> : null}</AnimatePresence>
    </div>
  );
}

/* a listing opened: the picture first, then the place and its price, your exact seats (the row drawn seat by seat, tap or slide to choose which), how many, and why this one */
function Detail({ l, listings, party, unit, venueSlug, start, onSlide, onQty, maxQty = 8, reducedFrom, pool }: { pool?: Listing[]; reducedFrom?: number | null; maxQty?: number; l: Listing; listings: Listing[]; party: number; unit: string; venueSlug?: string; start: number; onSlide: (n: number) => void; onQty?: (n: number) => void }) {
  const included = useFiltersStore((st) => priceIncludes(st.event as Parameters<typeof priceIncludes>[0]));
  const max = slideMax(l, party);
  const held = l.exact ? l.ids.length : Math.max(1, party);
  /* keep your seats in view when they move (the arrows, the map), never while you tap inside the strip */
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current, b = el?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!el || !b) return;
    if (b.offsetLeft < el.scrollLeft + 16 || b.offsetLeft + b.offsetWidth > el.scrollLeft + el.clientWidth - 16) el.scrollTo({ left: b.offsetLeft - 24, behavior: "smooth" });
  }, [start, l.key]);
  /* price comparisons are against every listing for this group size, not just the section on show */
  const all = pool && pool.length ? pool : listings;
  const avg = all.length ? all.reduce((a, x) => a + x.price, 0) / all.length : l.price;
  const farther = listings.filter((x) => x.dist > l.dist).length;
  const diff = Math.round(l.price - avg);
  const offers = l.kinds.filter((k) => k.startsWith("offer:")).map((k) => k.slice(6));
  const resale = l.kinds.includes("resale");
  const kindName = offers[0] ?? (resale ? "Resale ticket" : "Standard ticket");
  const kindNote = offers.length ? (resale ? "Offer included, resold by a fan" : "Offer included with these seats") : resale ? "Resold by a fan, not the team" : "Official ticket from the team";
  const KindIcon = offers.length ? Tag : resale ? ArrowsClockwise : Ticket;
  const cheapest = all.length >= 2 && l.price <= Math.min(...all.map((x) => x.price));
  const closest = listings.length >= 3 && farther === listings.length - 1;
  const deal: { t: string; v: "primary" | "soft" | "secondary"; c: "success" | "info" | "default"; icon?: ReactNode } | null =
    cheapest ? { t: "Lowest price", v: "primary", c: "success", icon: <Check weight="bold" className="size-3.5" aria-hidden /> }
    : closest ? { t: "Closest to the center", v: "soft", c: "info", icon: <Crosshair weight="bold" className="size-3.5" aria-hidden /> }
    : all.length < 3 ? null
    : diff < 0 ? { t: `$${Math.abs(diff)} below average`, v: "soft", c: "success" }
    : diff === 0 ? { t: "Around the average", v: "secondary", c: "default" }
    : { t: `$${diff} above average`, v: "secondary", c: "default" };
  const vsAvg = all.length >= 3 && Math.abs(diff) >= 1 ? (diff < 0 ? `$${Math.abs(diff)} below average` : `$${diff} above average`) : "";
  const total = l.price * held;
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 px-3 pb-3">
      <Pictures venueSlug={venueSlug} section={l.section} />

      {/* the place, then what it costs */}
      <div className="grid gap-2.5 px-1 max-lg:order-first">
        {/* badges first: what kind of ticket it is, and the good news about it */}
        {resale ? (
          <ul className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0" aria-label="About these seats">
            <li><Badge variant="soft" color="warning"><ArrowsClockwise weight="bold" className="size-3.5" aria-hidden />Resale</Badge></li>
          </ul>
        ) : null}
        <div className="flex items-start justify-between gap-4">
          <span className="grid min-w-0 gap-0.5">
            <b className="text-[22px] font-semibold leading-tight tracking-[-0.025em] [overflow-wrap:anywhere]">{offers.length ? offers[0] : l.offerName ?? `Section ${l.section}`}{offers.length > 1 ? <span className="ms-1.5 text-[15px] font-medium text-h-foreground/60">+{offers.length - 1}</span> : null}</b>
            <span className="text-[16px] font-medium text-h-foreground/85">{offers.length || l.offerName ? `Section ${l.section} · ` : ""}{/^rows?\b/i.test(l.row) ? l.row : `Row ${l.row}`}{l.parts ? ` · ${l.parts.length} rows` : ""}</span>
          </span>
          <span className="grid shrink-0 justify-items-end gap-0.5 tabular-nums">
            <b className="text-[22px] font-semibold leading-tight tracking-[-0.025em]">{money(l.price)}</b>
            <small className="text-[14px] text-h-foreground/65">{unit}{included ? ` · incl. ${included}` : ""}</small>
            {deal ? <Badge className="mt-1" variant={deal.v} color={deal.c}>{deal.icon}{deal.t}</Badge> : null}
          </span>
        </div>
      </div>

      {/* your seats, drawn as the row they are in */}
      <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 rounded-[26px] bg-[color-mix(in_oklab,var(--h-foreground)_6%,transparent)] [:root[data-nt=light]_&]:bg-white [:root[data-nt=light]_&]:shadow-[inset_0_0_0_1px_rgb(0_0_0/0.05)] p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="grid min-w-0 gap-0.5">
            <b className="text-[22px] font-semibold leading-tight tracking-[-0.025em] tabular-nums" aria-live="polite">{l.parts ? `${held} seats` : `Seats ${seatsAt(l, party, start)}`}</b>
            <small className="text-[14px] text-h-foreground/65">{reducedFrom ? `No ${reducedFrom} together here · ${l.open} open in this row` : onQty && !l.exact && held >= Math.min(maxQty, 8) && l.open > held ? `Up to ${held} tickets per order · ${l.open} open in this row` : `${l.open} open in this row`}</small>
          </span>
          {onQty && !l.exact && l.open > 1 ? (
            <NumberStepper size="lg" className="shrink-0" minValue={1} maxValue={Math.max(1, Math.min(l.open, maxQty, 8))} value={held} onChange={onQty} aria-label="How many tickets">
              <NumberStepperGroup><NumberStepperDecrementButton /><NumberStepperValue /><NumberStepperIncrementButton /></NumberStepperGroup>
            </NumberStepper>
          ) : null}
        </div>

        {l.parts ? (
          <ul className="m-0 grid list-none gap-1.5 p-0">
            {l.parts.map((p) => <li key={p.row} className="flex items-baseline justify-between gap-3 rounded-[16px] bg-h-default px-3.5 py-2.5"><span className="text-[15px] text-h-foreground/65">Row {p.row}</span><b className="text-[17px] font-semibold tabular-nums">Seats {p.seats}</b></li>)}
          </ul>
        ) : (
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <Button variant="secondary" size="md" iconOnly className="max-md:size-11" aria-label="Move the seats one to the left" disabled={start <= 0} onClick={() => onSlide(start - 1)}><CaretLeft weight="bold" aria-hidden /></Button>
              {/* the row seat by seat: the seats you hold are filled in the team colour with their numbers; tap any seat to start your seats there */}
              <div className="relative flex min-w-0 flex-1 justify-center-safe gap-1.5 overflow-x-auto px-5 py-1 [mask-image:linear-gradient(to_right,transparent,#000_20px,#000_calc(100%-20px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" ref={strip} role="group" aria-label={`Row ${l.row}, ${l.open} open seats`}>
                {l.ids.map((id, i) => {
                  const mine = i >= start && i < start + held;
                  return (
                    <button key={id} type="button" aria-label={`Seat ${seatNumberOf(id)}${mine ? ", yours" : ""}`} aria-pressed={mine} disabled={max === 0} onClick={() => onSlide(Math.min(i, max))}
                      className={`grid size-10 shrink-0 place-items-center rounded-full text-[14px] font-semibold tabular-nums outline-none transition-transform duration-150 [transition-timing-function:var(--e-out)] focus-visible:shadow-[0_0_0_2px_var(--h-focus)] active:scale-90 ${mine ? "bg-[var(--t,var(--green))] text-white" : "bg-h-foreground/12 text-h-foreground/65 [@media(hover:hover)]:hover:bg-h-foreground/20"}`}>{seatNumberOf(id)}</button>
                  );
                })}
              </div>
              <Button variant="secondary" size="md" iconOnly className="max-md:size-11" aria-label="Move the seats one to the right" disabled={start >= max} onClick={() => onSlide(start + 1)}><CaretRight weight="bold" aria-hidden /></Button>
            </div>
          </div>
        )}

      </section>
    </div>
  );
}

const SORTS: { v: ListingSort; label: string }[] = [
  { v: "match", label: "Best match" },
  { v: "low", label: "Price: low to high" },
  { v: "high", label: "Price: high to low" },
  { v: "close", label: "Closest to the center" },
];

export type ListingsProps = {
  listings: Listing[];
  party: number;
  selectedKey: string | null;
  /** the section a price tag on the map is being pointed at (its cheapest listing glows), and the way to point a tag from a listing */
  /** listings already opened */
  viewed?: Set<string>;
  hoverSection?: string | null; onHoverSection?: (sid: string | null) => void;
  sort: ListingSort; onSort: (v: ListingSort) => void;
  onPick: (l: Listing) => void;
  onClear: () => void; filtered: boolean;
  venueSlug?: string;
  unit: string;
  /** a phone: a sheet over the map; otherwise a panel beside it */
  sheet: boolean;
  snap: Snap; onSnap: (s: Snap) => void;
  /** the room above the sheet when it is fully open (the header and the filter row) */
  top?: number;
  /** a place inside the map card for what stays over the map when the panel is folded away (wide screens) */
  overlayHost?: HTMLElement | null;
  /** the filter chips, shown in the card under its title (on a phone from half height up, where there is room) */
  filters?: ReactNode;
  /** the bar at the bottom edge */
  footer: ReactNode;
  /** a section tapped on the map narrows the list to it: its name, and how to go back to every section */
  sectionLabel?: string | null; onClearSection?: () => void;
  /** the section picked on the map has no listing for this many tickets: what it could offer instead (a smaller group), and how many listings the other sections have */
  sectionEmpty?: { name: string; q: number | null; count: number; from: number; elsewhere: number } | null; onParty?: (n: number) => void;
  /** a message above the list (a group that cannot sit together, and what to do about it) */
  notice?: ReactNode;
  /** the listing opened, how far along its row the seats are, and the ways to move: slide the seats, step to the next or previous listing, go back to the list */
  detail?: Listing | null; detailStart?: number; onSlide?: (start: number) => void; onStep?: (dir: 1 | -1) => void; onBack?: () => void;
  /** the number of tickets can be changed from the opened listing, and it can go straight to checkout */
  allListings?: Listing[]; reducedFrom?: number | null; onQty?: (n: number) => void; maxQty?: number; onContinue?: () => void; canContinue?: boolean;
};

const SHOW = 24;

export function ListingsPanel(p: ListingsProps) {
  const reduce = useReducedMotion() ?? false;
  const [shown, setShown] = useState(SHOW);
  useEffect(() => setShown(SHOW), [p.listings]);
  const [vh, setVh] = useState(() => (typeof window === "undefined" ? 800 : window.innerHeight));
  useEffect(() => {
    const read = () => setVh(window.innerHeight);
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  const dragger = useDragControls();
  const scroller = useRef<HTMLDivElement>(null);

  /* which listing earns which badge: the best blend of price and closeness, the cheapest, the closest (only when there is a choice) */
  /* the cheapest listing of each section: the one a price tag on the map stands for */
  const cheapestIn = useMemo(() => {
    const m = new Map<string, Listing>();
    for (const l of p.listings) if (l.sectionId != null) { const k = String(l.sectionId); const c = m.get(k); if (!c || l.price < c.price) m.set(k, l); }
    return new Map([...m].map(([k, l]) => [k, l.key]));
  }, [p.listings]);
  const marks = useMemo(() => {
    const m = new Map<string, string[]>();
    if (p.listings.length < 2) return m;
    const best = p.listings.reduce((a, b) => (b.score < a.score ? b : a));
    const pool = p.allListings && p.allListings.length ? p.allListings : p.listings;
    const cheap = Math.min(...pool.map((l) => l.price));
    const near = p.listings.reduce((a, b) => (b.dist < a.dist ? b : a));
    const add = (k: string, v: string) => m.set(k, [...(m.get(k) ?? []), v]);
    if (!p.listings.some((l) => l.parts)) add(best.key, "Best match");
    p.listings.filter((l) => l.price === cheap).forEach((l) => add(l.key, "Lowest price"));
    if (!p.listings.some((l) => l.parts)) add(near.key, "Most central");
    /* the reason a price is good, in plain words: a clear step under the average of everything shown */
    if (pool.length >= 3) {
      const avg = pool.reduce((a, l) => a + l.price, 0) / pool.length;
      for (const l of p.listings) {
        const off = Math.round((1 - l.price / avg) * 100);
        if (off >= 8 && !(m.get(l.key) ?? []).includes("Lowest price")) add(l.key, `${off}% under avg`);
      }
    }
    return m;
  }, [p.listings, p.allListings]);

  /* the list is a card of its own under the map (phone) or beside it (wide); on a phone its height has four resting places and the map card above takes what is left, so the map is always
     fitted to the room it really has */
  const safe = useSafeBottom();
  const heights = { mini: MINI + safe, peek: PEEK + safe, half: Math.round(vh * 0.54), full: Math.round(vh * 0.8) } as const;
  const mini = p.snap === "mini";
  const hv = useMotionValue<number>(heights[p.snap]);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    if (!p.sheet) return;
    const c = animate(hv, heights[p.snap], reduce ? { duration: 0 } : SPRING);
    return () => c.stop();
  }, [p.sheet, p.snap, vh, safe]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { scroller.current?.scrollTo({ top: 0 }); }, [p.detail?.key]);

  /* dragging the handle sets the height directly (the map card follows); on release it settles on the nearest resting place, with a little push for a flick */
  const onPan = (_: unknown, info: PanInfo) => { hv.stop(); hv.set(Math.max(heights.mini, Math.min(heights.full, hv.get() - info.delta.y))); };
  const onPanEnd = (_: unknown, info: PanInfo) => {
    const at = hv.get() - info.velocity.y * 0.18;
    const near = (Object.entries(heights) as [Snap, number][]).sort((a, b) => Math.abs(a[1] - at) - Math.abs(b[1] - at))[0][0];
    p.onSnap(near);
    if (near === p.snap) animate(hv, heights[near], reduce ? { duration: 0 } : SPRING);
  };

  const showFilters = Boolean(p.filters) && !p.detail && !mini;
  const filterRow = showFilters ? <div className="shrink-0 px-3 pb-1">{p.filters}</div> : null;
  const head = (
    <div className="grid gap-2 px-4 pb-2 pt-2.5">
      {p.sheet ? <span aria-hidden className="mx-auto h-1 w-9 rounded-full bg-current opacity-25" /> : null}
      <div className="flex min-h-9 items-center justify-between gap-3">
        {p.detail && !mini ? (
          <Button variant="ghost" size="sm" className="-ms-2 shrink-0 gap-1" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); p.onBack?.(); }} aria-label="Back to all listings"><CaretLeft weight="bold" aria-hidden />All listings</Button>
        ) : (
          <h2 className="min-w-0 truncate text-[17px] font-semibold tracking-[-0.02em]" aria-live="polite">
            {p.detail ? `Sec ${p.detail.section} · ${p.detail.row}` : p.listings.length === 0 ? "No listings" : `${p.listings.length} ${p.listings.length === 1 ? "listing" : "listings"}`}
            {!p.detail ? <span className="ms-2 text-[14px] font-medium text-h-foreground/60 max-[430px]:hidden">for {p.party} {p.party === 1 ? "ticket" : "tickets"}</span> : null}
          </h2>
        )}
        <span className="flex shrink-0 items-center gap-2" onPointerDown={(e) => e.stopPropagation()}>
          {p.detail && !mini ? null : !mini ? (
            <Select value={p.sort} onValueChange={(v) => p.onSort(v as ListingSort)}>
              <SelectTrigger size="sm" className="w-auto shrink-0 gap-1.5" aria-label="Sort listings"><SelectValue /></SelectTrigger>
              <SelectContent>{SORTS.map((s) => <SelectItem key={s.v} value={s.v}>{s.label}</SelectItem>)}</SelectContent>
            </Select>
          ) : null}
        </span>
      </div>
      {p.sectionLabel && !mini && !p.detail ? (
        <div>
          <Button variant="secondary" size="sm" className="gap-1.5" onClick={p.onClearSection} aria-label={`Showing section ${p.sectionLabel} only. Show every section`}>
            <MapPin weight="bold" aria-hidden />{p.sectionLabel === "this section" ? "This section" : `Section ${p.sectionLabel}`}<X weight="bold" className="size-3.5" aria-hidden />
          </Button>
        </div>
      ) : null}
    </div>
  );

  const list = (
    <ul className="m-0 grid list-none gap-2 p-0 px-3">
      {p.listings.slice(0, shown).map((l) => <ListingCard key={l.key} l={l} selected={l.key === p.selectedKey} viewed={p.viewed?.has(l.key)} lit={p.hoverSection != null && l.sectionId != null && String(l.sectionId) === p.hoverSection && l.key === cheapestIn.get(String(l.sectionId))} onHover={(on) => p.onHoverSection?.(on && l.sectionId != null ? String(l.sectionId) : null)} badges={marks.get(l.key) ?? []} unit={p.unit} venueSlug={p.venueSlug} party={p.party} onPick={() => p.onPick(l)} still={reduce} />)}
      {p.listings.length === 0 && !p.notice ? (
        p.sectionLabel && p.sectionEmpty ? (
          <li className="grid justify-items-center gap-4 px-4 py-10 text-center">
            <span className="grid max-w-[30ch] gap-1.5">
              <b className="text-[17px] font-semibold leading-snug">{p.sectionEmpty.q ? `No ${p.party} tickets together in Section ${p.sectionEmpty.name}` : `Nothing open in Section ${p.sectionEmpty.name}`}</b>
              <span className="text-[15px] leading-snug text-h-foreground/70">{p.sectionEmpty.q ? `The most you can sit together here is ${p.sectionEmpty.q} ${p.sectionEmpty.q === 1 ? "ticket" : "tickets"}, ${p.sectionEmpty.count} ${p.sectionEmpty.count === 1 ? "listing" : "listings"} from ${money(p.sectionEmpty.from)}.` : "Every seat in it is taken for now."}</span>
            </span>
            <span className="grid w-full max-w-[280px] gap-2">
              {p.sectionEmpty.q && p.onParty ? <Button variant="primary" size="lg" className="w-full" onClick={() => p.onParty?.(p.sectionEmpty!.q!)}>Show {p.sectionEmpty.q} {p.sectionEmpty.q === 1 ? "ticket" : "tickets"} here</Button> : null}
              <Button variant="secondary" size="lg" className="w-full" onClick={p.onClearSection}>{p.sectionEmpty.elsewhere ? `See ${p.sectionEmpty.elsewhere} ${p.sectionEmpty.elsewhere === 1 ? "listing" : "listings"} for ${p.party} ${p.party === 1 ? "ticket" : "tickets"} elsewhere` : "Show every section"}</Button>
            </span>
          </li>
        ) : (
        <li className="grid justify-items-center gap-3 px-4 py-10 text-center">
          <b className="text-base font-semibold">{p.sectionLabel ? "Nothing in this section" : "Nothing fits those filters"}</b>
          <span className="max-w-[28ch] text-sm text-h-foreground/70">{p.sectionLabel ? "Every listing here is in another section." : "Try fewer tickets, a wider price range or another seat type."}</span>
          {p.sectionLabel ? <Button variant="secondary" size="md" onClick={p.onClearSection}>Show every section</Button> : p.filtered ? <Button variant="secondary" size="md" onClick={p.onClear}>Clear filters</Button> : null}
        </li>
        )
      ) : null}
      {p.listings.length > shown ? <li className="flex justify-center py-2"><Button variant="secondary" size="md" onClick={() => setShown((n) => n + SHOW)}>Show {Math.min(SHOW, p.listings.length - shown)} more</Button></li> : null}
    </ul>
  );

  /* list and detail trade places: the one leaving fades, the one arriving slides in from its side */
  const body = (
    <AnimatePresence mode="wait" initial={false}>
      {p.detail ? (
        <motion.div key="detail" initial={reduce ? false : { opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: 28 }} transition={{ duration: 0.32, ease: EASE }}>
          <Detail l={p.detail} listings={p.listings} party={p.party} unit={p.unit} venueSlug={p.venueSlug} start={p.detailStart ?? 0} onSlide={(n) => p.onSlide?.(n)} onQty={p.onQty} maxQty={p.maxQty} reducedFrom={p.reducedFrom} pool={p.allListings} />
        </motion.div>
      ) : (
        <motion.div key="list" className="grid gap-2" initial={reduce ? false : { opacity: 0, x: -28 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -28 }} transition={{ duration: 0.32, ease: EASE }}>
          {p.notice ? <div className="px-3">{p.notice}</div> : null}
          {list}
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (!p.sheet) {
    /* wide: a card beside the map; folding it away shrinks it to nothing and the map card widens to fill the room, with a pill and the footer left over the map */
    const folded = (
      <>
        <div className="pointer-events-auto absolute bottom-3 right-3 z-30 w-[400px] max-w-[calc(100%-24px)] rounded-[32px] bg-[color-mix(in_oklab,var(--h-surface-secondary)_50%,var(--h-surface))] [:root[data-nt=light]_&]:bg-[color-mix(in_oklab,#000_5%,var(--h-surface))] p-3 text-h-foreground">{p.footer}</div>
      </>
    );
    return (
      <>
        <motion.section key="wide" aria-label="Listings" aria-hidden={mini || undefined} className={`relative z-10 flex shrink-0 self-stretch rounded-[32px] ${moving || mini ? "overflow-hidden" : "overflow-visible"}`} initial={false} onAnimationStart={() => setMoving(true)} onAnimationComplete={() => setMoving(false)}
          animate={{ width: mini ? 0 : 400, marginLeft: mini ? -12 : 0, opacity: mini ? 0 : 1 }} transition={reduce ? { duration: 0 } : SPRING}>
          <div className="flex w-[400px] flex-1 flex-col rounded-[32px] bg-[color-mix(in_oklab,var(--h-surface-secondary)_50%,var(--h-surface))] [:root[data-nt=light]_&]:bg-[color-mix(in_oklab,#000_5%,var(--h-surface))] text-h-foreground">
            <div>{head}</div>
            {filterRow}
            <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3 [scrollbar-width:none]">{body}</div>
            <div className="shrink-0 border-t border-h-foreground/10 p-3">{p.footer}</div>
          </div>
        </motion.section>
        {mini && p.overlayHost ? createPortal(folded, p.overlayHost) : null}
      </>
    );
  }

  return (
    <motion.section key="sheet" aria-label="Listings" className="relative z-10 flex shrink-0 flex-col rounded-[32px] bg-[color-mix(in_oklab,var(--h-surface-secondary)_50%,var(--h-surface))] [:root[data-nt=light]_&]:bg-[color-mix(in_oklab,#000_5%,var(--h-surface))] text-h-foreground" style={{ height: hv }}>
      {/* the handle and the count are the grip: dragging the list itself scrolls it */}
      <motion.div onPan={onPan} onPanEnd={onPanEnd} onClick={() => { if (p.snap === "mini") p.onSnap("peek"); else if (p.snap === "peek" && !p.detail) p.onSnap("half"); }} className="shrink-0 cursor-grab touch-none select-none active:cursor-grabbing">{head}</motion.div>
      {filterRow}
      <div ref={scroller} aria-hidden={mini || undefined} className={`min-h-0 flex-1 overscroll-contain transition-opacity duration-150 [scrollbar-width:none] ${mini ? "pointer-events-none opacity-0" : "opacity-100"} ${p.snap === "peek" || mini ? "overflow-hidden" : "overflow-y-auto"}`}>{body}</div>
      <div className="shrink-0 border-t border-h-foreground/10 p-3 pb-[max(12px,env(safe-area-inset-bottom))]">{p.footer}</div>
    </motion.section>
  );
}
