"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { secName as secNameRule } from "@/lib/secName";
import { bakedView, mapHas3D, onBakedViews, onMapHas3D, onSeatViewOpen, onSnapperReady, sectionShot, viewFromSeat } from "./PlayerSeatmap";
import { SectionLocator } from "./SectionLocator";
import { pressable } from "@/components/ui/card";
import useSeatmapStore from "@/stores/seatmapStore";
import { Badge } from "@/components/ui/badge";
import { createPortal } from "react-dom";
import { AnimatePresence, animate, motion, useDragControls, useMotionValue, useReducedMotion, useTransform, type MotionValue, type PanInfo } from "framer-motion";
import { DeviceMobile, Cube, SlidersHorizontal, MagnifyingGlassMinus, ArrowRight, ArrowsClockwise, ArrowsOut, CaretDown, Eye, CaretLeft, CaretRight, CaretUp, Check, ListBullets, LockSimple, MapPin, Sparkle, Tag, Ticket, Wheelchair, X, MapTrifold, Minus, Plus } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { resetMapView } from "./PlayerSeatmap";
import { Button as UiButton } from "@/components/ui/button";
import NumberFlow from "@number-flow/react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { sectionImageIdentifiers } from "@/lib/seatView";
import manifest from "@/lib/seat-view-manifest.json";
const made = new Set<string>(manifest);
import { listingPrice, money } from "@/lib/money";
import {
  clampQuantity,
  DEFAULT_SEATED_TICKET_LIMIT,
  seatedOfferOrderRestrictionLabel,
  seatedOfferOrderLimits,
  normalizeGlobalTicketLimit,
  quantityIsAllowed,
  quantityRestrictionLabel,
  seatedOfferDropdownDisabledHint,
  seatedOfferSwitchAllowed,
  type QuantityLimits,
} from "@/lib/ticketQuantityLimits";
import useFiltersStore from "@/stores/filtersStore";
import { floatHost } from "@/components/organisms/InteractiveSeatmap/FloatingCard";
import { Loader } from "@/components/ui/loader";
import { Skeleton } from "@/components/ui/skeleton";
import { alsoSoldAs, gaDetailOfferLimitLine, gaListingQuantityLimits, gaTierQuantityLimits, gaTiersOf, listingDetailOfferLimitLine, listingStepperLimits, offerTitle, openSeatsTogetherInListing, seatNumberOf, seatOffers, seatRange, seatsAt, slideMax, type GaTier, type Listing, type ListingSort } from "./SeasonSeatmap";
import SheetGlassFooter, { SHEET_GLASS_FOOT } from "@/components/molecules/SheetGlassFooter";

/* The listings: every place to sit that fits the filters, as a list to go with the map, for the people who buy from a list and not from a map. Each one shows the venue's own picture of the
   view from that section, where it is, what it costs and what kind of seat it is, with a badge when it is the best match, the cheapest or the closest to the action. Tapping one opens it:
   the list slides away for a closer look (bigger pictures, your exact seats, a slider to move them along the row, why this one) and the map flies to the seats. On a phone the list is a sheet
   over the map that rests low, opens to half or all of the screen, folds to a slim bar, and is dragged by its handle; on a wide screen it is a panel beside the map. */

/** mini: just the count and a way back (the map has the whole screen); peek: one listing; half; full. On a wide screen only mini (the panel folded away) and the rest (the panel open) apply. */
export type Snap = "mini" | "peek" | "half" | "full";
const SPRING = { duration: 0.38, ease: [0.23, 1, 0.32, 1] } as const; /* same length and curve as the map glide, so both settle together */
const EASE = [0.23, 1, 0.32, 1] as const;
const FOLD = { duration: 0.5, ease: [0.16, 1, 0.3, 1] } as const; /* the side sheet folding away and back: a strong ease-out, quick off the mark and a long soft settle */
/** how much of the sheet shows at rest on a phone: the handle, the count, one listing and the footer */
export const PEEK = 316;
/** at rest on a phone: the handle, the filters and one row of small listing cards that swipes sideways */
export const GLANCE = 150;
/** a phone's drawer has three sizes: rest (the filter chips with the top of the listings fading out below them), half and full. The old folded size is gone: rest sits between where it and the card row were */
export const REST = 118;
/** minimized: the handle and the count above the footer */
export const MINI = 142;
/** the footer's height (Continue and the seats picked); a phone's sheet is this much shorter while nothing is picked */
export const FOOT = SHEET_GLASS_FOOT;

/** the home-indicator room at the bottom of a notched phone (0 elsewhere), read once */
function useSafe(side: "top" | "bottom") {
  const [px, setPx] = useState(0);
  useEffect(() => {
    const el = document.createElement("div");
    el.style.cssText = `position:fixed;visibility:hidden;padding-${side}:env(safe-area-inset-${side}, 0px)`;
    document.body.appendChild(el);
    setPx(parseFloat(getComputedStyle(el)[side === "top" ? "paddingTop" : "paddingBottom"]) || 0);
    el.remove();
  }, [side]);
  return px;
}
export const useSafeBottom = () => useSafe("bottom");

/** how much of the screen the sheet covers from the bottom in each state, so the map can be zoomed into what is left above it */
export function sheetCover(snap: Snap, vh: number, safe: number) {
  return snap === "mini" ? MINI + safe : snap === "peek" ? PEEK + safe : Math.round(vh * 0.54);
}

/** 2026-11-30 the phone's deck (map first): the map is full screen under it and never resizes; it rests low (a rail of the places in view) or opens to about half. The map keeps its seats clear of the room it covers. */
export type Deck = "peek" | "open" | "full";
/** 2026-11-30 pulled all the way up ("full") the deck covers the whole screen under the status bar, but the map is told it covers only what "open" covers: its camera stays where it is while the list takes the screen */
export function deckHeight(deck: Deck, vh: number, safe: number, safeTop: number, card = false) { return deck === "full" ? vh - safeTop - 8 : deckCover(deck, vh, safe, card); }
export function deckCover(deck: Deck, vh: number, safe: number, card = false) { return deck !== "peek" ? Math.round(vh * 0.58) : (card ? 262 : 164) + safe; /* card: a pick shown as its picture and price */ }

/** the address of the venue's view from a section (what the listing cards and the map's hover card show), or null when the venue is not known */
export function sectionPreviewSrc(venueSlug: string | undefined, section: string): string | null {
  const id = sectionImageIdentifiers(null, section).find((x) => /^[a-z0-9-]+$/.test(x));
  return venueSlug && id ? `/api/seat-view/?venue=${encodeURIComponent(venueSlug)}&section=${encodeURIComponent(id)}&type=seat-view&w=480` : null;
}

/* the team's photo of a section (the view from the seats); without it the generated section map stands in */
function useSectionPictures(venueSlug: string | undefined, section: string) {
  const id = useMemo(() => sectionImageIdentifiers(null, section).find((x) => /^[a-z0-9-]+$/.test(x)), [section]);
  const [bad, setBad] = useState<string[]>([]);
  useEffect(() => setBad([]), [id, venueSlug]);
  /* a picture already made small (scripts/make-seat-views.mjs) is a static file from the CDN; any other goes through the route, which fetches and shrinks it on the first request */
  const src = (t: "seat-view", w: number) => (made.has(`${venueSlug}/${t}/${id}`) && (w === 480 || w === 1400) ? `/seat-views/${venueSlug}/${t}/${id}-${w}.webp` : `/api/seat-view/?venue=${encodeURIComponent(venueSlug ?? "")}&section=${encodeURIComponent(id ?? "")}&type=${t}&w=${w}`);
  /* the venue's own photo only; the 3D view and the generated section preview (SectionLocator.tsx) are added by Pictures */
  const all = id && venueSlug ? [{ k: "view", t: "seat-view" as const, alt: `The view from section ${section}` }] : [];
  return { slides: all.filter((s) => !bad.includes(s.k)), src, drop: (k: string) => setBad((b) => (b.includes(k) ? b : [...b, k])) };
}

/* the section naming rule ("Sec 108", a named one as it is) lives in lib/secName.ts so the SVG seat map says it the same way */
export const secName = (name: string, _long = false) => secNameRule(name); // eslint-disable-line @typescript-eslint/no-unused-vars

/* the small picture on a listing, by the same rule as the opened listing: the 3D view from the section when the venue has one (a still the map player draws), else the
   venue's photo, else the generated section preview. The preview also stands in while a still or photo is on its way, and the picture fades in over it. The whole card
   is one button, so the picture carries no controls of its own. */
/* a picture is only asked for once its place is on screen (or near it): a rail or a list of many cards no longer starts a 3D still for every one of them at once, each of which holds the page for a moment */
function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { rootMargin: "160px" });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

/* 2026-12-02 a phone's list: a seat picture is a 3D render on the same thread that scrolls the list, so none is started while anything scrolls (they start 140 ms after it rests) */
const TOUCH = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
let lastScroll = 0;
if (TOUCH) document.addEventListener("scroll", () => { lastScroll = performance.now(); }, { capture: true, passive: true });
const scrollRest = (): Promise<void> => new Promise((done) => { const look = () => { const left = 140 - (performance.now() - lastScroll); if (left <= 0) done(); else window.setTimeout(look, left); }; look(); });
function useSectionShot(section: string, on = true, seat?: { row: string; number: string }) {
  const [three, setThree] = useState(mapHas3D());
  const [url, setUrl] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const tries = useRef(0);
  useEffect(() => onMapHas3D(() => setThree(mapHas3D())), []);
  useEffect(() => onSnapperReady(() => setTick((n) => n + 1)), []);
  useEffect(() => { setUrl(null); tries.current = 0; }, [section]); // another seat of the same section keeps its picture until the new one is made
  const seatKey = seat ? `${seat.row}|${seat.number}` : "";
  const [, bakedTick] = useState(0);
  useEffect(() => onBakedViews(() => bakedTick((n) => n + 1)), []);
  const fixed = seat ? null : bakedView(section); // the section's picture made ahead of time: an image file, nothing asked of the player
  useEffect(() => { let live = true; const p = three && on && !fixed ? (TOUCH ? scrollRest().then(() => (live ? sectionShot(section, seat) : null)) : sectionShot(section, seat)) : null; p?.then((u) => { if (!live) return; if (!u && tries.current < 2) { tries.current++; window.setTimeout(() => { if (live) setTick((n) => n + 1); }, 1600); return; } setUrl(u ?? ""); /* "" = none can be made: the plan stands in */ }).catch(() => { if (live) setUrl(""); }); return () => { live = false; }; }, [section, three, tick, on, seatKey, fixed]); // eslint-disable-line react-hooks/exhaustive-deps
  if (fixed) return { three: true, url: fixed };
  const stand = bakedView(section); // a seat's own still is being made: the section's picture stands in until it is there (the same hall from a few seats away), never an empty card
  return { three: three || !!stand, url: url || stand || url };
}

function ViewThumb({ venueSlug, section, badge, w, ratio, seat, wait = "shimmer", plan }: { venueSlug?: string; section: string; badge?: string; /** another size: its width (px or css) and its shape */ w?: number | string; ratio?: string; /** the seat the picture is taken from (row and number); without it, the middle of the section */ seat?: { row: string; number: string }; /** what shows while the picture is being made: grey shimmer, or the thinking orbs for a big one */ wait?: "shimmer" | "orbs"; /** a general-admission area has no seat to see from: the plan of the venue is its picture, at once */ plan?: boolean }) {
  const [seenRef, seen] = useSeen<HTMLSpanElement>();
  const { three, url: shot } = useSectionShot(section, seen && !plan, seat);
  const { slides, src, drop } = useSectionPictures(venueSlug, section);
  const photo = !three && slides[0] ? src(slides[0].t, 480) : null;
  const pic = three ? shot : photo;
  const [loaded, setLoaded] = useState(false);
  useEffect(() => setLoaded(false), [pic]);
  /* 2026-11-30 the view from the seats comes first: while it is being made (or decoded) the card shimmers (or shows the orbs); only when none can come (the map has no 3D view and the venue has no photo, or the still could not be made) the plan of the venue stands in */
  const failed = !!plan || (three ? shot === "" : !photo);
  const waiting = !failed && (three ? shot === null || !loaded : !loaded);
  return (
    <span ref={seenRef} style={{ width: w ?? 104, aspectRatio: ratio ?? "4/3" }} className="relative isolate grid shrink-0 place-items-center overflow-hidden rounded-[16px] bg-[color-mix(in_oklab,var(--h-foreground)_5%,var(--h-default))] [:root[data-nt=light]_&]:bg-[color-mix(in_oklab,#000_9%,var(--h-surface))] max-[380px]:w-[88px]" aria-hidden>
      {failed ? <SectionLocator section={section} className="absolute inset-1 size-[calc(100%-8px)]" /> : waiting ? (wait === "orbs" ? <Loader size="md" label="Loading the view" caption={false} className="absolute inset-0" /> : <Skeleton aria-hidden className="absolute inset-0 rounded-none" />) : null}
      {pic ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={pic} src={pic} alt="" loading="lazy" decoding="async" onLoad={() => setLoaded(true)} onError={() => { if (!three && slides[0]) drop(slides[0].k); }}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`} />
      ) : null}
      {badge ? <span className="absolute left-1.5 top-1.5 max-w-[calc(100%-12px)] truncate rounded-full bg-[var(--t,var(--green))] px-1.5 py-1 text-[12px] font-semibold leading-none text-white">{badge}</span> : null}
    </span>
  );
}

const TAG = "inline-flex items-center gap-1 rounded-full bg-h-default [:root[data-nt=light]_&]:bg-black/[0.045] px-2.5 py-1.5 text-[13px] font-medium leading-none text-h-foreground/80";

/** the tags that say what kind of seat a listing is */
function Tags({ l, extra = [], noOffers }: { l: Listing; extra?: string[]; /** the offer is named on its own line already */ noOffers?: boolean }) {
  const offers = noOffers ? [] : l.kinds.filter((k) => k.startsWith("offer:")).map((k) => k.slice(6));
  return (
    <span className="flex flex-wrap gap-1">
      {l.kinds.includes("resale") ? <span className={TAG}><ArrowsClockwise weight="bold" className="size-3 text-[#E06C35]" aria-hidden />Resale</span> : null}
      {l.parts ? <span className={TAG}>{l.parts.length} rows</span> : null}
      {/* more than one offer on the same place reads as one tag, "2 ticket types": the names are in the opened listing, and a stack of pills buried the card */}
      {offers.length > 1 ? <span className={TAG} title={offers.join(", ")}><Tag weight="bold" className="size-3" aria-hidden />{offers.length} ticket types</span>
        : offers.map((o) => <span key={o} className={`${TAG} max-w-full`}><Tag weight="bold" className="size-3 shrink-0" aria-hidden /><span className="truncate">{o}</span></span>)}
      {extra.map((e) => <span key={e} className={TAG}><Sparkle weight="bold" className="size-3 text-[var(--t-ui,var(--t,var(--green)))]" aria-hidden />{e}</span>)}
    </span>
  );
}

/* 2026-12-04 the quantity control: a grey minus, the count, a grey plus (the same pair as the "How many tickets?" prompt), library buttons only */
function Qty({ value, min, max, limits, onChange, disabled }: { value: number; min: number; max: number; limits?: QuantityLimits; onChange?: (q: number) => void; disabled?: boolean }) {
  const step = limits?.valid ? limits.step : 1;
  const bump = (dir: -1 | 1) => {
    if (!onChange) return;
    if (limits?.valid) {
      const next = clampQuantity(value + dir * step, limits);
      if (quantityIsAllowed(next, limits)) onChange(next);
    } else onChange(Math.max(min, Math.min(max, value + dir)));
  };
  const atMin = limits?.valid ? value <= limits.min : value <= min;
  const atMax = limits?.valid ? value >= limits.max : value >= max;
  return (
    <div role="group" aria-label="How many tickets" className="flex shrink-0 items-center gap-1.5">
      <UiButton variant="secondary" iconOnly aria-label="One fewer ticket" disabled={disabled || atMin} onClick={() => bump(-1)}><Minus weight="bold" /></UiButton>
      <span className="min-w-6 text-center text-[17px] font-semibold leading-tight tracking-[-0.015em] tabular-nums" aria-live="polite"><NumberFlow value={value} /></span>
      <UiButton variant="secondary" iconOnly aria-label="One more ticket" disabled={disabled || atMax} onClick={() => bump(1)}><Plus weight="bold" /></UiButton>
    </div>
  );
}
/* memoised: hovering one card re-renders only the card that lights and the one that goes dark, not the whole list (each card is a layout-animated element, and every
   re-render made framer-motion measure all of them, a forced layout on every hover). The handlers take the listing, so the list can pass the same two functions to every card. */
const NO_BADGES: string[] = [];
/* 2026-11-30 the fading blurs at the top and bottom of the listings, one recipe for the desktop card and the phone drawer: the colour eases out in six stops (never a hard edge) and the blur
   fades on the same curve. The top stop is the card's colour, as it always was in the list (that is what lets the content show faintly blurred under the header). They are full class strings so Tailwind finds them. */
const FADE_TOP = "bg-[linear-gradient(to_bottom,var(--lc,var(--sheet))_0%,color-mix(in_oklab,var(--lc,var(--sheet))_92%,transparent)_30%,color-mix(in_oklab,var(--lc,var(--sheet))_76%,transparent)_48%,color-mix(in_oklab,var(--lc,var(--sheet))_50%,transparent)_66%,color-mix(in_oklab,var(--lc,var(--sheet))_22%,transparent)_82%,transparent_100%)] backdrop-blur-[14px] [-webkit-mask-image:linear-gradient(to_bottom,#000_35%,rgb(0_0_0/0.82)_50%,rgb(0_0_0/0.55)_66%,rgb(0_0_0/0.25)_82%,transparent)] [mask-image:linear-gradient(to_bottom,#000_35%,rgb(0_0_0/0.82)_50%,rgb(0_0_0/0.55)_66%,rgb(0_0_0/0.25)_82%,transparent)]";
/* a general-admission area on a card: what it is sold as on top (the one ticket type, or "2 ticket types"), the area's name, and a tag only when it is nearly gone.
   How many are left is not news until it is few. The line on top names the ticket type, the default one as "Standard" (2026-11-30); "No assigned seat" is said in the open sheet (never "standing": the data cannot tell). With types at different prices the price reads "from". */
function gaFacts(l: Listing) {
  const tiers = l.ga ? gaTiersOf(l.sectionId) : [];
  const types = tiers.length;
  return { kind: types > 1 ? `${types} ticket types` : (l.offerName ?? tiers[0]?.name ?? "Standard"), from: new Set(tiers.map((t) => t.price)).size > 1, few: l.open <= 10 ? `Only ${l.open} left` : null };
}

export const ListingCard = memo(function ListingCard({ l, selected, viewed, lit, onHover, badges, unit, venueSlug, party, onPick, still }: { l: Listing; selected: boolean; viewed?: boolean; lit?: boolean; onHover?: (l: Listing, on: boolean) => void; badges: string[]; unit: string; venueSlug?: string; party: number; onPick: (l: Listing) => void; still: boolean }) {
  const ga = l.ga ? gaFacts(l) : null;
  const kindLine = ga?.kind ?? l.offerName ?? (l.kinds.includes("resale") ? null : "Standard"); // the ticket type on every card, the default one as "Standard"
  return (
    /* a listing glides to its new place when the sort or a filter changes, and rises in when it first shows */
    <motion.li layout={still || TOUCH ? false : "position"} initial={still || TOUCH ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} style={TOUCH ? { contentVisibility: "auto", containIntrinsicSize: "auto 96px" } : undefined}>{/* 2026-12-02 a phone: no glide between places (every card was measured on each change of the list) and a card out of view is not laid out or painted */}
      <button
        type="button" onClick={() => onPick(l)}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") onHover?.(l, true); }} onPointerLeave={(e) => { if (e.pointerType === "mouse") onHover?.(l, false); }} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) onHover?.(l, true); }} onBlur={() => onHover?.(l, false)}
        aria-label={l.ga ? `${l.section}, no assigned seat, ${l.open} left${l.offerName ? `, ${l.offerName}` : ""}, ${listingPrice(l.price)} ${unit}. Open it` : `Section ${l.section}, ${l.row.toLowerCase()}, seats ${l.seats}${l.offerName ? `, ${l.offerName}` : ""}, ${listingPrice(l.price)} ${unit}. Open it`}
        className={`${pressable} group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[22px] p-2 pr-3.5 text-left bg-[color-mix(in_oklab,var(--h-foreground)_6%,transparent)] [:root[data-nt=light]_&]:bg-white ${lit ? "shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--t,var(--green))_55%,transparent)] [:root[data-nt=light]_&]:shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--t,var(--green))_45%,transparent)]" : "shadow-[inset_0_0_0_1.5px_transparent] [:root[data-nt=light]_&]:shadow-[inset_0_0_0_1px_rgb(0_0_0/0.05)]"}`}
      >
        <ViewThumb venueSlug={venueSlug} section={l.section} badge={badges[0]} plan={!!l.ga} />
        <span className="grid min-w-0 gap-1 leading-tight">
          {/* what the ticket is sold as: its own line in the ink colour, the first line, above the place and the seat numbers */}
          {kindLine ? <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-h-foreground/90"><Tag weight="bold" className="size-3.5 shrink-0 text-[var(--t-ui,var(--t,var(--green)))]" aria-hidden /><span className="truncate" title={kindLine}>{kindLine}</span></span> : null}
          <b className="line-clamp-2 text-[16px] font-semibold tracking-[-0.015em] [overflow-wrap:anywhere]" title={l.ga ? secName(l.section) : `${secName(l.section)} · ${l.row}`}>{l.ga ? secName(l.section) : <>{secName(l.section)} · {l.row}</>}</b>
          {ga ? null : <span className="truncate text-[13px] text-h-foreground/65">{l.any ? `Pick any of ${l.open} ${l.open === 1 ? "seat" : "seats"}` : <>{l.parts ? "Seats" : party === 1 ? "Seat" : "Seats"} {l.seats}{!l.parts && l.open > party ? ` · ${l.open} open` : ""}</>}</span>}
          {ga ? (badges.length > 1 ? <span className="flex flex-wrap gap-1">{badges.slice(1).map((e) => <span key={e} className={TAG}><Sparkle weight="bold" className="size-3 text-[var(--t-ui,var(--t,var(--green)))]" aria-hidden />{e}</span>)}</span> : null)
            : <Tags l={l} extra={badges.slice(1)} noOffers={!!l.offerName} />}
        </span>
        <span className="grid justify-items-end gap-0.5 whitespace-nowrap leading-none tabular-nums">
          <b className="text-[17px] font-semibold tracking-[-0.022em]">{ga?.from ? <span className="me-1 text-[12px] font-medium tracking-normal text-h-foreground/65">from</span> : null}{listingPrice(l.price)}</b>
          <small className="text-[12px] text-h-foreground/65">{l.ga ? unit.replace("seat", "ticket") : unit}</small>
          <CaretRight weight="bold" className="mt-1.5 size-3.5 text-h-foreground/40" aria-hidden />
        </span>
      </button>
    </motion.li>
  );
});

/* the drawer at rest on a phone: listings as small cards in one row that swipes sideways, so the map keeps the screen; a tap opens one, the last card opens the whole list */
function RailCard({ l, badge, unit, onPick, venueSlug }: { l: Listing; badge?: string; unit: string; onPick: () => void; venueSlug?: string }) {
  return (
    <li className="shrink-0 snap-start">
      <button type="button" onClick={onPick} aria-label={`Section ${l.section}, ${l.row.toLowerCase()}, seats ${l.seats}${l.offerName ? `, ${l.offerName}` : ""}, ${listingPrice(l.price)} ${unit}. Pick it`}
        className="grid h-[76px] w-[262px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-[20px] bg-[color-mix(in_oklab,var(--h-foreground)_7%,transparent)] p-1.5 pr-3.5 text-left outline-none transition-transform duration-150 active:scale-[0.97] focus-visible:shadow-[0_0_0_2px_var(--h-focus)] [:root[data-nt=light]_&]:bg-white [:root[data-nt=light]_&]:shadow-[inset_0_0_0_1px_rgb(0_0_0/0.05)]">
        <ViewThumb venueSlug={venueSlug} section={l.section} w={72} plan={!!l.ga} />
        <span className="grid min-w-0 gap-0.5 leading-tight">
          <span className="flex min-w-0 items-center gap-1 text-[12px] font-medium text-h-foreground/70">{badge ? <><Sparkle weight="fill" className="size-3 shrink-0 text-[var(--t-ui,var(--t,var(--green)))]" aria-hidden /><span className="truncate">{badge}</span></> : <span className="truncate">{l.ga ? gaFacts(l).kind : l.offerName ?? "Standard"}</span>}</span>
          <b className="truncate text-[15px] font-semibold tracking-[-0.015em]" title={l.ga ? secName(l.section) : `${secName(l.section)} · ${l.row}`}>{l.ga ? secName(l.section) : <>{secName(l.section)} · {l.row}</>}</b>
          <span className="truncate text-[12px] text-h-foreground/65">{l.ga ? "No assigned seat" : `Seats ${l.seats}`}</span>
        </span>
        <b className="text-[16px] font-semibold tabular-nums tracking-[-0.02em]">{listingPrice(l.price)}</b>
      </button>
    </li>
  );
}

/* a pick shown the way the ticket sites do, as a card: the view from the seats, where, what it costs; a tap opens the page that has the details and the checkout */
function PickCard({ pick, venueSlug, onOpen, onClear, moved }: { moved?: () => boolean; pick: { l: Listing; sub: string; each: string; total: string; view?: { row: string; number: string } }; venueSlug?: string; onOpen: () => void; onClear: () => void }) {
  const { l } = pick, title = l.ga ? secName(l.section) : `${secName(l.section)} · ${l.row}`;
  const [three, setThree] = useState(mapHas3D());
  useEffect(() => onMapHas3D(() => setThree(mapHas3D())), []);
  return (
    <div className="relative px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
      <div className="relative overflow-hidden rounded-[22px] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]">
        {/* the whole picture is the way into the 3D view (or into the details when the venue has no 3D view or the place is standing room) */}
        <button type="button" onClick={() => { if (moved?.()) return; if (three && !l.ga) viewFromSeat(); else onOpen(); }} aria-label={three && !l.ga ? "See the view from your seats in 3D" : "Open the details"} className="relative block w-full cursor-pointer outline-none transition-transform duration-150 active:scale-[0.985] focus-visible:shadow-[0_0_0_2px_var(--h-focus)]">
          <ViewThumb venueSlug={venueSlug} section={l.section} w="100%" ratio="16 / 6.4" seat={pick.view} wait="orbs" plan={!!l.ga} />
          <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-[linear-gradient(to_top,rgb(0_0_0/0.5),transparent)]" />
          {three && !l.ga ? <span className="absolute bottom-2.5 left-2.5 inline-flex h-9 items-center gap-1.5 rounded-full bg-black/45 pl-3 pr-3.5 text-[13px] font-semibold text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)]"><Cube weight="bold" className="size-4" aria-hidden />See it in 3D</span> : null}
        </button>
        <Button variant="secondary" size="sm" iconOnly className="absolute right-2 top-2 size-9 rounded-full glass glass-float" aria-label="Clear your pick" onClick={onClear}><X weight="bold" aria-hidden /></Button>
      </div>
      {/* 2026-12-02 the row under the picture opens the pick's page: the red arrow button says so (a bare caret was not read as a way in); the row around it opens it too */}
      <div onClick={() => { if (!moved?.()) onOpen(); }} className="mt-2.5 flex cursor-pointer items-center gap-3 px-1.5 py-1 transition-transform duration-150 active:scale-[0.985]">
        <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5">
          <b className="truncate text-[16px] font-semibold leading-tight tracking-[-0.02em]" title={title}>{title}</b>
          <b className="text-right text-[16px] font-semibold leading-tight tracking-[-0.02em] tabular-nums">{pick.each}</b>
          <span className="truncate text-[13px] text-h-foreground/65">{pick.sub}{l.offerName ? ` · ${l.offerName}` : ""}</span>
          <span className="text-right text-[13px] tabular-nums text-h-foreground/65">{pick.total} total</span>
        </div>
        <Button size="md" iconOnly className="shrink-0 rounded-full" aria-label={`${title}, ${pick.sub}, ${pick.each}. Open the details`} onClick={(e) => { e.stopPropagation(); if (!moved?.()) onOpen(); }}><ArrowRight weight="bold" aria-hidden /></Button>
      </div>
    </div>
  );
}

/* the count rolls to its new number as the map moves, so the list is seen to follow the view */
function Roll({ n }: { n: number }) {
  return (
    <span className="relative inline-flex overflow-hidden align-bottom">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={n} className="inline-block tabular-nums" initial={{ y: "80%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "-80%", opacity: 0 }} transition={{ duration: 0.24, ease: EASE }}>{n}</motion.span>
      </AnimatePresence>
    </span>
  );
}

/* a picture opened full size: the venue's view of the section on a dark layer, arrows and keys to go through them, a tap on the dark or Escape to close */
function Lightbox({ slides, src, index, onIndex, onClose }: { slides: { k: string; t: "seat-view"; alt: string }[]; src: (t: "seat-view", w: number) => string; index: number; onIndex: (n: number) => void; onClose: () => void }) {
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
export function Pictures({ venueSlug, section, tall, onViewSeat, seat }: { venueSlug?: string; section: string; tall?: boolean; /** the seat the picture is taken from (its row and number); without it, the middle of the section */ seat?: { row: string; number: string }; /** opens the 3D view from the picked seat when the map can; true when it did, else the picture opens full size */ onViewSeat?: () => boolean }) {
  const { slides: allPhotos, src, drop } = useSectionPictures(venueSlug, section);
  /* a photo joins only once it has loaded: a missing one can take seconds to fail, and showed an empty slide meanwhile. Until then the generated preview stands alone */
  const [okPhotos, setOkPhotos] = useState<string[]>([]);
  useEffect(() => {
    let live = true; setOkPhotos([]);
    for (const p of allPhotos) { const im = new Image(); im.onload = () => { if (live) setOkPhotos((o) => (o.includes(p.k) ? o : [...o, p.k])); }; im.onerror = () => { if (live) drop(p.k); }; im.src = src(p.t, 1400); }
    return () => { live = false; };
  }, [venueSlug, section, allPhotos.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const photos = allPhotos.filter((p) => okPhotos.includes(p.k));
  const [three, setThree] = useState(mapHas3D());
  useEffect(() => onMapHas3D(() => setThree(mapHas3D())), []);
  /* 2026-11-27 the pictures: first the view from the seats, as the 3D view when the map has one (it always wins), else the venue's photo; then the generated section
     preview. With neither a 3D view nor a photo, the preview alone. */
  const view3d = three && !!onViewSeat;
  const { url: shot } = useSectionShot(section, true, seat);
  /* a general-admission area has no seat to fly to, so with a 3D map it gets the 3D still of the area as a plain picture */
  const still = three && !onViewSeat && !!shot;
  const first = view3d ? [{ k: "3d", t: "seat-view" as const, alt: `The view from section ${section} in 3D` }] : still ? [{ k: "still", t: "seat-view" as const, alt: `The view from ${section}` }] : photos;
  /* the generated preview always comes last, and stands alone when there is nothing else: never an empty placeholder */
  const slides = [...first, { k: "where", t: "seat-view" as const, alt: `${secName(section)} on the venue map` }];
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
  const go = (d: number) => { const t = track.current; if (!t) return; swiped.current = true; t.scrollTo({ left: (mark() + d) * t.clientWidth, behavior: reduce ? "auto" : "smooth" }); };
  const cur = Math.min(at, slides.length - 1);
  /* The venue photo comes first, but it joins once it has loaded. The browser keeps the slide in view when one is added before it, so the buyer was left on the plan (the last slide):
     when the first slides change, go back to the first, unless the buyer has already swiped. */
  const swiped = useRef(false);
  const firstKeys = first.map((f) => f.k).join("|");
  useEffect(() => { const t = track.current; if (t && !swiped.current) t.scrollTo({ left: 0, behavior: "auto" }); }, [firstKeys]);
  useEffect(() => { swiped.current = false; }, [section]);
  /* a wide screen: while the 3D view is open the carousel swings to the plan (where in the building you are looking from), and back to the view when it closes, so the 3D view itself carries no locator */
  const lastSlide = useRef(0); lastSlide.current = slides.length - 1;
  useEffect(() => onSeatViewOpen((open) => { const t = track.current; if (!t || !window.matchMedia("(min-width: 768px)").matches) return; t.scrollTo({ left: (open ? lastSlide.current : 0) * t.clientWidth, behavior: reduce ? "auto" : "smooth" }); }), [reduce]);
  const NAV = "[&[hidden]]:!hidden absolute top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full border-0 bg-[color-mix(in_oklab,var(--h-background)_86%,transparent)] p-0 text-h-foreground outline-none backdrop-blur-[8px] transition-[scale,background-color] duration-150 [transition-timing-function:var(--e-out)] hover:bg-h-background focus-visible:shadow-[0_0_0_2px_var(--h-focus)] active:scale-[0.94]";
  return (
    <div className="relative w-full min-w-0 max-w-full overflow-hidden rounded-[22px] bg-[color-mix(in_oklab,var(--h-foreground)_8%,transparent)]" role="region" aria-roledescription="carousel" aria-label={`Pictures of section ${section}`}>
      <div ref={track} onScroll={mark} onPointerDown={() => { swiped.current = true; }} onWheel={() => { swiped.current = true; }} className={`flex ${tall ? "h-[360px]" : "aspect-[16/9]"} [overflow-anchor:none] touch-manipulation snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
        onKeyDown={(e) => { if (e.key === "ArrowLeft" && cur > 0) { e.preventDefault(); go(-1); } else if (e.key === "ArrowRight" && cur < slides.length - 1) { e.preventDefault(); go(1); } }}>
        {slides.map((sl, n) => sl.k === "3d" ? (
          /* the 3D view: the section preview under a soft veil with one clear way in; it opens the map player's view from the picked seat */
          <button key="3d" type="button" onClick={() => onViewSeat?.()} aria-label={sl.alt}
            className="group/three relative grid size-full flex-[0_0_100%] snap-start place-items-center overflow-hidden border-0 bg-[color-mix(in_oklab,var(--h-foreground)_5%,transparent)] p-0 outline-none [scroll-snap-stop:always] focus-visible:shadow-[inset_0_0_0_2px_var(--h-focus)]">
            {/* the picture is being made: the loader, never the section drawn blurred (it read as a broken image). A shot that could not be made falls back to the plain preview */}
            {shot ? <span aria-hidden className="absolute inset-0 bg-cover bg-center transition-transform duration-700 [transition-timing-function:cubic-bezier(.22,1,.36,1)] group-hover/three:scale-[1.04]" style={{ backgroundImage: `url("${shot}")` }} />
              : shot === "" ? <SectionLocator section={section} className="absolute inset-4 size-[calc(100%-32px)] opacity-60" />
              : <Loader size="md" label="Loading the 3D view" caption={false} className="absolute inset-0" />}
            <span className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-[color-mix(in_oklab,var(--h-background)_86%,transparent)] px-2.5 py-1.5 text-[13px] font-medium text-h-foreground backdrop-blur-md transition-[background-color,transform] duration-150 group-hover/three:bg-h-background group-active/three:scale-[0.96]"><Cube weight="bold" className="size-4 shrink-0" aria-hidden />See the view in 3D</span>
          </button>
        ) : sl.k === "still" ? (
          <div key="still" className="relative size-full flex-[0_0_100%] snap-start overflow-hidden bg-cover bg-center [scroll-snap-stop:always]" style={{ backgroundImage: `url("${shot}")` }} role="img" aria-label={sl.alt}>
            <span className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-[color-mix(in_oklab,var(--h-background)_86%,transparent)] px-2.5 py-1.5 text-[13px] font-medium text-h-foreground backdrop-blur-md"><Eye weight="bold" className="size-4 shrink-0" aria-hidden />View from the area</span>
          </div>
        ) : sl.k === "where" ? (
          <div key="where" className="relative grid size-full flex-[0_0_100%] snap-start place-items-center bg-[color-mix(in_oklab,var(--h-foreground)_5%,transparent)] [:root[data-nt=light]_&]:bg-[color-mix(in_oklab,#000_9%,var(--h-surface))] p-4" aria-label={sl.alt}>
            <SectionLocator section={section} live />
          </div>
        ) : (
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
      <AnimatePresence>{big != null ? <Lightbox key="lb" slides={photos} src={src} index={big} onIndex={setBig} onClose={() => setBig(null)} /> : null}</AnimatePresence>
    </div>
  );
}

/* Each picked seat can be bought as its own ticket type: two seats together, one at the Veteran price and one standard. It shows only when a picked seat is sold as more than one
   open type; the price of each type is on its choice, and the total follows. */
function SeatOffers() {
  const picks = useSeatmapStore((st) => st.selectedFromMap);
  const setSeatOffer = useSeatmapStore((st) => st.setSeatOffer);
  const eventLimit = useFiltersStore((s) => s.eventTicketLimit);
  /* every seat picked (a split pick across rows and an "any number" pick too), not only those of the listing on show */
  const rows = picks
    .filter((g) => g.GA !== true)
    .map((g) => {
      const id = String(g.seatId);
      return { id, cur: g, opts: seatOffers(id) };
    });
  if (!rows.some((r) => r.opts.length > 1)) return null;
  return (
    <section aria-label="Ticket type for each seat" className="grid gap-2">
      <h3 className="m-0 px-0.5 text-[15px] font-medium">Ticket type for each seat</h3>
      <ul className="m-0 grid list-none gap-1.5 p-0">
        {rows.map((r) => {
          const cur = String(r.cur!.offer?.id ?? "");
          const selectedOpt = r.opts.find((x) => String(x.id) === cur);
          const curRestriction = selectedOpt
            ? seatedOfferOrderRestrictionLabel(selectedOpt.group, eventLimit)
            : null;
          return (
            <li
              key={r.id}
              className="rounded-[16px] bg-h-default px-3.5 py-2"
            >
              <div
                className={`flex min-w-0 justify-between gap-3 ${curRestriction ? "items-start" : "items-center"}`}
              >
                <span className="shrink-0 text-[15px] text-h-foreground/65">
                  Seat {seatNumberOf(r.id)}
                </span>
                {r.opts.length > 1 ? (
                  <Select
                    value={cur}
                    onValueChange={(v) => {
                      const o = r.opts.find((x) => String(x.id) === v);
                      if (
                        o &&
                        seatedOfferSwitchAllowed(
                          picks,
                          r.id,
                          o.group,
                          eventLimit,
                        )
                      ) {
                        setSeatOffer(r.id, o.group);
                      }
                    }}
                  >
                    <SelectTrigger
                      size="sm"
                      className={
                        curRestriction
                          ? "h-auto max-w-[78%] items-center gap-2 px-3 py-2.5 whitespace-normal data-[size=sm]:h-auto md:h-auto md:data-[size=sm]:h-auto"
                          : "min-w-0 max-w-[70%] gap-1.5"
                      }
                      aria-label={`Ticket type for seat ${seatNumberOf(r.id)}`}
                    >
                      {selectedOpt ? (
                        <span className="grid min-w-0 gap-1 text-start">
                          <span className="min-w-0 text-sm font-medium leading-snug [overflow-wrap:anywhere]">
                            {selectedOpt.name} · {listingPrice(selectedOpt.price)}
                          </span>
                          {curRestriction ? (
                            <span className="text-[12px] font-normal leading-snug text-h-foreground/65">
                              {curRestriction}
                            </span>
                          ) : null}
                        </span>
                      ) : (
                        <SelectValue />
                      )}
                    </SelectTrigger>
                    <SelectContent
                      position="popper"
                      align="end"
                      sideOffset={6}
                    >
                      {r.opts.map((o) => {
                        const allowed = seatedOfferSwitchAllowed(
                          picks,
                          r.id,
                          o.group,
                          eventLimit,
                        );
                        const restriction = seatedOfferOrderRestrictionLabel(
                          o.group,
                          eventLimit,
                        );
                        const disabledHint = seatedOfferDropdownDisabledHint(
                          picks,
                          r.id,
                          o.group,
                          eventLimit,
                        );
                        const subline = !allowed
                          ? restriction
                            ? disabledHint
                              ? `${restriction} · ${disabledHint}`
                              : restriction
                            : disabledHint || null
                          : restriction;
                        return (
                          <SelectItem
                            key={String(o.id)}
                            value={String(o.id)}
                            disabled={!allowed}
                            textValue={`${o.name} ${listingPrice(o.price)}${subline ? ` ${subline}` : ""}`}
                          >
                            <span className="grid min-w-0 gap-0.5 py-0.5">
                              <span>
                                {o.name} · {listingPrice(o.price)}
                              </span>
                              {subline ? (
                                <span className="text-[12px] font-normal text-h-foreground/65">
                                  {subline}
                                </span>
                              ) : null}
                            </span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="min-w-0 truncate text-[15px] font-medium">
                    {offerTitle(r.cur!.offer?.name?.trim() || "Standard")}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* a listing opened: the picture first, then the place and its price, your exact seats (the row drawn seat by seat, tap or slide to choose which), how many, and why this one */
function Detail({ l, listings, party, unit, venueSlug, start, onSlide, onQty, onToggle, maxQty = 8, reducedFrom, pool, onSeatMap }: { /** a phone: opens the map full screen at seat level, to see and choose the exact seats */ onSeatMap?: () => void; /** Any number of tickets: tap a seat of the row to pick it or take it out */ onToggle?: (id: string) => void; pool?: Listing[]; reducedFrom?: number | null; maxQty?: number; l: Listing; listings: Listing[]; party: number; unit: string; venueSlug?: string; start: number; onSlide: (n: number) => void; onQty?: (n: number) => void }) {
  const picks = useSeatmapStore((st) => st.selectedFromMap);
  const mineIds = new Set(picks.map((g) => String(g.seatId)));
  const minePicked = l.ids.filter((id) => mineIds.has(id));
  /* 2026-11-29 how many can be had here right now: the seats of this listing that are still on sale and side by side around the ones shown (the live seat table,
     the same one the map draws). The listing's own count is from when it was built: a ticket type picked since, a price range or a sale can have taken seats
     out, and the stepper used to keep counting tickets with no seat behind them (the map could not pick them and left them amber). */
  const eventLimit = useFiltersStore((s) => s.eventTicketLimit);
  const eventCap =
    normalizeGlobalTicketLimit(eventLimit) ??
    normalizeGlobalTicketLimit(maxQty) ??
    DEFAULT_SEATED_TICKET_LIMIT;
  const together = openSeatsTogetherInListing(l, start);
  const limits = useMemo(
    () => listingStepperLimits(l, together, eventCap),
    [l.key, together, eventCap],
  );
  const offerLimitLine = useMemo(
    () => listingDetailOfferLimitLine(l, together, eventCap),
    [l, together, eventCap],
  );
  const held = l.ga ? Math.max(1, Math.min(party, l.ga.available)) : l.exact ? l.ids.length : Math.max(1, party);
  const displayQty = limits.valid ? clampQuantity(held, limits) : held;
  /* the picture follows the seats picked: the 3D still is the view from the middle one of them, so it changes as the seats slide along the row */
  const picked = l.ga || l.any ? [] : l.ids.slice(start, start + Math.max(1, displayQty));
  const viewSeat = picked.length ? { row: l.row.replace(/^row\s+/i, ""), number: seatNumberOf(picked[Math.floor((picked.length - 1) / 2)]) } : undefined;
  const max = slideMax(l, displayQty);
  useEffect(() => {
    if (!onQty || !limits.valid || displayQty === held) return;
    onQty(displayQty);
  }, [displayQty, held, limits.valid, limits.min, limits.max, limits.step, onQty]); // eslint-disable-line react-hooks/exhaustive-deps -- shrink when the row or offer cap changes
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
  const diff = Math.round(l.price - avg);
  const offers = l.kinds.filter((k) => k.startsWith("offer:")).map((k) => k.slice(6));
  const resale = l.kinds.includes("resale");
  const kindName = offers[0] ?? (resale ? "Resale ticket" : "Standard ticket");
  const kindNote = l.ga ? "No assigned seat: find your spot when you arrive" : offers.length ? (resale ? "Offer included, resold by a fan" : "Offer included with these seats") : resale ? "Resold by a fan, not the team" : "Official ticket from the team";
  const KindIcon = offers.length ? Tag : resale ? ArrowsClockwise : Ticket;
  const cheapest = all.length >= 2 && l.price <= Math.min(...all.map((x) => x.price));
  const deal: { t: string; v: "primary" | "soft" | "secondary"; c: "success" | "info" | "default"; icon?: ReactNode } | null =
    cheapest ? { t: "Lowest price", v: "primary", c: "success", icon: <Check weight="bold" className="size-3.5" aria-hidden /> }
    : all.length < 3 ? null
    : diff < 0 ? { t: `$${Math.abs(diff)} below average`, v: "soft", c: "success" }
    : diff === 0 ? { t: "Around the average", v: "secondary", c: "default" }
    : { t: `$${diff} above average`, v: "secondary", c: "default" };
  const vsAvg = all.length >= 3 && Math.abs(diff) >= 1 ? (diff < 0 ? `$${Math.abs(diff)} below average` : `$${diff} above average`) : "";
  const also = useMemo(() => alsoSoldAs(l.ids, offers[0] ?? l.offerName), [l.key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 px-3 pb-3">
      <Pictures venueSlug={venueSlug} section={l.section} seat={viewSeat} onViewSeat={l.ga ? undefined : viewFromSeat} />{/* a GA area has no seat to see the view from */}

      {/* the place, then what it costs */}
      <div className="grid gap-2.5 px-1">
        {/* badges first: what kind of ticket it is, and the good news about it */}
        {resale ? (
          <ul className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0" aria-label="About these seats">
            <li><Badge variant="soft" color="warning"><ArrowsClockwise weight="bold" className="size-3.5" aria-hidden />Resale</Badge></li>
          </ul>
        ) : null}
        <div className="flex items-start justify-between gap-4">
          <span className="grid min-w-0 gap-0.5">
            {/* one clear title (where you sit), then what the ticket is sold as, quieter */}
            <b className="text-[20px] font-semibold leading-tight tracking-[-0.02em] [overflow-wrap:anywhere]">{l.ga ? secName(l.section, true) : <>{secName(l.section, true)} · {/^rows?\b/i.test(l.row) ? l.row : `Row ${l.row}`}{l.parts ? ` · ${l.parts.length} rows` : ""}</>}</b>
            <span className="flex min-w-0 items-start gap-1.5 text-[16px] font-medium leading-snug text-h-foreground/90"><KindIcon weight="bold" className="mt-[3px] size-4 shrink-0 text-[var(--t-ui,var(--t,var(--green)))]" aria-hidden /><span className="line-clamp-2 [overflow-wrap:anywhere]">{offers[0] ?? l.offerName ?? kindName}</span></span>
          </span>
          <span className="grid shrink-0 justify-items-end gap-0.5 tabular-nums">
            <b className="text-[20px] font-semibold leading-tight tracking-[-0.02em]">{listingPrice(l.price)}</b>
            <small className="text-[13px] text-h-foreground/65">{l.ga ? unit.replace("seat", "ticket") : unit}</small>
            {deal ? <Badge className="mt-1" variant={deal.v} color={deal.c}>{deal.icon}{deal.t}</Badge> : null}
          </span>
        </div>
      </div>

      {/* your seats, drawn as the row they are in */}
      <section className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 rounded-[26px] bg-[color-mix(in_oklab,var(--h-foreground)_6%,transparent)] [:root[data-nt=light]_&]:bg-white [:root[data-nt=light]_&]:shadow-[inset_0_0_0_1px_rgb(0_0_0/0.05)] p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="grid min-w-0 gap-0.5">
            <b className="text-[17px] font-semibold leading-tight tracking-[-0.015em] tabular-nums" aria-live="polite">{l.ga ? (displayQty === 1 ? "1 ticket" : `${displayQty} tickets`) : l.any ? (minePicked.length ? `Seats ${seatRange(minePicked.map((id) => Number(seatNumberOf(id))))}` : "Pick your seats") : l.parts ? `${displayQty} seats` : `Seats ${seatsAt(l, displayQty, start)}`}</b>
            <small className="text-sm font-medium text-h-foreground/80">{l.ga ? `No assigned seat · ${l.ga.available <= 10 ? `only ${l.ga.available} left` : `${l.ga.available} left`}` : l.any ? (minePicked.length ? `${minePicked.length} picked · ${l.open} open in this row` : `Tap any seats in this row, together or apart · ${l.open} open`) : reducedFrom ? `No ${reducedFrom} together here · ${l.open} open in this row` : offerLimitLine ? `${offerLimitLine} · ${together} open in this row` : `${together} open in this row`}</small>
          </span>
          {onQty && limits.valid && (l.ga || (!l.exact && !l.any)) && Math.min(l.ga ? l.ga.available : l.open, together) > 1 ? (
            <Qty value={displayQty} min={limits.min} max={limits.max} limits={limits} onChange={(n) => onQty(clampQuantity(n, limits))} />
          ) : null}
        </div>

        {l.ga ? null : l.any ? (
          <div className="relative flex min-w-0 flex-wrap justify-center gap-1.5 px-1 py-1" role="group" aria-label="Seats in this row">
            {l.ids.map((id) => {
              const on = mineIds.has(id);
              return (
                <button key={id} type="button" aria-label={`Seat ${seatNumberOf(id)}${on ? ", yours" : ""}`} aria-pressed={on} onClick={() => onToggle?.(id)}
                  className={`grid size-10 shrink-0 place-items-center rounded-full text-[14px] font-semibold tabular-nums outline-none transition-transform duration-150 [transition-timing-function:var(--e-out)] focus-visible:shadow-[0_0_0_2px_var(--h-focus)] active:scale-90 ${on ? "bg-[var(--t,var(--green))] text-white" : "bg-h-foreground/12 text-h-foreground/65 [@media(hover:hover)]:hover:bg-h-foreground/20"}`}>{seatNumberOf(id)}</button>
              );
            })}
          </div>
        ) : l.parts ? (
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
                  const mine = i >= start && i < start + displayQty;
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

        {!l.ga ? <SeatOffers /> : null}

        {/* about the ticket: what it is, what it costs together and what that includes, and other ways the same seats are sold (all from the listing's own data) */}
        <dl className="m-0 grid border-t border-[color-mix(in_oklab,var(--h-foreground)_9%,transparent)] pt-1 [&>div+div]:border-t [&>div+div]:border-[color-mix(in_oklab,var(--h-foreground)_6%,transparent)] [&>div:last-child]:pb-0.5">
          <div className="flex items-start gap-3 py-2.5">
            <KindIcon weight="bold" className="mt-0.5 size-4 shrink-0 text-h-foreground/60" aria-hidden />
            <dt className="sr-only">Ticket</dt>
            <dd className="m-0 grid min-w-0 gap-0.5"><span className="text-[15px] font-medium [overflow-wrap:anywhere]">{offers[0] ?? l.offerName ?? kindName}</span><span className="text-[13px] text-h-foreground/65">{kindNote}</span></dd>
          </div>
          <div className="flex items-start gap-3 py-2.5">
            <DeviceMobile weight="bold" className="mt-0.5 size-4 shrink-0 text-h-foreground/60" aria-hidden />
            <dt className="sr-only">Delivery</dt>
            <dd className="m-0 grid min-w-0 gap-0.5"><span className="text-[15px] font-medium">Mobile ticket</span><span className="text-[13px] text-h-foreground/65">Lands in your wallet and scans at the gate</span></dd>
          </div>
          {also.length ? (
            <div className="flex items-start gap-3 py-2.5">
              <Tag weight="bold" className="mt-0.5 size-4 shrink-0 text-h-foreground/60" aria-hidden />
              <dt className="sr-only">Also sold as</dt>
              <dd className="m-0 grid min-w-0 gap-0.5"><span className="text-[15px] font-medium">Also sold as</span><span className="text-[13px] text-h-foreground/65">{also.map((a) => `${offerTitle(a.name)}${a.price != null ? ` · ${listingPrice(a.price)}` : ""}`).join(", ")}</span></dd>
            </div>
          ) : null}
        </dl>
      </section>
      {onSeatMap ? <Button variant="secondary" size="lg" className="w-full" onClick={onSeatMap}><MapTrifold weight="bold" aria-hidden />See the seats on the map</Button> : null}
    </div>
  );
}

function gaTierChoiceRows(tiers: GaTier[], qty: number) {
  return tiers.map((t) => {
    const limits = gaTierQuantityLimits(t);
    const allowed = limits.valid && quantityIsAllowed(qty, limits);
    const restriction = gaDetailOfferLimitLine(t, limits, t.available);
    const blocked =
      allowed || !limits.valid
        ? null
        : `Not available at ${qty} ${qty === 1 ? "ticket" : "tickets"}`;
    return { tier: t, limits, allowed, restriction, blocked };
  });
}

function adjacentGaTierKey(
  rows: ReturnType<typeof gaTierChoiceRows>,
  currentKey: string,
  step: -1 | 1,
) {
  const n = rows.length;
  let i = rows.findIndex((r) => r.tier.key === currentKey);
  for (let tried = 0; tried < n; tried++) {
    i = (i + step + n) % n;
    if (rows[i]?.allowed) return rows[i].tier.key;
  }
  return null;
}

/* A general-admission area, opened. There is no seat to pick, so the one decision is how many: the stepper comes first, glowing once in the
   team colour as the panel opens so the eye lands there. When the area sells more than one kind of ticket (normally it does not) the kinds sit right under the
   stepper as a choice list; the chosen one sets the price and how many can be had. The picture of the area comes last. */
function GaDetail({ l, party, unit, venueSlug, maxQty = 8, onQty, onTier }: { l: Listing; party: number; unit: string; venueSlug?: string; maxQty?: number; onQty?: (n: number) => void; onTier?: (key: string) => void }) {
  const held = useSeatmapStore((st) => st.selectedFromMap.find((g) => g.GA === true && String(g.sectionId) === l.sectionId));
  const reduce = useReducedMotion() ?? false;
  const tiers = gaTiersOf(l.sectionId);
  const heldKey = held ? String(held.offer?.id ?? held.offer?.name ?? "ga") : "";
  const tier = tiers.find((t) => t.key === heldKey) ?? tiers[0];
  const price = tier?.price ?? l.price;
  const left = tier?.available ?? l.ga?.available ?? 0;
  const limits = useMemo(
    () => gaListingQuantityLimits(l, heldKey || undefined),
    [l, heldKey],
  );
  const qty = limits.valid
    ? clampQuantity(Number(held?.quantity) || party, limits)
    : Math.max(1, Math.min(Number(held?.quantity) || party, left, limits.max));
  const few = left <= 10 ? `Only ${left} left` : null;
  const offerLimitLabel = useMemo(
    () => gaDetailOfferLimitLine(tier, limits, left),
    [tier, limits, left],
  );
  const tierRows = useMemo(
    () => gaTierChoiceRows(tiers, qty),
    [tiers, qty],
  );
  useEffect(() => {
    if (!onTier || tierRows.length <= 1) return;
    const cur = tierRows.find((r) => r.tier.key === heldKey);
    if (!cur || cur.allowed) return;
    const fallback = tierRows.find((r) => r.allowed);
    if (fallback) onTier(fallback.tier.key);
  }, [tierRows, heldKey, onTier, tierRows.length]);
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 px-3 pb-3">
      <Pictures venueSlug={venueSlug} section={l.section} />{/* the picture first, as on a seat's sheet (a GA area has no seat to see the view from) */}
      {/* where, and from what price */}
      <div className="flex items-start justify-between gap-4 px-1">
        <span className="grid min-w-0 gap-0.5">
          <b className="text-[20px] font-semibold leading-tight tracking-[-0.02em] [overflow-wrap:anywhere]">{secName(l.section)}</b>
          {/* what the ticket is (the type chosen), and how many are left only once that is few */}
          <span className="flex min-w-0 items-start gap-1.5 text-[15px] font-medium leading-snug text-h-foreground/80"><Tag weight="bold" className="mt-[4px] size-4 shrink-0 text-[var(--t-ui,var(--t,var(--green)))]" aria-hidden /><span className="[overflow-wrap:anywhere]">{tier?.name ?? "General admission"}{few ? <span className="text-h-foreground/60"> · {few}</span> : null}</span></span>
        </span>
        <span className="grid shrink-0 justify-items-end gap-0.5 tabular-nums">
          <b className="text-[20px] font-semibold leading-tight tracking-[-0.02em]">{listingPrice(price)}</b>
          <small className="text-[13px] text-h-foreground/65">{unit.replace("seat", "ticket")}</small>
        </span>
      </div>

      {/* the decision: how many, and which ticket when there is a choice. What it comes to is said once, in the bar under the panel */}
      <motion.section key={l.key}
        initial={reduce ? false : { boxShadow: "0 0 0 2px color-mix(in oklab, var(--t, var(--green)) 70%, transparent), 0 0 28px 2px color-mix(in oklab, var(--t, var(--green)) 35%, transparent)" }}
        animate={{ boxShadow: "0 0 0 0px color-mix(in oklab, var(--t, var(--green)) 0%, transparent), 0 0 0px 0px color-mix(in oklab, var(--t, var(--green)) 0%, transparent)" }}
        transition={{ duration: 1.1, ease: EASE, delay: 0.25 }}
        className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 rounded-[26px] bg-[color-mix(in_oklab,var(--h-foreground)_6%,transparent)] p-4 [:root[data-nt=light]_&]:bg-white [:root[data-nt=light]_&]:outline [:root[data-nt=light]_&]:outline-1 [:root[data-nt=light]_&]:outline-black/5">
        <div className="flex items-center justify-between gap-3">
          <span className="grid min-w-0 gap-0.5">
            <b className="text-[17px] font-semibold leading-tight tracking-[-0.015em]">How many tickets?</b>
            <small className="text-[13px] text-h-foreground/65">No assigned seat</small>
            {offerLimitLabel ? (
              <small className="text-sm font-medium text-h-foreground/80">
                {offerLimitLabel}
              </small>
            ) : null}
          </span>
          <Qty value={qty} min={limits.min} max={limits.max} limits={limits} onChange={onQty ? (n) => onQty(clampQuantity(n, limits)) : undefined} disabled={!onQty} />
        </div>

        {/* the ticket types, as the seat page's own cards: the name in full ink (it is the choice), the price beside it, a round mark that fills in the team colour,
            and the chosen card ringed in it. A radio group, so arrows move between them. */}
        {tiers.length > 1 ? (
          <div
            className="grid gap-2"
            role="radiogroup"
            aria-labelledby={`ga-type-${l.key}`}
            onKeyDown={(e) => {
              const d =
                e.key === "ArrowDown" || e.key === "ArrowRight"
                  ? 1
                  : e.key === "ArrowUp" || e.key === "ArrowLeft"
                    ? -1
                    : 0;
              if (!d || !tier?.key) return;
              e.preventDefault();
              const nextKey = adjacentGaTierKey(
                tierRows,
                tier.key,
                d > 0 ? 1 : -1,
              );
              if (!nextKey) return;
              onTier?.(nextKey);
              (
                e.currentTarget.querySelector(
                  `[data-key="${CSS.escape(nextKey)}"]`,
                ) as HTMLElement | null
              )?.focus();
            }}
          >
            <span className="px-1 text-[13px] font-medium text-h-foreground/65" id={`ga-type-${l.key}`}>Ticket type</span>
            {tierRows.map(({ tier: t, allowed, restriction, blocked }) => {
              const on = t.key === tier?.key;
              const note = blocked ?? restriction;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-disabled={allowed ? undefined : true}
                  disabled={!allowed}
                  tabIndex={on && allowed ? 0 : -1}
                  data-key={t.key}
                  title={blocked ?? undefined}
                  onClick={() => {
                    if (allowed) onTier?.(t.key);
                  }}
                  className={`grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[18px] px-3.5 py-3 text-left outline-none transition-[box-shadow,background-color,scale,opacity] duration-150 [transition-timing-function:var(--e-out)] focus-visible:shadow-[0_0_0_2px_var(--h-focus)] ${allowed ? "active:scale-[0.985]" : "cursor-not-allowed opacity-45"} ${on && allowed
                    ? "bg-[color-mix(in_oklab,var(--t,var(--green))_14%,transparent)] shadow-[inset_0_0_0_1.5px_var(--t,var(--green))]"
                    : "bg-h-foreground/[0.06] shadow-[inset_0_0_0_1.5px_transparent] [@media(hover:hover)]:enabled:hover:bg-h-foreground/[0.09] [:root[data-nt=light]_&]:bg-black/[0.035]"}`}
                >
                  <span aria-hidden className={`grid size-5 place-items-center rounded-full transition-colors duration-150 ${on && allowed ? "bg-[var(--t,var(--green))] text-[var(--on-t,#fff)]" : "shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--h-foreground)_30%,transparent)]"}`}>{on && allowed ? <Check weight="bold" className="size-3" /> : null}</span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="text-[15px] font-semibold leading-snug text-h-foreground [overflow-wrap:anywhere]">{t.name}</span>
                    {note ? (
                      <span className="text-[13px] text-h-foreground/65 [overflow-wrap:anywhere]">{note}</span>
                    ) : t.available <= 10 ? (
                      <span className="text-[13px] text-h-foreground/65">Only {t.available} left</span>
                    ) : null}
                  </span>
                  <b className="text-[16px] font-semibold tabular-nums tracking-[-0.015em]">{listingPrice(t.price)}</b>
                </button>
              );
            })}
          </div>
        ) : null}


        {/* about the ticket, as on a seat's sheet: which ticket it is and how it reaches you */}
        <dl className="m-0 grid border-t border-[color-mix(in_oklab,var(--h-foreground)_9%,transparent)] pt-1 [&>div+div]:border-t [&>div+div]:border-[color-mix(in_oklab,var(--h-foreground)_6%,transparent)] [&>div:last-child]:pb-0.5">
          <div className="flex items-start gap-3 py-2.5">
            {tier && !tier.group.offer?.isDefaultOffer ? <Tag weight="bold" className="mt-0.5 size-4 shrink-0 text-h-foreground/60" aria-hidden /> : <Ticket weight="bold" className="mt-0.5 size-4 shrink-0 text-h-foreground/60" aria-hidden />}
            <dt className="sr-only">Ticket</dt>
            <dd className="m-0 grid min-w-0 gap-0.5"><span className="text-[15px] font-medium [overflow-wrap:anywhere]">{!tier || tier.group.offer?.isDefaultOffer ? "Standard ticket" : tier.name}</span><span className="text-[13px] text-h-foreground/65">{!tier || tier.group.offer?.isDefaultOffer ? "Official ticket from the team" : "Offer included with these tickets"}</span></dd>
          </div>
          <div className="flex items-start gap-3 py-2.5">
            <DeviceMobile weight="bold" className="mt-0.5 size-4 shrink-0 text-h-foreground/60" aria-hidden />
            <dt className="sr-only">Delivery</dt>
            <dd className="m-0 grid min-w-0 gap-0.5"><span className="text-[15px] font-medium">Mobile ticket</span><span className="text-[13px] text-h-foreground/65">Lands in your wallet and scans at the gate</span></dd>
          </div>
        </dl>
      </motion.section>

    </div>
  );
}

/* three sorts: best match already weighs how central a seat is, so there is no separate "closest to the centre" */
const SORTS: { v: ListingSort; label: string }[] = [
  { v: "match", label: "Best match" },
  { v: "low", label: "Price: low to high" },
  { v: "high", label: "Price: high to low" },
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
  /** the ticket type picked over the map, named under the count so the list says why it is shorter */
  offerLabel?: string | null;
  /** the list shows only the sections in view on the map (zoomed or moved off the whole venue) */
  inView?: boolean;
  /** clears the picked ticket types (a small button beside the sort) */
  onClearOffers?: () => void;
  /** a page that slides in over the list (the filter page on a phone), with its own way back; the filter row stays above it */
  page?: ReactNode; onPageBack?: () => void; /** the page's title beside the back arrow ("Filters", "Tickets", "Price") */ pageTitle?: string; /** the page's "Clear all", on the header's other side (none when nothing is set) */ onPageClear?: () => void;
  /** a row shown at the top of the drawer, above the filters, when the drawer is pulled up (the offer chips move here from the map) */
  topRow?: ReactNode;
  footer: ReactNode;
  /** on a phone the footer only shows once a seat is picked: before that it is a disabled button, and the room goes to the map */
  footerShown?: boolean;
  /** a phone: the listing page's button that opens the seat map full screen */
  onSeatMap?: () => void;
  /** a phone: the deck over the full-screen map, resting low (a rail of what is in view) or open (the list) */
  deck?: Deck; onDeck?: (d: Deck) => void; /** the deck's live height, for what stands on its top edge (the map's seat key) */ onDeckH?: (h: MotionValue<number>) => void; /** counts the times the 3D view has closed: the deck slides back up from below */ rise?: number; /** a phone: the one button for every filter, in the drawer's header while it is low (it moves into the filter row once the drawer is up); filterCount: how many are on */ onFilters?: () => void; filterCount?: number;
  /** the seats picked on the map, as a card in the deck (its view, where and what it costs); a tap opens its page, the cross lets it go */
  pick?: { l: Listing; sub: string; each: string; total: string; /** the seat the picture is taken from */ view?: { row: string; number: string } } | null; onPickOpen?: () => void; onPickClear?: () => void;
  /** the wheelchair filter is on and this game has no wheelchair spaces on sale */
  accessEmpty?: boolean; onAccessOff?: () => void;
  /** a section tapped on the map narrows the list to it: its name, and how to go back to every section */
  sectionLabel?: string | null; onClearSection?: () => void;
  /** the section picked on the map has no listing for this many tickets: what it could offer instead (a smaller group), and how many listings the other sections have */
  sectionEmpty?: { name: string; q: number | null; count: number; from: number; elsewhere: number; /** a ticket type is picked and only it is missing here */ offer?: string | null } | null; onParty?: (n: number) => void;
  /** a message above the list (a group that cannot sit together, and what to do about it) */
  notice?: ReactNode;
  /** Any number of tickets: pick or take out one seat of the opened row */
  onToggle?: (id: string) => void;
  /** the listing opened, how far along its row the seats are, and the ways to move: slide the seats, step to the next or previous listing, go back to the list */
  detail?: Listing | null; detailStart?: number; onSlide?: (start: number) => void; onStep?: (dir: 1 | -1) => void; onBack?: () => void;
  /** the number of tickets can be changed from the opened listing, and it can go straight to checkout */
  allListings?: Listing[]; reducedFrom?: number | null; onQty?: (n: number) => void; /** a GA listing: the kind of ticket (tier) chosen */ /** only locked ticket types are picked: the empty list asks for the code */ codeEmpty?: { title: string; onCode: () => void }; onGaTier?: (key: string) => void; maxQty?: number; onContinue?: () => void; canContinue?: boolean;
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

  /* which listing earns which badge: the best blend of price and closeness, and the cheapest (only when there is a choice). The names are short on purpose: the first one is a red chip on a 104px picture and must fit whole */
  /* the cheapest listing of each section: the one a price tag on the map stands for */
  /* the card under the pointer lights itself; with none, a section hovered on the map lights its cheapest card */
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  /* the same two handlers for every card (they read the latest props through a ref), so a card only re-renders when its own listing or light changes */
  const live = useRef(p); live.current = p;
  const pickCard = useCallback((l: Listing) => live.current.onPick(l), []);
  const hoverCard = useCallback((l: Listing, on: boolean) => { setHoverKey((k) => (on ? l.key : k === l.key ? null : k)); live.current.onHoverSection?.(on && l.sectionId != null ? String(l.sectionId) : null); }, []);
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
    const add = (k: string, v: string) => m.set(k, [...(m.get(k) ?? []), v]);
    if (!p.listings.some((l) => l.parts)) add(best.key, "Best match");
    p.listings.filter((l) => l.price === cheap).forEach((l) => add(l.key, "Cheapest"));
    /* the reason a price is good, in plain words: a clear step under the average of everything shown */
    if (pool.length >= 3) {
      const avg = pool.reduce((a, l) => a + l.price, 0) / pool.length;
      for (const l of p.listings) {
        const off = Math.round((1 - l.price / avg) * 100);
        if (off >= 8 && !(m.get(l.key) ?? []).includes("Cheapest")) add(l.key, `${off}% under`);
      }
    }
    return m;
  }, [p.listings, p.allListings]);

  /* the list is a card of its own under the map (phone) or beside it (wide); on a phone its height has four resting places and the map card above takes what is left, so the map is always
     fitted to the room it really has */
  const safe = useSafeBottom();
  const foot = p.footerShown === false;
  const rest = (foot ? REST : REST + FOOT) + safe + (p.detail && p.sheet ? 36 : 0); // an opened listing at rest shows its name and ticket line whole above the bar (36px more than the rail needs)
  const heights = { mini: rest, peek: rest, half: Math.round(vh * 0.54), full: Math.max(Math.round(vh * 0.8), vh - 128) } as const; /* full: the map above shrinks to one slim "Show map" bar (about 48px under the page header) */
  /* the room the drawer keeps in the page (the map card gets the rest). It changes once per move, not every frame: the drawer slides over the map while it moves, and the map is
     resized when the drawer has come to rest (growing) or as it starts (shrinking, so no gap opens under the map). Resizing the map every frame is what made dragging stutter. */
  const [room, setRoom] = useState<number>(heights[p.snap]);
  /* "mini" is the wide panel's hidden state; a phone's drawer no longer folds below rest, so there it reads as rest */
  const mini = !p.sheet && p.snap === "mini";
  const [moving, setMoving] = useState(false);
  const hv = useMotionValue<number>(heights[p.snap]);
  useEffect(() => {
    if (!p.sheet) return;
    const to = heights[p.snap];
    if (to <= room) setRoom(to);
    const c = animate(hv, to, { ...(reduce ? { duration: 0 } : SPRING), onComplete: () => setRoom(to) });
    return () => c.stop();
  }, [p.sheet, p.snap, vh, safe, foot, !!p.detail]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { scroller.current?.scrollTo({ top: 0 }); }, [p.detail?.key]);

  /* dragging the handle sets the height directly (the map card follows); on release it settles on the nearest resting place, with a little push for a flick */
  const onPan = (_: unknown, info: PanInfo) => { dragged.current = true; hv.stop(); hv.set(Math.max(heights.mini, Math.min(heights.full, hv.get() - info.delta.y))); };
  const onPanEnd = (_: unknown, info: PanInfo) => {
    const at = hv.get() - info.velocity.y * 0.18;
    const near = (Object.entries(heights) as [Snap, number][]).filter(([k]) => k !== "mini").sort((a, b) => Math.abs(a[1] - at) - Math.abs(b[1] - at))[0][0];
    p.onSnap(near);
    if (near === p.snap) animate(hv, heights[near], { ...(reduce ? { duration: 0 } : SPRING), onComplete: () => setRoom(heights[near]) });
  };

  /* the handle is a button: a tap raises the drawer from rest to half, and lowers it from half or full back to rest (a drag still sizes it freely) */
  const dragged = useRef(false);
  const up = p.snap === "peek" || p.snap === "mini";
  const handle = (
    <button type="button" aria-label={up ? "Show more listings" : "Show more map"} aria-expanded={!up}
      onPointerDown={() => { dragged.current = false; }}
      onClick={(e) => { e.stopPropagation(); if (dragged.current) return; p.onSnap(up ? "half" : "peek"); }}
      className="group/handle mx-auto -my-2 grid h-6 w-20 cursor-pointer place-items-center rounded-full outline-none focus-visible:shadow-[0_0_0_2px_var(--h-focus)]">
      <span aria-hidden className="h-1 w-9 rounded-full bg-current opacity-25 transition-[opacity,width] duration-200 [@media(hover:hover)]:group-hover/handle:w-11 [@media(hover:hover)]:group-hover/handle:opacity-45" />
    </button>
  );
  /* 2026-11-30 the deck: its height follows a drag by its top (handle, count, rail), and settles on rest or open with a push for a flick */
  const deckSpring = reduce ? { duration: 0 } : { type: "spring" as const, stiffness: 420, damping: 38 };
  const safeTop = useSafe("top");
  const lo = deckHeight("peek", vh, safe, safeTop, !!p.pick), mid = deckHeight("open", vh, safe, safeTop), hi = deckHeight("full", vh, safe, safeTop);
  const heightOf = (d: Deck) => (d === "full" ? hi : d === "open" ? mid : lo);
  const dh = useMotionValue(heightOf(p.deck ?? "peek"));
  const lift = useMotionValue(0);
  useLayoutEffect(() => { if (!p.rise) return; lift.set(reduce ? 0 : 150); const c = animate(lift, 0, { type: "spring", stiffness: 260, damping: 30 }); return () => c.stop(); }, [p.rise]); // eslint-disable-line react-hooks/exhaustive-deps -- the 3D view closed: the deck comes up from below once the map is back
  const ride = useTransform(dh, (v) => Math.min(v, mid)); // what stands on the deck's top edge follows it up to the "open" height; past that the deck covers it
  useEffect(() => { p.onDeckH?.(ride); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!p.sheet) return; const c = animate(dh, heightOf(p.deck ?? "peek"), deckSpring); return () => c.stop(); }, [p.sheet, p.deck, lo, mid, hi]); // eslint-disable-line react-hooks/exhaustive-deps
  const rail = useRef<HTMLUListElement>(null);
  useEffect(() => { rail.current?.scrollTo({ left: 0, behavior: reduce ? "auto" : "smooth" }); }, [p.listings[0]?.key]); // eslint-disable-line react-hooks/exhaustive-deps -- the view changed: the rail starts again at the best place in it
  /* with a pick shown as its card, pulling the deck down past its rest lets it go (the same as the cross on the card) */
  const dPan = (_: unknown, i: PanInfo) => { dragged.current = true; dh.stop(); const floor = p.pick && !open ? lo - 150 : lo - 6; const y = dh.get() - i.delta.y; dh.set(Math.max(floor, Math.min(hi, y))); };
  const dPanEnd = (_: unknown, i: PanInfo) => {
    { const pulled = lo - dh.get(); if (p.pick && !open && (pulled > 56 || (i.velocity.y > 600 && pulled > 12))) { p.onPickClear?.(); return; } }
    /* the nearest of the three resting heights to where the drag was heading (its push counted) */
    const at = dh.get() - i.velocity.y * 0.2;
    const to = (["peek", "open", "full"] as Deck[]).sort((a, b) => Math.abs(heightOf(a) - at) - Math.abs(heightOf(b) - at))[0];
    /* 2026-12-01 with a pick on its card, pulling the deck up opens that pick's own page (the same as a tap on the card), not the list of other places */
    if (p.pick && !open && to !== "peek") { animate(dh, lo, deckSpring); p.onPickOpen?.(); return; }
    p.onDeck?.(to);
    if (to === (p.deck ?? "peek")) animate(dh, heightOf(to), deckSpring);
  };
  const showFilters = Boolean(p.filters) && !p.detail && !p.page && !mini;
  const filterRow = showFilters ? (
    <>
      <AnimatePresence initial={false}>
        {p.sheet && p.topRow && !p.detail ? <motion.div key="toprow" className="shrink-0 overflow-hidden px-3" initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0, transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }} transition={{ duration: 0.3, ease: EASE }}>
            {/* the room opens, and the chips fade and slide down into it from the top; leaving, they slide back up as the room closes */}
            <motion.div className="pb-1 pt-1" initial={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12, transition: { duration: 0.16 } }} transition={{ duration: 0.3, ease: EASE, delay: 0.04 }}>{p.topRow}</motion.div>
          </motion.div> : null}
      </AnimatePresence>
      <div className="shrink-0 px-3 pb-1">{p.filters}</div>
    </>
  ) : null;
  /* why the list is empty, said once for every place that shows it (the full list and the phone's resting row): wheelchair spaces, one section, the part of the
     map in view, then the filters; each with the one action that brings seats back */
  const empty: { icon: ReactNode; title: string; text: string; action: { label: string; run: () => void; icon?: ReactNode } | null } =
    /* 2026-11-29 only ticket types behind a code are picked: their seats are on the map with a lock, and the way to buy them is the code */
    p.codeEmpty ? { icon: <LockSimple weight="bold" className="size-8" aria-hidden />, title: p.codeEmpty.title, text: "Their seats are on the map with a lock. Enter the code from the team to buy them.", action: { label: "Enter code", run: p.codeEmpty.onCode } }
    : p.accessEmpty ? { icon: <Wheelchair weight="bold" className="size-8" aria-hidden />, title: "No wheelchair spaces on sale", text: "None are on sale for this game. The box office can arrange one for you.", action: p.onAccessOff ? { label: "Show all seats", run: p.onAccessOff } : null }
    : p.sectionLabel ? { icon: <MapPin weight="bold" className="size-8" aria-hidden />, title: "Nothing in this section", text: "Every listing is in another section.", action: p.onClearSection ? { label: "Show every section", run: p.onClearSection } : null }
    : p.inView ? { icon: <MagnifyingGlassMinus weight="bold" className="size-8" aria-hidden />, title: "Nothing on sale here", text: "Move the map or zoom out to see more seats.", action: { label: "Show the whole map", run: () => resetMapView(), icon: <ArrowsOut weight="bold" aria-hidden /> } }
    : { icon: <Ticket weight="bold" className="size-8" aria-hidden />, title: "Nothing fits those filters", text: "Try fewer tickets, a wider price range or another seat type.", action: p.filtered ? { label: "Clear filters", run: p.onClear } : null };

  /* wide card: the height of the count and filters over the list, so the list starts under them */
  const topBar = useRef<HTMLDivElement>(null);
  const footBar = useRef<HTMLDivElement>(null);
  const [footH, setFootH] = useState(0);
  const [topH, setTopH] = useState(0);
  useEffect(() => { const el = footBar.current; if (!el) { setFootH(0); return; } const ro = new ResizeObserver(() => setFootH(el.offsetHeight)); ro.observe(el); setFootH(el.offsetHeight); return () => ro.disconnect(); }, [foot, p.sheet]);
  useEffect(() => { const el = topBar.current; if (!el) return; const ro = new ResizeObserver(() => setTopH(el.offsetHeight)); ro.observe(el); setTopH(el.offsetHeight); return () => ro.disconnect(); }, [p.sheet, p.snap, !!p.detail, !!p.page]);
  const head = (
    <div className="grid gap-2 px-4 pb-2 pt-2.5">
      <div className="flex min-h-9 items-center justify-between gap-3">
        {p.page && !mini ? (
          <Button variant="ghost" size="sm" className="-ms-2 shrink-0 gap-1" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); p.onPageBack?.(); }} aria-label="Back to the listings"><CaretLeft weight="bold" aria-hidden />{p.pageTitle ?? "Filters"}</Button>
        ) : p.detail && !mini ? (
          (() => { const where = p.sectionLabel && p.sectionLabel !== "this section" ? `All listings in ${secName(p.sectionLabel)}` : "All listings"; /* narrowed to a section: the way back says which one; a long area name is cut, never pushes the header */ return (
          <Button variant="ghost" size="sm" className="-ms-2 min-w-0 gap-1" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); p.onBack?.(); }} aria-label={`Back to ${where.replace(/^All/, "all")}`}><CaretLeft weight="bold" aria-hidden className="shrink-0" /><span className="truncate" title={where}>{where}</span></Button>); })()
        ) : (
          p.sectionLabel && !p.detail ? (
            /* one section: it is named above the count, the way the ticket sites do, and the way back to every section is the arrow beside it (or Back / Escape), not a chip */
            <div className="flex min-w-0 items-center gap-1">
              <Button variant="ghost" size="sm" iconOnly className="-ms-2 shrink-0 max-md:size-11" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); p.onClearSection?.(); }} aria-label="Show every section"><CaretLeft weight="bold" aria-hidden /></Button>
              <h2 className="grid min-w-0 gap-0.5" aria-live="polite">
                {/* "Sec 108", or a named area by its name alone; a long name wraps to a second line rather than being cut */}
                <span className="line-clamp-2 text-[19px] font-semibold leading-tight tracking-[-0.02em] [overflow-wrap:anywhere]" title={p.sectionLabel === "this section" ? undefined : secName(p.sectionLabel)}>{p.sectionLabel === "this section" ? "This section" : secName(p.sectionLabel)}</span>
                <span className="truncate text-[14px] font-medium leading-tight text-h-foreground/60">{p.listings.length === 0 ? "No listings" : `${p.listings.length} ${p.listings.length === 1 ? "listing" : "listings"} available`}</span>
              </h2>
            </div>
          ) : (
          <h2 className="min-w-0 truncate text-[17px] font-semibold tracking-[-0.02em]" aria-live="polite">
            {/* the count leads; "in view" is a quiet add-on. The ticket count is not repeated here: the tickets chip right under it says it (2026-11-28, the long line crowded the sort menu) */}
            {p.detail ? (p.detail.ga ? secName(p.detail.section) : `${secName(p.detail.section)} · ${p.detail.row}`) : p.listings.length === 0 ? (p.inView ? "Nothing in view" : "No listings") : <><Roll n={p.listings.length} /> {p.listings.length === 1 ? "listing" : "listings"}</>}
            {!p.detail && p.listings.length > 0 && (p.inView || !p.sectionLabel) ? <span className="ms-1.5 text-[14px] font-medium text-h-foreground/60">{p.inView ? "in view" : "total"}</span> : null}{/* 2026-12-02 the whole map says "total", so the two counts read as a pair; a tapped section says neither */}
          </h2>
          )
        )}
        <span className="flex shrink-0 items-center gap-2" onPointerDown={(e) => e.stopPropagation()}>
          {p.page && !mini ? (p.onPageClear ? <Button variant="ghost" size="sm" className="-me-2 shrink-0" onClick={(e) => { e.stopPropagation(); p.onPageClear?.(); }}>Clear all</Button> : null) : p.detail && !mini ? null : p.sectionLabel && p.listings.length < 2 ? null /* one section with one listing or none (a GA area always): nothing to sort, and the name gets the room */ : !mini ? (
            <>
            {p.onFilters && p.sheet && p.deck === "peek" && !p.page && !p.detail ? <Button variant="secondary" size="sm" className="shrink-0 gap-1.5" onClick={(e) => { e.stopPropagation(); p.onFilters?.(); }} aria-label={p.filterCount ? `All filters, ${p.filterCount} on` : "All filters"}><SlidersHorizontal weight="bold" className="size-4" aria-hidden />Filters{p.filterCount ? <span className="tabular-nums opacity-70">{p.filterCount}</span> : null}</Button> : null}
            <Select value={p.sort} onValueChange={(v) => p.onSort(v as ListingSort)}>
              <SelectTrigger size="sm" className="w-auto shrink-0 gap-1.5" aria-label="Sort listings"><SelectValue /></SelectTrigger>
              <SelectContent position="popper" align="end" sideOffset={6} className="min-w-[13.5rem]">{SORTS.map((s) => <SelectItem key={s.v} value={s.v} className="whitespace-nowrap">{s.label}</SelectItem>)}</SelectContent>{/* wide enough that "Price: low to high" stays on one line */}
            </Select>
            {p.onClearOffers ? <Button variant="ghost" size="sm" className="-me-2 shrink-0 gap-1 px-2 text-[13px] text-h-muted" onClick={(e) => { e.stopPropagation(); p.onClearOffers?.(); }} aria-label="Clear the ticket types"><X weight="bold" className="size-3.5" aria-hidden />Clear all</Button> : null}
            </>
          ) : null}
        </span>
      </div>
    </div>
  );

  /* folded on a phone there is room for one row only: the filters only (they scroll); the count and the sort mean nothing with the list out of view */
  const miniHead = (
    <div className="grid gap-0 pb-1 pt-2.5">
      <div className="mb-1">{handle}</div>
      <div className="min-w-0 px-3" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>{/* a tap on a filter is the filter's, not the drawer's: it never resizes the drawer */}
        <div className="-my-1">{p.filters}</div>
      </div>
    </div>
  );

  const list = (
    <ul className="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-2 p-0 px-3">{/* one column no wider than the panel, so a long message wraps instead of widening it */}
      {p.listings.slice(0, shown).map((l) => <ListingCard key={l.key} l={l} selected={l.key === p.selectedKey} viewed={p.viewed?.has(l.key)} lit={hoverKey ? hoverKey === l.key : p.hoverSection != null && l.sectionId != null && String(l.sectionId) === p.hoverSection && l.key === cheapestIn.get(String(l.sectionId))} onHover={hoverCard} badges={marks.get(l.key) ?? NO_BADGES} unit={p.unit} venueSlug={p.venueSlug} party={p.party} onPick={pickCard} still={reduce} />)}
      {p.listings.length === 0 && !p.notice ? (
        p.sectionLabel && p.sectionEmpty ? (
          /* 2026-11-29 the section's own empty states, in the library's empty state with an icon: none of the picked ticket type here (a tag), not enough
             seats together (a ticket), or nothing left at all (a pin) */
          <li className="min-w-0 px-3 py-6">
            {(() => {
              const e = p.sectionEmpty!, where = secName(e.name), q = e.q, offer = e.offer;
              const icon = offer ? <Tag weight="bold" className="size-8" aria-hidden /> : q ? <Ticket weight="bold" className="size-8" aria-hidden /> : <MapPin weight="bold" className="size-8" aria-hidden />;
              const title = offer ? `${where} has no ${offer} tickets` : q ? `No ${p.party} tickets together in ${where}` : `${where} is sold out`;
              const elsewhere = !e.elsewhere ? "Show every section" : offer ? "See other sections" : `See ${e.elsewhere} ${e.elsewhere === 1 ? "listing" : "listings"} elsewhere`;
              return (
                <Empty size="sm">
                  <EmptyHeader>
                    <EmptyMedia>{icon}</EmptyMedia>
                    <EmptyTitle>{title}</EmptyTitle>
                    <EmptyDescription>{offer ? "Other ticket types are on sale in this section." : q ? `The most you can sit together here is ${q} ${q === 1 ? "ticket" : "tickets"}, ${e.count} ${e.count === 1 ? "place" : "places"} from ${listingPrice(e.from ?? 0)} a seat.` : "There are no tickets left here for this game."}</EmptyDescription>
                  </EmptyHeader>
                  {/* one action per content block, so they stack in the narrow panel (the block puts its children side by side from 640px of screen) */}
                  {offer && p.onClearOffers ? <EmptyContent><Button variant="outline" size="md" onClick={p.onClearOffers}>Show all ticket types</Button></EmptyContent> : null}
                  {!offer && q && p.onParty ? <EmptyContent><Button variant="outline" size="md" onClick={() => p.onParty?.(q)}>Show {q} {q === 1 ? "ticket" : "tickets"} here</Button></EmptyContent> : null}
                  <EmptyContent><Button variant="ghost" size="md" onClick={p.onClearSection}>{elsewhere}</Button></EmptyContent>
                </Empty>
              );
            })()}
          </li>
        ) : (
        <li className="px-3 py-6">
          {/* the library's empty state, its filter version ("Plain media" in Storybook, Feedback/Empty): a plain icon, a title, one line, one outline action */}
          <Empty size="sm">
            <EmptyHeader>
              <EmptyMedia>{empty.icon}</EmptyMedia>
              <EmptyTitle>{empty.title}</EmptyTitle>
              <EmptyDescription>{empty.text}</EmptyDescription>
            </EmptyHeader>
            {empty.action ? <EmptyContent><Button variant="outline" size="md" onClick={empty.action.run}>{empty.action.icon}{empty.action.label}</Button></EmptyContent> : null}
          </Empty>
        </li>
        )
      ) : null}
      {p.listings.length > shown ? <li className="flex justify-center py-2"><Button variant="secondary" size="md" onClick={() => setShown((n) => n + SHOW)}>Show {Math.min(SHOW, p.listings.length - shown)} more</Button></li> : null}
    </ul>
  );

  /* list and detail trade places: the one leaving fades out quickly (120ms, it is waited for), the one arriving slides in from its side; a slow exit made every tap feel late */
  const body = (
    <AnimatePresence mode="wait" initial={false}>
      {p.page ? (
        <motion.div key="page" className="px-3 pb-3" initial={reduce ? false : { opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: 16, transition: { duration: 0.12, ease: EASE } }} transition={{ duration: 0.24, ease: EASE }}>
          {p.page}
        </motion.div>
      ) : p.detail ? (
        <motion.div key="detail" initial={reduce ? false : { opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: 16, transition: { duration: 0.12, ease: EASE } }} transition={{ duration: 0.26, ease: EASE }}>
          {p.detail.ga ? <GaDetail l={p.detail} party={p.party} unit={p.unit} venueSlug={p.venueSlug} maxQty={p.maxQty} onQty={p.onQty} onTier={p.onGaTier} /> : <Detail l={p.detail} listings={p.listings} party={p.party} unit={p.unit} venueSlug={p.venueSlug} start={p.detailStart ?? 0} onSlide={(n) => p.onSlide?.(n)} onToggle={p.onToggle} onQty={p.onQty} maxQty={p.maxQty} reducedFrom={p.reducedFrom} pool={p.allListings} onSeatMap={p.onSeatMap} />}
        </motion.div>
      ) : (
        <motion.div key="list" className="grid gap-2" initial={reduce ? false : { opacity: 0, x: -28 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -16, transition: { duration: 0.12, ease: EASE } }} transition={{ duration: 0.26, ease: EASE }}>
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
        <div hidden={foot} className="pointer-events-auto absolute bottom-3 right-3 z-30 w-[400px] max-w-[calc(100%-24px)] rounded-[32px] has-[[data-pill]]:w-auto has-[[data-pill]]:rounded-full has-[[data-pill]]:p-1.5 bg-[color-mix(in_oklab,var(--h-surface-secondary)_50%,var(--h-surface))] [:root[data-nt=light]_&]:bg-[color-mix(in_oklab,#000_5%,var(--h-surface))] p-3 text-h-foreground">{p.footer}</div>
      </>
    );
    return (
      <>
        {/* 2026-12-02 the fold eases out on a slightly longer, softer curve than the rest of the page (FOLD). The card inside keeps its 400px and is clipped as the section narrows; it used to shrink with it (flex-1), which re-laid its contents on every frame. */}
        <motion.section key="wide" aria-label="Listings" aria-hidden={mini || undefined} className={`relative z-10 flex shrink-0 self-stretch rounded-[32px] ${moving || mini ? "overflow-hidden" : "overflow-visible"}`} initial={false} onAnimationStart={() => setMoving(true)} onAnimationComplete={() => setMoving(false)}
          animate={{ width: mini ? 0 : 400, marginLeft: mini ? -12 : 0, opacity: mini ? 0 : 1 }} transition={reduce ? { duration: 0 } : FOLD}>
          <div className="flex w-[400px] shrink-0 flex-col rounded-[32px] bg-[var(--lc)] [--lc:color-mix(in_oklab,var(--h-surface-secondary)_50%,var(--h-surface))] [:root[data-nt=light]_&]:[--lc:color-mix(in_oklab,#000_5%,var(--h-surface))] text-h-foreground">
            {/* the listings run under the count and the filters, which sit on a blur that fades out downward (no hard edge where the list is cut) */}
            <div className="relative min-h-0 flex-1 rounded-[32px] [clip-path:inset(0_round_32px)]">{/* clipped to the card's shape: a backdrop blur ignores a rounded corner and showed the map behind it in the corners */}
              <div ref={scroller} className="absolute inset-0 overflow-y-auto overscroll-contain [scrollbar-width:none]" style={{ paddingTop: topH, paddingBottom: foot ? 12 : footH + 12 }}>{body}</div>
              <div ref={topBar} className="absolute inset-x-0 top-0 z-10">
                {/* the fading blur: the list, and an opened listing as it scrolls, run under what sits up here (the count and filters, or the back link); only a filter page has the card's plain colour */}
                <span aria-hidden className={`pointer-events-none absolute inset-x-0 top-0 rounded-t-[32px] ${p.page ? "bottom-0 bg-[var(--lc)]" : `${p.detail ? "-bottom-3" : "-bottom-8"} ${FADE_TOP}`}`} />
                <div className="relative">{head}{filterRow}</div>
              </div>
              <AnimatePresence initial={false}>
                {!foot ? (
                  <motion.div key="foot" ref={footBar} className="absolute inset-x-0 bottom-0 z-20" initial={reduce ? false : { opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: 28 }} transition={reduce ? { duration: 0 } : SPRING}>
                    <SheetGlassFooter glassRound="rounded-b-[32px]">{p.footer}</SheetGlassFooter>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </motion.section>
        {mini && p.overlayHost ? createPortal(folded, p.overlayHost) : null}
      </>
    );
  }

  /* at rest (peek) the list is one sideways row of small cards under the filters; pulled up, the full list with its count and sort */
  /* 2026-11-30 a phone has a page, not a drawer: the list runs in the page's own scroll under the map, its filters stick to the top, and an opened listing is a full page of its
     own with a sticky bar for the total and Continue. Nothing has heights to drag, the map does not resize, and there is one way back. */
  const SHEET = "[--sheet:color-mix(in_oklab,var(--h-surface-secondary)_50%,var(--h-surface))] [:root[data-nt=light]_&]:[--sheet:color-mix(in_oklab,#000_5%,var(--h-surface))]"
  const buyBar = foot ? null : <SheetGlassFooter>{p.footer}</SheetGlassFooter>;
  /* 2026-11-30 map first: the map is full screen and the deck floats over it. A listing page (detail) and a filter page open over the deck. */
  const dialog = p.detail;
  if (dialog) {
    return (
      <div aria-label={p.detail ? "Listing" : "Filters"} role="dialog" className={`fixed inset-0 z-50 flex flex-col bg-[var(--sheet)] pt-[env(safe-area-inset-top)] text-h-foreground ${SHEET}`}>
        <div className="shrink-0">{head}</div>
        <div ref={scroller} className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain pb-6 [scrollbar-width:none]">{body}</div>
        {buyBar}
      </div>
    )
  }
  const open = p.deck === "open" || p.deck === "full" || !!p.page; // a filter page is the open drawer's content
  const pool = p.listings.slice(0, 8);
  return (
    <motion.section aria-label="Listings" style={{ height: dh, y: lift, backgroundColor: "var(--h-background)", backgroundImage: "linear-gradient(var(--sheet), var(--sheet))" }} className={`fixed inset-x-0 bottom-0 z-30 flex flex-col overflow-hidden rounded-t-[32px] text-h-foreground shadow-[0_-18px_50px_-18px_rgb(0_0_0/0.55)] ${SHEET}`}>{/* nearly solid, no backdrop blur: a blur over a map that redraws as it moves is paid again on every frame, on the biggest surface on the screen */}
      {/* the top of the deck is where it is dragged from: only vertical moves are the deck's, a sideways swipe on the rail stays the rail's */}
      <motion.div onPan={dPan} onPanEnd={dPanEnd} onPointerDown={() => { dragged.current = false; }} style={{ touchAction: "pan-x" }} className="shrink-0">
        <button type="button" aria-expanded={open} aria-label={open ? "Show more map" : "Show the list"} onPointerDown={() => { dragged.current = false; }} onClick={() => { if (dragged.current) return; if (p.pick && !open) p.onPickOpen?.(); else p.onDeck?.(p.deck === "open" ? "peek" : "open"); }} className="mx-auto grid h-6 w-20 place-items-center rounded-full outline-none"><span aria-hidden className="h-1 w-9 rounded-full bg-current opacity-25" /></button>
        {!open && p.pick ? null : open || foot ? head : null}
        {!open && foot ? (
          p.listings.length ? (
            <ul ref={rail} className="m-0 flex list-none snap-x snap-mandatory scroll-px-3 gap-2 overflow-x-auto overscroll-x-contain px-3 pb-3 [scrollbar-width:none]">
              {pool.map((l) => <RailCard key={l.key} l={l} badge={marks.get(l.key)?.[0]} unit={p.unit} venueSlug={p.venueSlug} onPick={() => p.onPick(l)} />)}
              {p.listings.length > pool.length ? <li className="shrink-0 snap-start"><button type="button" onClick={() => p.onDeck?.("open")} className="grid h-[76px] w-[112px] place-items-center rounded-[20px] bg-[color-mix(in_oklab,var(--h-foreground)_7%,transparent)] text-[14px] font-semibold outline-none active:scale-[0.97]">+{p.listings.length - pool.length} more</button></li> : null}
            </ul>
          ) : p.sectionLabel && p.sectionEmpty ? (() => {
            /* the section tapped has nothing for this pick: why (it does not sell the ticket type, not that many together, or sold out), and the one way on */
            const e = p.sectionEmpty!, where = secName(e.name), offer = e.offer, q = e.q;
            const title = offer ? `${where} has no ${offer} tickets` : q ? `No ${p.party} tickets together in ${where}` : `${where} is sold out`;
            const run = offer && p.onClearOffers ? p.onClearOffers : !offer && q && p.onParty ? () => p.onParty?.(q) : p.onClearSection;
            const label = offer && p.onClearOffers ? "All ticket types" : !offer && q && p.onParty ? `Show ${q}` : "Every section";
            return (
              <div className="flex items-center gap-3 px-4 pb-3">
                <p className="m-0 min-w-0 flex-1 text-[14px] font-medium leading-snug">{title}</p>
                <Button variant="secondary" size="md" className="shrink-0" onClick={run}>{label}</Button>
              </div>
            );
          })() : <p className="m-0 px-4 pb-3 text-[14px] text-h-foreground/65">Move the map, or zoom out, to see more places.</p>
        ) : null}
        {!open && p.pick ? <PickCard pick={p.pick} venueSlug={p.venueSlug} moved={() => dragged.current} onOpen={() => p.onPickOpen?.()} onClear={() => p.onPickClear?.()} /> : null}
      </motion.div>
      {open ? (
        <>
          {filterRow}
          <div ref={scroller} className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain pb-6 [scrollbar-width:none]">{body}</div>
        </>
      ) : <div className="flex-1" />}
      {!open && p.pick ? null : buyBar}
    </motion.section>
  )
}
