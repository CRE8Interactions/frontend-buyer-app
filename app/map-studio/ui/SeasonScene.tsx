"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { secPair } from "@/lib/secName";
import { AnimatePresence, motion, useReducedMotion, type MotionValue } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, CaretDown, CaretLeft, CaretUp, Clock, HandTap, Info, ListBullets, MapPin, Minus, Plus, Sparkle, SlidersHorizontal, Ticket, Wheelchair, X, MapTrifold } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import { Badge } from "@/components/ui/badge";
import { InteractiveSeatmap } from "@/components/organisms/InteractiveSeatmap";
import { PlayerSeatmap, checkoutStill, closeSeatView, mapHas3D, onMapHas3D, onSeatViewOpen, onSeatViewReady, resetMapView, seatViewIsOpen, viewFromSeat } from "./PlayerSeatmap";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PartyPrompt } from "./PartyPrompt";
import { OfferStubs, UnlockCodeDialog } from "./OfferStubs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Loader } from "@/components/ui/loader";
import { Slider } from "@/components/ui/slider";
import { Toggle } from "@/components/ui/toggle";
import useSeatmapStore from "@/stores/seatmapStore";
import { useImageReady } from "@/hooks/useImageReady";
import type { TicketGroup } from "@/stores/filtersStore";
import { listingPrice, money } from "@/lib/money";
import { ticketGroupUnitPrice } from "@/lib/ticketGroupUnitPrice";
import { NumberStepper, NumberStepperDecrementButton, NumberStepperGroup, NumberStepperIncrementButton, NumberStepperValue } from "@/components/ui/number-stepper";
import { GamesList, type Game } from "./SeasonGames";
import { EASE, Money } from "./SeasonMotion";
import { togetherAt, seatNumberOf, gaAreaOf, gaEventQuantityCap, gaListingOf, mapHasAccessible, maxRowCapacity, pickGa, reselect, rowIdOf, besidePick, chooseOffer, applyOfferOnMap, offerTitle, offersOf, offerIdsForNames, mergeOfferSelection, offerNamesForIds, offerNamesFromSearchParams, hydrateTicketingFromSearch, unlockCode, unlockAccessCodes, bestStart, rowListingsFor, toggleInListing, lockedIn, accessibleSectionIds, applyAvailability, groupSeats, hasAccessible, listingsFor, longestRun, pickListing, pickTogether, seatKinds, slideMax, splitListingsFor, getAccessCodeTokens, seatedPartySizeBlockReason, allowedPartySizes, clampListingDetailQty, type Listing, type ListingSort, type PriceRange, type SeatFilter, type SeatKind, type SeatKindInfo } from "./SeasonSeatmap";
import {
  accessCodesFromTokens,
  hasListingQueryFilters,
  listingFiltersFromSearch,
  listingSearchMatchesFilters,
  offerIdFromAccessToken,
  parseTicketingSearchParams,
  ticketingFiltersFetchKey,
  listingAccessCodeTokensForUrl,
  listingOfferIdsForUrl,
  listingSortFromTicketingUrl,
  ticketingSearchHref,
  ticketingSortFromListingUi,
  type TicketingFilters,
} from "@/lib/ticketingQuery";
import { mergeAccessCodeEntries } from "@/lib/offerCodeAccess";
import {
  seatedPerOfferCheckoutRestriction,
} from "@/lib/ticketQuantityLimits";
import { invalidOfferQuantityError } from "@/lib/mapSelection";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { appliedFilters, dollars, FilterPanel, FilterRail, KindPicker, type FilterFocus, type FilterRailProps } from "./SeatFilters";
import { MapVenue, SectionLocator, apiPlanKey } from "./SectionLocator";
import { ListingCard, ListingsPanel, MINI, Pictures, sectionPreviewSrc, PEEK, sheetCover, deckCover, useSafeBottom, secName, type Snap, type Deck } from "./SeatListings";
import useFiltersStore from "@/stores/filtersStore";
import { priceIncludes } from "@/lib/priceNote";
import type { Team } from "@/app/[slug]/teams";

/* The seat page. The map is the whole page, edge to edge. Everything you can do floats above it and stays out of the way, the way a desktop keeps its notifications and its dock:
   a dock at the bottom holds the commands (how many tickets, the price, find seats for me, the total and the way on), a small card above it says what to do, and every place you pick
   slides in from the right as its own card you can swipe away. The only team colour is the primary button and the seats you pick. A place is always written Sec, Row, Seat. */

/* the price tags on the map: off while the map's smoothness is being worked on (they re-scale on every frame of a zoom) */
const SHOW_PRICE_PINS = false;

const SPRING = { type: "spring", stiffness: 460, damping: 36 } as const;
const SOFT = { type: "spring", stiffness: 300, damping: 28 } as const;
/* frosted glass: the site's own recipe (globals.css): bars and tips are glass-float, cards that hold text are glass-panel. It carries its own rim and shadow. */
const GLASS = "glass glass-float";
const GLASS_CARD = "glass glass-panel";
/* on glass the stepper's round buttons are a light veil instead of the dark surface fill, and their icons are the full foreground colour (token overrides, so the library part is untouched) */
/* the words for what a seat costs: a season seat is priced "a game"; the single-event page (eventMode) prices "a seat" */
const Wording = createContext({ one: "a game", many: "a game each", price: "Price a game" });
/* a divider like the one between tabs: a hairline, half the height, in the current colour at 15% */
function Sep() { return <motion.span layout="position" transition={SPRING} aria-hidden className="mx-1 hidden h-5 w-px shrink-0 rounded-[8px] bg-current opacity-15 md:block" />; }

type Cmd = {
  n: number; maxSeats: number; ready: boolean; party: number; setParty: (v: number) => void;
  min: number; max: number; value: [number, number]; setValue: (v: [number, number]) => void;
  access: boolean; setAccess: (v: boolean) => void; hasAccess: boolean;
  /** the kinds of seat shown (standard, resale, accessible, named offers); none chosen is the usual map. The accessible toggle is a shortcut for one of them. */
  kinds: SeatKind[]; setKinds: (v: SeatKind[]) => void; kindOptions: SeatKindInfo[];
  note: string; find: () => void; onPay: () => void;
  payLabel: string;
  payPending: boolean;
  /** the single-event page: the dock holds the ticket count (a stepper) and a button that finds the best seats together for it */
  stepper?: boolean;
};

function PayCtaButton({ label, pending, size = "md", variant = "primary", className, disabled, onClick }: {
  label: string; pending: boolean; size?: "md" | "lg"; variant?: "primary" | "secondary"; className?: string; disabled?: boolean; onClick: () => void;
}) {
  return (
    <Button size={size} variant={variant} className={className} disabled={disabled || pending} pending={pending} onClick={onClick}>
      {label}{pending ? null : <ArrowRight weight="bold" aria-hidden />}
    </Button>
  );
}

/** small labels over the values, in one row: Sec, Row, Seat(s) */
function Place({ section, row, seats, count }: { section: string; row: string; seats: string; count: number }) {
  const cells: [string, string, string][] = [["Sec", section, "shrink-0 max-w-20"], ["Row", row, "shrink-0"], [count === 1 ? "Seat" : "Seats", seats, "min-w-0 flex-1"]];
  return (
    <div className="flex min-w-0 items-start gap-5">
      {cells.map(([label, value, cls]) => (
        <div key={label} className={`min-w-0 ${cls}`}>
          <p className="text-sm font-semibold leading-none">{label}</p>
          <p className="mt-1.5 truncate text-[17px] font-semibold leading-none tracking-[-0.01em] tabular-nums">{value}</p>
        </div>
      ))}
    </div>
  );
}

type Group = ReturnType<typeof groupSeats>[number];

/** one picked place, a frosted glass card in the dock's list of your seats: the place in the pass style (small labels over large numerals), what it costs, or take it off */
function SeatRow({ g, still, onDrop }: { g: Group; still: boolean; onDrop: () => void }) {
  const w = useContext(Wording);
  /* a general-admission pick has no row or seats: the area, "Not assigned", and how many tickets */
  const cells: [string, string][] = g.ga ? [secPair(g.section), ["Seat", "Not assigned"], [g.count === 1 ? "Ticket" : "Tickets", String(g.count)]] : [secPair(g.section), ["Row", g.row], [g.count === 1 ? "Seat" : "Seats", g.seats]];
  return (
    <motion.li
      layout={still ? false : "position"}
      initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 28, transition: { duration: 0.14 } }} transition={SPRING}
      className={`grid items-center gap-3 rounded-[18px] bg-[color-mix(in_oklab,var(--h-foreground)_7%,transparent)] py-2 pl-4 pr-1.5 max-md:py-1 ${g.accessible ? "grid-cols-[minmax(0,1fr)_auto_auto_auto]" : "grid-cols-[minmax(0,1fr)_auto_auto]"}`}
    >
      {/* the same three columns in every row, so Section, Row and Seat line up from one row to the next */}
      <div className="grid min-w-0 grid-cols-[4.25rem_3.5rem_minmax(0,1fr)]">
        {cells.map(([label, value], i) => (
          <div key={label} className={`grid min-w-0 content-center gap-0.5 ${i ? "border-l border-foreground/10 pl-3.5" : ""}`}>
            <small className="text-sm font-medium leading-4 text-h-foreground/70">{label}</small>
            <b className="truncate text-xl font-medium leading-6 tracking-[-0.02em] tabular-nums">{value}</b>
          </div>
        ))}
      </div>
      {g.accessible ? (
        <span role="img" aria-label="Accessible seating" title="Accessible seating" className="grid size-8 place-items-center rounded-full bg-[#F4BC16] text-[#0B1220]"><Wheelchair weight="bold" className="size-[18px]" aria-hidden /></span>
      ) : null}
      <span className="grid justify-items-end gap-0.5 whitespace-nowrap leading-none tabular-nums">
        <b className="text-base font-medium tracking-[-0.01em]">{listingPrice(g.price)}</b>
        <small className="text-sm text-h-foreground/70">{g.count > 1 ? w.many : w.one}</small>
      </span>
      <span className="flex items-center">
        <Button variant="ghost" size="sm" iconOnly className="max-md:size-11" aria-label={`Remove Sec ${g.section}, Row ${g.row}`} onClick={onDrop}><X weight="bold" aria-hidden /></Button>
      </span>
    </motion.li>
  );
}

/** the guide: a toast with a hand that taps. Step one: tap a section (it zooms in). Step two: tap a seat. It is gone at the next click (a zoom does not count). */
function Hint({ c, show, stage }: { c: Cmd; show: boolean; stage: 0 | 1 | 2 }) {
  return (
    <AnimatePresence mode="wait">
      {show && (
        <motion.div key={c.note || `tap${stage}`} role="status" initial={{ opacity: 0, y: -14, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.96, transition: { duration: 0.16 } }} transition={SPRING}
          className={`pointer-events-auto flex max-w-full items-center gap-3 rounded-full glass glass-float py-3 pl-3 pr-7`}>
          <span className="relative grid size-12 shrink-0 place-items-center rounded-full bg-h-default">
            {c.note ? <Info weight="bold" className="size-6" aria-hidden /> : (
              <>
                <motion.span aria-hidden className="absolute inset-0 rounded-full border border-current" initial={{ scale: 0.6, opacity: 0.5 }} animate={{ scale: 1.5, opacity: 0 }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeOut" }} />
                <motion.span className="grid" animate={{ y: [0, 3, 0], scale: [1, 0.88, 1] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut", times: [0, 0.35, 1] }}><HandTap weight="bold" className="size-6" aria-hidden /></motion.span>
              </>
            )}
          </span>
          <span className="grid min-w-0 leading-snug">
            <b className="truncate text-base font-semibold">{c.note ? "Nothing there" : stage === 1 ? "Now tap a seat" : "Tap a section on the map"}</b>
            <span className="truncate text-sm">{c.note || (stage === 1 ? "Tap any blue seat to pick it." : "It zooms in so you can see its seats.")}</span>
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** a small count on a filter button: how many kinds of seat are chosen */
/* it sits on the button's corner, not in its row, so it never takes room from the label */
const KindBadge = ({ n }: { n: number }) => (n ? <span className="pointer-events-none absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-[var(--t,var(--green))] text-[13px] font-semibold leading-none text-white tabular-nums ring-2 ring-[color-mix(in_oklab,var(--h-overlay)_90%,transparent)]" aria-hidden>{n}</span> : null);

/** 2026-11-30 a standing area sold as more than one ticket type, tapped on the map while the listings are folded away: nothing is picked blind. The types are listed as
   radio cards (the team colour on the chosen one), with how many tickets and one button that adds them. */
function GaChoice({ name, tiers, party, maxQty, onAdd, onClose }: { name: string; tiers: { key: string; name: string; price: number; available: number }[]; party: number; maxQty: number; onAdd: (key: string, qty: number) => void; onClose: () => void }) {
  const included = useFiltersStore((st) => priceIncludes(st.event as Parameters<typeof priceIncludes>[0]));
  const [key, setKey] = useState(tiers[0]?.key ?? "");
  const tier = tiers.find((t) => t.key === key) ?? tiers[0];
  const max = Math.max(
    1,
    Math.min(tier?.available ?? 1, gaEventQuantityCap()),
  );
  const [want, setWant] = useState(party);
  const qty = Math.max(1, Math.min(want, max));
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  if (!tier) return null;
  return (
    <motion.div role="dialog" aria-label={`Choose a ticket type for ${secName(name)}`} initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.98 }} transition={SPRING}
      style={{ transformOrigin: "100% 100%" }} className={`pointer-events-auto absolute bottom-[92px] right-3 z-30 grid w-[min(380px,calc(100%-24px))] gap-2 rounded-[26px] ${GLASS_CARD} p-3 text-h-foreground [--glass-fill-panel:color-mix(in_oklab,var(--h-overlay)_95%,transparent)]`}>
      <div className="flex items-start justify-between gap-2 px-1">
        <span className="grid min-w-0 gap-0.5"><b className="truncate text-[17px] font-semibold leading-tight tracking-[-0.015em]">{secName(name)}</b><small className="text-[13px] leading-snug text-h-foreground/65">No assigned seat · choose a ticket type</small></span>
        <Button variant="ghost" size="sm" iconOnly className="-me-1 -mt-1" aria-label="Close" onClick={onClose}><X weight="bold" aria-hidden /></Button>
      </div>
      <div className="grid gap-2" role="radiogroup" aria-label="Ticket type">
        {tiers.map((t) => {
          const on = t.key === tier.key;
          return (
            <button key={t.key} type="button" role="radio" aria-checked={on} onClick={() => setKey(t.key)}
              className={`grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[18px] px-3.5 py-3 text-left outline-none transition-[box-shadow,background-color,scale] duration-150 [transition-timing-function:var(--e-out)] focus-visible:shadow-[0_0_0_2px_var(--h-focus)] active:scale-[0.985] ${on
                ? "bg-[color-mix(in_oklab,var(--t,var(--green))_14%,transparent)] shadow-[inset_0_0_0_1.5px_var(--t,var(--green))]"
                : "bg-h-foreground/[0.06] shadow-[inset_0_0_0_1.5px_transparent] [@media(hover:hover)]:hover:bg-h-foreground/[0.09] [:root[data-nt=light]_&]:bg-black/[0.035]"}`}>
              <span aria-hidden className={`grid size-5 place-items-center rounded-full transition-colors duration-150 ${on ? "bg-[var(--t,var(--green))] text-[var(--on-t,#fff)]" : "shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--h-foreground)_30%,transparent)]"}`}>{on ? <Check weight="bold" className="size-3" /> : null}</span>
              <span className="grid min-w-0 gap-0.5"><span className="text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">{t.name}</span>{t.available <= 10 ? <span className="text-[13px] text-h-foreground/65">Only {t.available} left</span> : null}</span>
              <b className="text-[16px] font-semibold tabular-nums tracking-[-0.015em]">{money(t.price)}</b>
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <NumberStepper size="lg" className="shrink-0" minValue={1} maxValue={max} value={qty} onChange={setWant} aria-label="How many tickets">
          <NumberStepperGroup><NumberStepperDecrementButton /><NumberStepperValue /><NumberStepperIncrementButton /></NumberStepperGroup>
        </NumberStepper>
        <Button size="lg" className="min-w-0 flex-1" onClick={() => onAdd(tier.key, qty)}>Add tickets · {money(tier.price * qty)}</Button>
      </div>
      {included ? <small className="px-1 text-end text-[13px] leading-snug text-h-foreground/55">Prices include {included}</small> : null}
    </motion.div>
  );
}

/** the bar under the listings: what you have picked and the way on. Tap the total to see every seat you picked and take any off. */
/* 2026-11-29 a one-game pick is always one row or one GA area (the one-row rule), so it needs no list: the bar says what you are buying. A small preview of where
   it is and the place in full (it wraps, never "Stand..."); then the total with how many it buys and what the price includes, and Clear beside Continue (no toast-style cross).
   Tapping the summary brings the listing back in the side panel (the drawer rises on a phone) and the seats back into view on the map.
   pill: desktop with the listings folded away (the map fills the window), the same facts in one rounded row over the map. */
/* the cube of the pill's 2D/3D button: six see-through faces in the text colour; the last face is the front, the only one left once the cube lies flat */
const VC_CSS = `
.vc{perspective:160px;overflow:hidden;contain:paint;isolation:isolate} /* clipped to the capsule: for single frames (a face seen edge-on) the browser drew a cube face blown up across the map */
.vc-box{position:relative;display:block;width:18px;height:18px;transform-style:preserve-3d;transform:rotateX(-24deg) rotateY(-32deg);transition:transform 1.6s cubic-bezier(.45,0,.2,1)} /* still at rest: the endless turn made the browser flash a block over the map for single frames */
@media(hover:hover){.vc:hover .vc-box{transform:rotateX(156deg) rotateY(148deg);transition-duration:1s}}
.vc-box i{position:absolute;inset:0;display:grid;place-items:center;border-radius:3px;border:1px solid color-mix(in oklab,currentColor 70%,transparent);background:color-mix(in oklab,currentColor 14%,transparent);transition:opacity .25s,background-color .25s}
.vc-box i:nth-child(1){transform:rotateY(180deg) translateZ(9px)}
.vc-box i:nth-child(2){transform:rotateY(90deg) translateZ(9px)}
.vc-box i:nth-child(3){transform:rotateY(-90deg) translateZ(9px)}
.vc-box i:nth-child(4){transform:rotateX(90deg) translateZ(9px)}
.vc-box i:nth-child(5){transform:rotateX(-90deg) translateZ(9px)}
.vc-box i:nth-child(6){transform:translateZ(9px)}
.vc[data-flat] .vc-box,.vc[data-flat]:hover .vc-box{transform:none}
.vc[data-flat] .vc-box i:not(:nth-child(6)){opacity:0}
@media(prefers-reduced-motion:reduce){.vc-box{transition:none}}
`;
function PickSummary({ g, total, soft, pill, compact, onShow, onDrop, onPay, payLabel, payPending, picked }: { g: Group; total: number; soft?: boolean; pill?: boolean; /** the pick's own page is open above: it already names and shows the place, so the bar is only the total and the way on */ compact?: boolean; onShow?: () => void; onDrop: () => void; onPay: () => void; payLabel: string; payPending: boolean; picked: boolean }) {
  const included = useFiltersStore((st) => priceIncludes(st.event as Parameters<typeof priceIncludes>[0]));
  /* the pill over a full-width map carries no plan of its own (the 3D view has one, bottom left). In its place sits one round button that takes the buyer between the map and the view from the seats: it names where it goes ("3D" on the map, "2D" in the view). A custom control: a capsule with a small colourless cube (the text colour, see-through faces) held at a tilt beside the word "3D" (it turns once under the pointer; an endless turn flashed over the map); in the view the cube lies flat as a square beside "2D". CSS only (VC_CSS), transforms and opacity, still under reduced motion. */
  const [seeing, setSeeing] = useState(seatViewIsOpen), [three, setThree] = useState(mapHas3D());
  useEffect(() => onSeatViewOpen(setSeeing), []);
  useEffect(() => onMapHas3D(() => setThree(mapHas3D())), []);
  const flip = three && !g.ga;
  const word = g.ga ? (g.count === 1 ? "ticket" : "tickets") : g.count === 1 ? "seat" : "seats";
  const title = g.ga ? secName(g.section) : `${secName(g.section)} · Row ${g.row} · ${g.count === 1 ? "Seat" : "Seats"} ${g.seats}`;
  const note = included ? `Inc. ${included.replace(" and ", " & ").replace(/\b\w/g, (c) => c.toUpperCase())}` : ""; // "Inc. Taxes & Fees", "Inc. Fees" or "Inc. Taxes", whatever this event includes
  const thumb = (
    <span aria-hidden className={`relative shrink-0 overflow-hidden bg-[color-mix(in_oklab,var(--h-foreground)_5%,var(--h-default))] [:root[data-nt=light]_&]:bg-[color-mix(in_oklab,#000_9%,var(--h-surface))] ${pill ? "size-14 rounded-full" : "size-12 rounded-[12px]"}`}>
      <SectionLocator section={g.section} className="absolute inset-0.5 size-[calc(100%-4px)]" />
    </span>
  );
  const show = "rounded-[18px] text-left outline-none transition-[background-color,scale] duration-150 [transition-timing-function:var(--e-out)] focus-visible:shadow-[0_0_0_2px_var(--h-focus)] active:scale-[0.985] [@media(hover:hover)]:hover:bg-h-foreground/[0.05]";
  const clear = <Button variant="ghost" size="md" className="shrink-0" aria-label="Clear your pick" onClick={onDrop}>Clear</Button>;
  const go = <PayCtaButton label={payLabel} pending={payPending} variant={soft ? "secondary" : "primary"} className="min-w-[8.5rem] shrink-0" disabled={!picked} onClick={onPay} />;
  if (pill) return (
    <div data-pill className="flex items-center gap-2">
      {flip ? (
        <button type="button" data-flat={seeing || undefined} onClick={() => { if (seeing) closeSeatView(); else viewFromSeat(); }} aria-label={seeing ? "Back to the map" : "See the view from your seats in 3D"}
          className="vc flex h-12 shrink-0 cursor-pointer items-center gap-2.5 rounded-full border border-h-foreground/15 bg-[color-mix(in_oklab,var(--h-foreground)_8%,var(--h-surface))] ps-4 pe-4 text-[15px] font-semibold leading-none tracking-[-0.01em] text-h-foreground outline-none transition-[background-color,border-color,scale] duration-150 [transition-timing-function:var(--e-out)] focus-visible:shadow-[0_0_0_2px_var(--h-focus)] active:scale-[0.96] [@media(hover:hover)]:hover:border-h-foreground/30 [@media(hover:hover)]:hover:bg-[color-mix(in_oklab,var(--h-foreground)_14%,var(--h-surface))]">
          <span aria-hidden className="vc-box"><i /><i /><i /><i /><i /><i /></span>
          {seeing ? "2D" : "3D"}
          <style>{VC_CSS}</style>
        </button>
      ) : null}
      <button type="button" onClick={onShow} aria-label={`${title}, ${g.count} ${word}. Show your pick`} className={`flex min-w-0 items-center gap-3 rounded-full py-1.5 pe-3 ${flip ? "ps-2" : "ps-4"} ${show}`}>
        <span className="grid min-w-0 gap-0.5">
          <b className="max-w-[18rem] truncate text-[15px] font-semibold leading-tight tracking-[-0.01em]">{title}</b>
          <small className="truncate text-[13px] leading-snug text-h-foreground/65">{g.count} {word}{note ? ` · ${note}` : ""}</small>
        </span>
      </button>
      <Money value={total} className="shrink-0 px-1 text-[17px] font-semibold leading-none tracking-[-0.02em] tabular-nums" />
      {clear}
      {go}
    </div>
  );
  /* the pick's page is open above, so one row: the total (with what it includes beside the price), then Clear and Continue */
  if (compact) return (
    <div className="flex items-center gap-2">
      <span className="grid min-w-0 flex-1 gap-1 ps-1.5" aria-live="polite">
        <small className="truncate text-sm font-medium leading-none text-h-foreground/85 tabular-nums">Total · {g.count} {word}</small>
        <Money value={total} className="shrink-0 text-[22px] font-semibold leading-none tracking-[-0.02em] tabular-nums" />
      </span>
      <Button variant="secondary" size="md" className="shrink-0" aria-label="Clear your pick" onClick={onDrop}>Clear</Button>
      <PayCtaButton label={payLabel} pending={payPending} variant={soft ? "secondary" : "primary"} className="shrink-0" disabled={!picked} onClick={onPay} />
    </div>
  );
  /* 2026-11-29 two rows: what and how much (the place with its count and what the price includes, the total across from it), then the two actions side by side */
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onShow} aria-label={`${title}, ${g.count} ${word}. Show your pick`} className={`flex min-w-0 flex-1 items-center gap-3 p-1 ${show}`}>
          {thumb}
          <span className="grid min-w-0 gap-0.5">
            <b className="line-clamp-2 text-[15px] font-semibold leading-tight tracking-[-0.01em] [overflow-wrap:anywhere]">{title}</b>
            <small className="truncate text-[13px] leading-snug text-h-foreground/65">{g.count} {word}{note ? ` · ${note}` : ""}</small>
          </span>
        </button>
        <span className="grid shrink-0 justify-items-end gap-1 pe-1" aria-live="polite">
          <small className="text-[13px] leading-none text-h-foreground/65">Total</small>
          <Money value={total} className="text-[20px] font-semibold leading-none tracking-[-0.02em] tabular-nums" />
        </span>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" size="md" className="shrink-0" aria-label="Clear your pick" onClick={onDrop}>Clear</Button>
        <PayCtaButton label={payLabel} pending={payPending} variant={soft ? "secondary" : "primary"} className="flex-1" disabled={!picked} onClick={onPay} />
      </div>
    </div>
  );
}

function PickBar({ total, picked, n, groups, still, onDrop, onPay, payLabel, payPending, soft, onShow, pill, compact }: { pill?: boolean; compact?: boolean; soft?: boolean; total: number; picked: number; n: number; groups: Group[]; still: boolean; onDrop: (g: Group) => void; onPay: () => void; payLabel: string; payPending: boolean; /** one-game pages: bring the pick back into view */ onShow?: () => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!picked) setOpen(false); }, [picked]);
  if (n <= 1 && groups.length === 1 && picked > 0) return <PickSummary g={groups[0]} total={total} soft={soft} pill={pill} compact={compact} onShow={onShow} onDrop={() => onDrop(groups[0])} onPay={onPay} payLabel={payLabel} payPending={payPending} picked={picked > 0} />;
  return (
    <div className="relative">
      <AnimatePresence>
        {open && picked > 0 ? (
          <motion.ul
            key="seats" id="pick-seats" aria-label="Your seats"
            initial={still ? false : { opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.12 } }} transition={SPRING}
            style={{ transformOrigin: "50% 100%" }}
            className="absolute inset-x-0 bottom-full mb-3 grid max-h-[40dvh] gap-1.5 overflow-y-auto overscroll-contain rounded-[26px] glass glass-panel p-1.5 text-h-foreground [--glass-fill-panel:color-mix(in_oklab,var(--h-overlay)_95%,transparent)] [scrollbar-width:none]"
          >
            <AnimatePresence initial={false} mode="popLayout">
              {groups.map((g) => <SeatRow key={g.key} g={g} still={still} onDrop={() => onDrop(g)} />)}
            </AnimatePresence>
          </motion.ul>
        ) : null}
      </AnimatePresence>
      <div className="flex items-center gap-3">
        {picked ? (
          <button type="button" aria-expanded={open} aria-controls="pick-seats" aria-label={`${picked} ${groups.some((g) => g.ga) ? (picked === 1 ? "ticket" : "tickets") : picked === 1 ? "seat" : "seats"}, ${open ? "hide" : "show"} your seats`} onClick={() => setOpen((v) => !v)}
            className="group flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-[color-mix(in_oklab,var(--h-foreground)_9%,transparent)] [:root[data-nt=light]_&]:bg-white [:root[data-nt=light]_&]:shadow-[inset_0_0_0_1px_rgb(0_0_0/0.05)] p-1.5 text-left outline-none transition-[background-color,transform] duration-150 hover:bg-[color-mix(in_oklab,var(--h-foreground)_14%,transparent)] focus-visible:shadow-[0_0_0_2px_var(--h-focus)] active:scale-[0.98]">
            <motion.span key={picked} initial={still ? false : { scale: 0.82 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 520, damping: 20 }} className="grid h-8 shrink-0 place-items-center whitespace-nowrap rounded-full bg-[var(--t,var(--green))] px-3 text-[13px] font-semibold leading-none text-white tabular-nums">{picked} {groups.some((g) => g.ga) ? (picked === 1 ? "ticket" : "tickets") : picked === 1 ? "seat" : "seats"}</motion.span>
            <span className="flex min-w-0 items-baseline gap-1.5 tabular-nums" aria-live="polite">
              <Money value={total} className="text-[17px] font-semibold leading-none tracking-[-0.02em] tabular-nums" />
              {n > 1 ? <span className="truncate text-sm font-medium leading-none opacity-70">{n} games</span> : null}
            </span>
            <span className="ms-auto grid size-8 shrink-0 place-items-center rounded-full bg-h-default text-h-default-foreground"><CaretUp weight="bold" className={`size-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden /></span>
          </button>
        ) : (
          <span className="grid min-w-0 flex-1 content-center gap-0.5 leading-none">
            <span className="truncate text-sm font-semibold">Pick a listing</span>
            <span className="truncate text-sm opacity-70">or tap a section on the map</span>
          </span>
        )}
        <PayCtaButton label={payLabel} pending={payPending} variant={soft ? "secondary" : "primary"} className="min-w-[8.5rem] shrink-0" disabled={!picked} onClick={onPay} />
      </div>
    </div>
  );
}

/** the dock: every command in one raised bar, always in reach */
function Dock({ c, total, picked, still, narrow, groups, onDrop }: { c: Cmd; total: number; picked: number; still: boolean; narrow: boolean; groups: Group[]; onDrop: (g: Group) => void }) {
  /* your seats, in the pill: tap the total to open the list of every seat you have picked */
  const [open, setOpen] = useState(false);
  const [priceOpen, setPriceOpen] = useState(false);
  const w = useContext(Wording);
  useEffect(() => { if (!picked) setOpen(false); }, [picked]);
  const [a, b] = c.value;
  const any = a <= c.min && b >= c.max;
  const seg = still ? {} : { variants: { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: SOFT } } };
  /* on a phone the dock rises from the bottom edge like a sheet, and the Continue button wakes up (a small pop) the moment a seat makes it usable */
  const rise = still || !narrow ? {} : { initial: { y: 120, opacity: 0 }, animate: { y: 0, opacity: 1 }, transition: { ...SOFT, delay: 0.25 } };
  const box = still ? {} : { variants: { hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.35 } } }, initial: "hidden", animate: "show" };
  return (
    <motion.div {...rise} className="relative max-md:w-full max-md:max-w-[34rem]">
    <AnimatePresence>
      {open && picked > 0 ? (
        <motion.ul
          key="seats" id="dock-seats" aria-label="Your seats"
          initial={still ? false : { opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.12 } }} transition={SPRING}
          style={{ transformOrigin: "50% 100%" }}
          className="pointer-events-auto absolute inset-x-0 bottom-full mb-2 grid max-h-[44dvh] gap-1.5 overflow-y-auto overscroll-contain rounded-[26px] glass glass-panel p-1.5 text-h-foreground [--glass-fill-panel:color-mix(in_oklab,var(--h-overlay)_95%,transparent)] [scrollbar-width:none]"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {groups.map((g) => <SeatRow key={g.key} g={g} still={still} onDrop={() => onDrop(g)} />)}
          </AnimatePresence>
        </motion.ul>
      ) : null}
    </AnimatePresence>
    <motion.div {...box} layout transition={SPRING} style={{ borderRadius: narrow ? 28 : 9999 }} className={`pointer-events-auto flex max-w-full items-center justify-center gap-x-1 ${GLASS} p-2 [--glass-fill-float:color-mix(in_oklab,var(--h-overlay)_90%,transparent)] max-md:grid max-md:w-full max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-2 max-md:gap-y-2 max-md:p-2.5`} role="toolbar" aria-label="Seat controls">
      {c.stepper ? (
        /* the single-event page: how many and at what price are one filter. The button says both ("2 tickets · Any price", and how many seats are picked); it opens one card with the stepper and the slider. */
        <motion.div {...seg} layout="position" className="flex min-w-0 items-center gap-2 max-md:col-span-full max-md:order-1">
          <Popover open={priceOpen} onOpenChange={setPriceOpen}>
            <PopoverTrigger asChild>
              <Button variant="secondary" size="lg" className="relative min-w-0 justify-between gap-3 tabular-nums max-md:flex-1 max-md:gap-2 md:w-[16rem]" disabled={!c.ready} aria-label={`Tickets and filters: ${c.party === 1 ? "1 ticket" : `${c.party} tickets`}, ${any ? "any price" : `${dollars(a)} to ${dollars(b)}`}${c.kinds.length ? `, ${c.kinds.length} seat ${c.kinds.length === 1 ? "type" : "types"}` : ""}`}>
                <SlidersHorizontal weight="bold" className="max-md:hidden" aria-hidden />
                <span className="grid min-w-0 flex-1 text-left leading-[1.15]">
                  <b className="truncate text-[15px] font-semibold">{c.party === 1 ? "1 ticket" : `${c.party} tickets`} · {any ? "Any price" : `${dollars(a)} – ${dollars(b)}`}</b>
                  <small className="truncate text-[13px] font-normal opacity-70">{picked >= c.party ? "All seats picked" : `${picked} of ${c.party} picked`}</small>
                </span>
                <KindBadge n={c.kinds.length} />
                <CaretDown weight="bold" className={`shrink-0 transition-transform duration-200 ${priceOpen ? "rotate-180" : ""}`} aria-hidden />
              </Button>
            </PopoverTrigger>
            <PopoverContent side="top" sideOffset={14} className="grid w-[min(340px,calc(100vw-24px))] gap-5">
              <div className="flex items-center justify-between gap-4" role="group" aria-label="Number of tickets">
                <span className="grid gap-0.5 leading-tight"><b className="text-base font-semibold">Tickets</b><small className="text-sm opacity-70">{picked >= c.party ? "All seats picked" : `${picked} of ${c.party} picked`}</small></span>
                <span className="flex items-center gap-2">
                  <Button variant="secondary" size="md" iconOnly className="max-md:size-11" aria-label="One fewer ticket" disabled={c.party <= 1} onClick={() => c.setParty(c.party - 1)}><Minus weight="bold" aria-hidden /></Button>
                  <b className="min-w-6 text-center text-lg font-semibold tabular-nums" aria-live="polite">{c.party}</b>
                  <Button variant="secondary" size="md" iconOnly className="max-md:size-11" aria-label="One more ticket" disabled={c.party >= c.maxSeats} onClick={() => c.setParty(c.party + 1)}><Plus weight="bold" aria-hidden /></Button>
                </span>
              </div>
              <Slider label={w.price} output={() => (any ? "Any" : `${dollars(a)} – ${dollars(b)}`)} min={c.min} max={c.max} step={1} value={[a, b]} disabled={c.max <= c.min} onValueChange={(v) => c.setValue([v[0], v[v.length - 1]])} aria-label={`${w.price}, lowest and highest`} />
              <KindPicker kinds={c.kinds} setKinds={c.setKinds} options={c.kindOptions} />
            </PopoverContent>
          </Popover>
          <Button variant="tertiary" size="lg" className="shrink-0 max-md:size-12 max-md:gap-0 max-md:p-0" disabled={!c.ready} onClick={c.find} aria-label="Best seats together" title="Best seats together"><Sparkle weight="bold" aria-hidden /><span className="max-md:sr-only">Best seats</span></Button>
          {/* on a phone the accessibility filter sits in this same row, as small as the sparkle button, instead of wrapping onto a row of its own */}
          {c.hasAccess ? <Toggle size="lg" iconOnly className="md:hidden max-md:size-12" pressed={c.access} onPressedChange={c.setAccess} aria-label="Accessible seating only" title="Accessible seating only"><Wheelchair weight="bold" aria-hidden /></Toggle> : null}
        </motion.div>
      ) : (
      <motion.div {...seg} layout="position" className={`max-md:min-w-0 ${c.hasAccess ? "" : "max-md:col-span-full"}`}>
        <Popover open={priceOpen} onOpenChange={setPriceOpen}>
          <PopoverTrigger asChild>
            <Button variant="secondary" size="lg" className="relative justify-between gap-2 tabular-nums md:w-[12rem] max-md:w-full max-md:min-w-0" disabled={!c.ready || (c.max <= c.min && c.kindOptions.length < 2)} aria-label={`${w.price}${c.kinds.length ? `, ${c.kinds.length} seat ${c.kinds.length === 1 ? "type" : "types"}` : ""}`}><span className="min-w-0 truncate">{any ? "Any price" : `${dollars(a)} – ${dollars(b)}`}</span><span className="flex shrink-0 items-center gap-2"><KindBadge n={c.kinds.length} /><CaretDown weight="bold" className={`transition-transform duration-200 ${priceOpen ? "rotate-180" : ""}`} aria-hidden /></span></Button>
          </PopoverTrigger>
          <PopoverContent side="top" sideOffset={14} className="grid w-[min(340px,calc(100vw-24px))] gap-5">
            <Slider label={w.price} output={() => (any ? "Any" : `${dollars(a)} – ${dollars(b)}`)} min={c.min} max={c.max} step={1} value={[a, b]} disabled={c.max <= c.min} onValueChange={(v) => c.setValue([v[0], v[v.length - 1]])} aria-label={`${w.price}, lowest and highest`} />
            <KindPicker kinds={c.kinds} setKinds={c.setKinds} options={c.kindOptions} />
          </PopoverContent>
        </Popover>
      </motion.div>
      )}
      {c.hasAccess ? (
        <motion.div {...seg} layout="position" className={c.stepper ? "max-md:hidden" : undefined}>
          <Toggle size="lg" iconOnly pressed={c.access} onPressedChange={c.setAccess} aria-label="Accessible seating only" title="Accessible seating only"><Wheelchair weight="bold" aria-hidden /></Toggle>
        </motion.div>
      ) : null}

      <Sep />
      <motion.div {...seg} layout="position" className={`flex items-center gap-3 pl-2 max-md:col-span-full max-md:pl-1.5 ${c.stepper ? "max-md:order-3 max-md:justify-start max-md:gap-2" : "max-md:justify-between"}`}>
        {/* the running total: a hint until the first seat, then the seats and the price, rolling as they change */}
        {picked ? (
          <button type="button" aria-expanded={open} aria-controls="dock-seats" aria-label={`${picked} ${groups.some((g) => g.ga) ? (picked === 1 ? "ticket" : "tickets") : picked === 1 ? "seat" : "seats"}, ${open ? "hide" : "show"} your seats`} onClick={() => setOpen((v) => !v)}
            className={`group flex h-12 items-center gap-2.5 rounded-full md:h-11 bg-[color-mix(in_oklab,var(--h-foreground)_9%,transparent)] p-1.5 text-left shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--h-foreground)_12%,transparent)] outline-none transition-[background-color,transform] duration-150 hover:bg-[color-mix(in_oklab,var(--h-foreground)_16%,transparent)] focus-visible:ring-2 focus-visible:ring-h-focus active:scale-[0.97] ${c.stepper ? "" : "max-md:flex-1"}`}>
            {/* one line: a badge in the picked-seat colour, the running price, then the chevron — three parts on the same 6px inset */}
            <motion.span key={picked} initial={still ? false : { scale: 0.82 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 520, damping: 20 }} className="grid h-9 place-items-center rounded-full bg-[var(--t,var(--green))] md:h-8 shrink-0 whitespace-nowrap px-3 text-[13px] font-semibold leading-none text-white tabular-nums">
              {picked} {groups.some((g) => g.ga) ? (picked === 1 ? "ticket" : "tickets") : picked === 1 ? "seat" : "seats"}
            </motion.span>
            <span className="flex items-baseline gap-1.5 pr-1 tabular-nums" title={c.n > 1 ? `${c.n} games` : undefined} aria-live="polite">
              <Money value={total} className="text-[17px] font-semibold leading-none tracking-[-0.02em] tabular-nums" />
              {c.n > 1 ? <span className="text-sm font-medium leading-none opacity-70">{c.n} games</span> : null}
            </span>
            {/* the chevron sits in its own round chip and nudges upward twice when the first seat lands, to say there is a list behind it */}
            <motion.span
              key={picked === 1 ? "first" : "more"}
              animate={still || open || picked !== 1 ? { y: 0 } : { y: [0, -4, 0, -4, 0] }}
              transition={{ duration: 0.9, delay: 0.5, ease: "easeInOut" }}
              className="grid size-9 shrink-0 place-items-center rounded-full md:size-8 bg-h-default text-h-default-foreground transition-[transform,background-color] group-hover:scale-105 group-hover:bg-h-default-hover"
            >
              <CaretUp weight="bold" className={`size-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
            </motion.span>
          </button>
        ) : (
          <span className="grid h-12 min-w-[7rem] content-center md:h-11 gap-0.5 leading-none">
            <span className="text-sm font-semibold">Pick your seats</span>
            <span className="text-sm opacity-70">Tap a section, then a seat</span>
          </span>
        )}
        <motion.span animate={still || !picked ? { scale: 1 } : { scale: [1, 1.07, 1] }} transition={{ duration: 0.32, ease: [0.2, 0, 0, 1] }} key={picked ? "on" : "off"} className={c.stepper ? "max-md:flex-1" : undefined}>
          <PayCtaButton label={c.payLabel} pending={c.payPending} size="lg" className={c.stepper ? "max-md:w-full" : undefined} disabled={!picked} onClick={c.onPay} />
        </motion.span>
      </motion.div>
    </motion.div>
    </motion.div>
  );
}

/* a phone-width screen (below md): the dock, the games sheet and the zoom chrome take their phone shapes */
function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const read = () => setNarrow(mq.matches);
    read();
    mq.addEventListener("change", read);
    return () => mq.removeEventListener("change", read);
  }, []);
  return narrow;
}

/* a screen wide enough for the listings to sit beside the map instead of over it */
function useWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const read = () => setWide(mq.matches);
    read();
    mq.addEventListener("change", read);
    return () => mq.removeEventListener("change", read);
  }, []);
  return wide;
}

/* the seat page speaks in the team's colour, not the brand green: every accent token the library parts read (toggles, sliders, switches, badges, focus) is derived again
   here from --t, because the root derives them once from the green (DESIGN-SYSTEM.md, Storefront pages and team colour) */
const TEAM_ACCENT = {
  "--green": "var(--t)", "--on-green": "var(--on-t, #fff)",
  "--h-accent": "var(--t)", "--h-accent-foreground": "var(--on-t, #fff)",
  "--h-accent-hover": "color-mix(in oklab, var(--t) 88%, white 12%)",
  "--h-accent-soft": "color-mix(in oklab, var(--t) 14%, transparent)", "--h-accent-soft-hover": "color-mix(in oklab, var(--t) 20%, transparent)",
  "--h-accent-soft-foreground": "color-mix(in oklab, var(--t-ui, var(--t)) 72%, var(--h-foreground) 28%)",
  "--h-accent-selected": "color-mix(in oklab, var(--t) 24%, transparent)", "--h-accent-selected-hover": "color-mix(in oklab, var(--t) 30%, transparent)",
  /* the library's one green is also its "success" (Badge's accent is an alias of it), so the deal badges ("Lowest price") take the team colour here too */
  "--h-success": "var(--t)", "--h-success-foreground": "var(--on-t, #fff)",
  "--h-success-soft": "color-mix(in oklab, var(--t) 14%, transparent)", "--h-success-soft-foreground": "color-mix(in oklab, var(--t-ui, var(--t)) 72%, var(--h-foreground) 28%)",
} as React.CSSProperties;

/* a section's name from the map data (also for sections with nothing on sale, which no listing names) */
const mapSectionName = (sid: string) => { const sec = useSeatmapStore.getState().data?.sections?.[sid] as { sectionName?: string; sectionNumber?: string } | undefined; return sec?.sectionName ?? sec?.sectionNumber ?? null; };

/* the seat page was opened before in this page load (module state: a reload or a new tab starts over) */
let visited = false;
/* the ticket count was asked already in this page load */
let askedQty = false;

/* a short tap of haptics where the device has it (Android; iOS Safari ignores it) */
const buzz = (ms = 8) => { try { navigator.vibrate?.(ms); } catch {} };

/* the site's own light/dark choice, exactly as the page's styles read it: light only when data-nt="light" is set (the visitor picked it), dark otherwise. It does not
   fall back to the device's setting: this page's styles never do, so a light device with no choice made got a light map on a dark page. The map and the orb are told. */
function useSiteDark() {
  /* null until the page has read it: the map player's address carries the theme, and loading it as dark first (the server's guess) flashed a dark map in a light page */
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    const read = () => setDark(document.documentElement.dataset.nt !== "light");
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-nt"] });
    return () => mo.disconnect();
  }, []);
  return { dark: dark ?? true, known: dark !== null };
}

/** the first seat screen of a page load is the page itself, not something opened from it */
let sceneOpenedOnce = false;

/** Inventory refresh: `working` / orbits particle swarm (md). Map shows caption; side panel is orb only. */
function InventoryReloadLoader({
  caption = false,
  label = "Reloading inventory",
}: {
  caption?: boolean;
  label?: string;
}) {
  return (
    <Loader
      size="md"
      state="working"
      label={label}
      caption={caption}
      className={
        caption
          ? "font-semibold tracking-[-0.01em] text-h-foreground [&>span:last-child]:text-h-foreground"
          : undefined
      }
    />
  );
}

function SidePanelBusyLoader({ inventory, reloadKey }: { inventory: boolean; reloadKey: number }) {
  return inventory ? (
    <InventoryReloadLoader key={`panel-inv-${reloadKey}`} />
  ) : (
    <InventoryReloadLoader key="panel-listings" label="Loading listings" />
  );
}

export default function SeasonScene({ team, games, n, phase, levels, maxSeats, origin, venueName, venueArt, venueSlug, onBack, onPay, payLabel = "Continue", payPending = false, mapSlot, findSeats, onParty, onRange, eventMode, startParty, playerVenue, playerApi, onPlayerFailed, ticketScheduled, ticketScheduledAt, ticketSoldOut, refreshInventory, eventRecord }: {
  /** the WebGL map player as the map, with the same listings as the SVG map (see PlayerSeatmap.tsx); the venue folder to show, or "default" */
  playerVenue?: string; /** no venue folder: the API's own map for the player to draw (see PlayerSeatmap) */ playerApi?: { map: unknown; art: string }; onPlayerFailed?: () => void;
  team: Team; games: Game[]; n: number; phase: "idle" | "loading" | "ready" | "error"; levels: { price: number; seats: number }[];
  maxSeats: number; origin: { x: number; y: number }; venueName: string; venueArt?: string;
  /** the venue's folder of section photos (the view from each section); without it a listing shows its section on a plain tile */
  venueSlug?: string; onBack: () => void; onPay: () => void;
  /** Footer and dock CTA copy (live event checkout uses "Checkout"). */
  payLabel?: string;
  /** Spinner on the footer/dock CTA while place-cart / checkout warm-up runs. */
  payPending?: boolean;
  /** a different map to show in the frame (the WebGL player); it owns its own loading, and writes the picked seats into the seat store */
  mapSlot?: React.ReactNode;
  /** finds seats on that map for "Find the best"; the default reads the old map's tables */
  findSeats?: (party: number, range: PriceRange) => boolean;
  /** tells the host the party size as it changes (the WebGL map dims sections that cannot seat the group) */
  onParty?: (party: number) => void;
  /** tells the host the chosen price band (dollars), or null for all prices */
  onRange?: (range: PriceRange) => void;
  /** the single-event page: the header names the game, the seats are priced "a seat", and the games button opens the game's details instead of a season's list */
  eventMode?: { /** a season package on the event page's scene: the same dock and ticket count, but seats are priced "a game" times the games it covers */ season?: boolean; partnerLine?: string; title: string; backLabel: string; detailsTitle: string; detailsText: string; details: React.ReactNode };
  /** the party size the buyer already chose on the page before the map */
  startParty?: number;
  /** inventory or event record: tickets are not on sale yet */
  ticketScheduled?: boolean;
  ticketScheduledAt?: string;
  ticketSoldOut?: boolean;
  refreshInventory?: (filters: TicketingFilters) => Promise<void>;
  eventRecord?: Record<string, unknown> | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlListing = useMemo(
    () => listingFiltersFromSearch(searchParams),
    [searchParams],
  );
  /** Listing URL / offer chips: read once from the address bar so router.replace does not retrigger fetches. */
  const listingBoot = useRef({
    offerIds: parseTicketingSearchParams(searchParams).offerIds,
    accessCodeTokens: parseTicketingSearchParams(searchParams).accessCodeTokens,
    sort: listingFiltersFromSearch(searchParams).sort,
    preserveUrl: hasListingQueryFilters(searchParams),
    offersApplied: false,
  });
  const [accessCodeRevision, setAccessCodeRevision] = useState(0);
  const noteAccessCodesChanged = () => setAccessCodeRevision((n) => n + 1);
  const lastInventoryFetchKey = useRef<string | null>(null);
  const still = useReducedMotion() ?? false;
  const [party, setPartyRaw] = useState(() => {
    if (urlListing.quantity > 0) return urlListing.quantity;
    if (startParty != null) return startParty;
    return eventMode ? Math.min(2, Math.max(1, maxSeats)) : 1;
  });
  /* until the first-ticket-count dialog is answered, listing inventory stays at quantity 0 so party options do not flip when the API refetch arrives */
  const [qtyChosen, setQtyChosen] = useState(() => !eventMode || urlListing.quantity > 0);
  /* "Any" number of tickets: every row with open seats is a listing, and the buyer picks as many of its seats as they like, together or apart */
  const [anyQty, setAnyQtyRaw] = useState(false);
  useEffect(() => { onParty?.(party); }, [party, onParty]);
  const prices = levels.map((l) => l.price);
  const min = prices.length ? Math.floor(Math.min(...prices)) : 0;
  const max = prices.length ? Math.ceil(Math.max(...prices)) : 0;
  const [span, setSpan] = useState<[number, number] | null>(null);
  const [kinds, setKinds] = useState<SeatKind[]>([]);
  /* the wheelchair button is a shortcut for the accessible kind */
  const [access, setAccess] = useState(() => urlListing.accessible);
  const [sort, setSortRaw] = useState<ListingSort>(() =>
    listingSortFromTicketingUrl(urlListing.sort) as ListingSort,
  );
  const kindsKey = kinds.join("|");
  /* two separate filters: the kind of seat (standard, resale, named offers) and wheelchair spaces */
  /* a code that opened more seats bumps this, so everything read from the seat tables (the filter's dependents: listings, counts, the map) is read again */
  const [offerTick, setOfferTick] = useState(0);
  /* the offer picked in the row over the map (null: all of them) */
  /* the ticket types picked in the offer row (several at once; none is all of them) */
  const [offerSel, setOfferSel] = useState<string[]>([]);
  const [offersBootstrapped, setOffersBootstrapped] = useState(false);
  const pendingQtyPrompt = useRef(false);
  const pendingOpenQtyPrompt = useRef(false);
  const inventoryFetchGen = useRef(0);
  const [frozenQtyOptions, setFrozenQtyOptions] = useState<{ n: number; from: number | null; count: number; block?: string | null }[] | null>(null);
  const urlAccessTokens = useMemo(() => parseTicketingSearchParams(searchParams).accessCodeTokens, [searchParams]);
  const [urlUnlockPending, setUrlUnlockPending] = useState(() => urlAccessTokens.length > 0);
  const urlUnlockStarted = useRef(false);
  const lastUrlOfferIdsKey = useRef("");
  const pickOffersSilentRef = useRef<(names: string[]) => void>(() => {});
  const listingUrlReplaceBurst = useRef(false);
  /* the code prompt (OfferStubs.tsx): opened from its chip, or by tapping a seat that needs a code */
  const [askCode, setAskCode] = useState<"chip" | "seat" | null>(null);
  const [inventoryReloading, setInventoryReloading] = useState(false);
  const [inventoryReloadKey, setInventoryReloadKey] = useState(0);
  const inventoryReloadEnd = useRef(0);
  const inventoryReloadMin = useRef(0);
  const inventoryReloadUserPulse = useRef(false);
  const inventoryReloadFromOfferChip = useRef(false);
  const inventoryReloadFromUnlock = useRef(false);
  const mapAvailabilitySeeded = useRef(false);
  const mapPaintedRef = useRef(false);
  const offerSelKey = (names: string[]) => names.join("\0");
  const pulseInventoryReload = () => {
    if (!mapPaintedRef.current) return;
    inventoryReloadMin.current = Date.now() + 320;
    flushSync(() => {
      setInventoryReloadKey((k) => k + 1);
      setInventoryReloading(true);
    });
  };
  const finishInventoryReload = () => {
    const wait = Math.max(0, inventoryReloadMin.current - Date.now());
    window.clearTimeout(inventoryReloadEnd.current);
    inventoryReloadEnd.current = window.setTimeout(() => setInventoryReloading(false), wait + 140);
  };
  const dismissInventoryReload = () => {
    inventoryReloadUserPulse.current = false;
    inventoryReloadFromOfferChip.current = false;
    window.clearTimeout(inventoryReloadEnd.current);
    setInventoryReloading(false);
  };
  const completeInventoryReload = () => {
    inventoryReloadUserPulse.current = false;
    inventoryReloadFromOfferChip.current = false;
    window.clearTimeout(inventoryReloadEnd.current);
    setInventoryReloading(false);
  };
  const dismissSeatUnlockTip = useRef<(() => void) | null>(null);
  const applyUnlockWithReload = (openedNames: string[]) => {
    if (!openedNames.length) return;
    const offers = mergeOfferSelection(offerSel, openedNames);
    if (!offers.length) return;
    inventoryReloadFromUnlock.current = true;
    pulseInventoryReloadFromUser();
    if (inventoryReloadUserPulse.current) inventoryReloadMin.current = Date.now() + 420;
    const nextFilter: SeatFilter = { kinds, accessible: access, offers };
    const run = () => {
      flushSync(() => {
        noteAccessCodesChanged();
        applyOfferOnMap(offers, anyQty ? 1 : party, range, nextFilter);
        setOfferSel(offers);
        setOfferTick((t) => t + 1);
      });
      /* overlay dismiss waits on the availability effect so the map paints under the cover */
    };
    if (inventoryReloadUserPulse.current) {
      requestAnimationFrame(() => { requestAnimationFrame(run); });
    } else {
      run();
      inventoryReloadFromUnlock.current = false;
      finishInventoryReload();
    }
  };
  const [gaChoice, setGaChoice] = useState<string | null>(null); // a standing area (section id) waiting for its ticket type to be chosen
  /* the filter page inside the drawer (a phone): which part it opened at; it closes when the drawer is lowered to rest */
  const [filterPage, setFilterPage] = useState<FilterFocus | null>(null);

  const filter = useMemo<SeatFilter>(() => ({ kinds, accessible: access, offers: offerSel }), [kindsKey, access, offerSel, offerTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const queueQtyPromptOpen = () => { pendingOpenQtyPrompt.current = true; };
  const defaultPartyQuantity = eventMode ? Math.min(2, Math.max(1, maxSeats)) : 1;
  /** One soft nav per React commit; coalesce token + offer updates during unlock only. */
  const replaceListingUrl = useCallback((href: string, offerIdsKey: string) => {
    lastUrlOfferIdsKey.current = offerIdsKey;
    if (listingUrlReplaceBurst.current) return;
    listingUrlReplaceBurst.current = true;
    router.replace(href, { scroll: false });
    queueMicrotask(() => {
      listingUrlReplaceBurst.current = false;
    });
  }, [router]);
  const applyOffersFromUrl = (silent = true) => {
    const names = offerNamesFromSearchParams(searchParams);
    if (!names.length) return;
    pickOffers(names, { silent });
  };
  useEffect(() => {
    hydrateTicketingFromSearch(searchParams);
  }, [searchParams]);
  /* pick URL offer / access-code offer before paint so the list does not flash "all ticket types" then narrow */
  useLayoutEffect(() => {
    if (phase !== "ready" || offersBootstrapped) return;
    hydrateTicketingFromSearch(searchParams);
    listingBoot.current.offersApplied = true;
    applyOffersFromUrl(true);
    setOffersBootstrapped(true);
  }, [phase, offersBootstrapped, searchParams]); // eslint-disable-line react-hooks/exhaustive-deps
  /* inventory can land after the first bootstrap pass — apply ?offers= when the bar changes, not when chips drift ahead of router.replace */
  useEffect(() => {
    if (phase !== "ready" || !useSeatmapStore.getState().data) return;
    const urlOfferIds = parseTicketingSearchParams(searchParams).offerIds;
    if (!urlOfferIds.length) return;
    const idsKey = urlOfferIds.map(String).join(",");
    if (idsKey === lastUrlOfferIdsKey.current) return;
    const names = offerNamesFromSearchParams(searchParams);
    if (!names.length) return;
    lastUrlOfferIdsKey.current = idsKey;
    if (offerSelKey(names) === offerSelKey(offerSel)) return;
    pickOffers(names, { silent: true });
  }, [phase, searchParams, offerTick]); // eslint-disable-line react-hooks/exhaustive-deps
  /* a shared link with ?access_code= opens the offer like typing the code, not the locked empty list */
  useEffect(() => {
    if (phase !== "ready" || !offersBootstrapped || urlUnlockStarted.current) return;
    hydrateTicketingFromSearch(searchParams);
    const tokens = mergeAccessCodeEntries(
      listingBoot.current.accessCodeTokens,
      getAccessCodeTokens(),
    );
    if (!tokens.length) { setUrlUnlockPending(false); return; }
    const codes = [
      ...new Set(
        accessCodesFromTokens(tokens).map((c) => c.trim()).filter(Boolean),
      ),
    ];
    if (!codes.length) { setUrlUnlockPending(false); return; }
    urlUnlockStarted.current = true;
    void unlockAccessCodes(codes).then((names) => {
      if (!names.length) return;
      const fromUrl = offerNamesFromSearchParams(searchParams);
      const merged = fromUrl.length
        ? mergeOfferSelection(fromUrl, names)
        : mergeOfferSelection(offerSel, names);
      if (!merged.length) return;
      flushSync(() => {
        noteAccessCodesChanged();
        pickOffersSilentRef.current(merged);
      });
    }).finally(() => setUrlUnlockPending(false));
  }, [phase, offersBootstrapped]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!eventMode || !refreshInventory || !eventRecord) return;
    if (phase !== "ready" || !useSeatmapStore.getState().data) return;
    if (!offersBootstrapped) return;
    const tokens = listingAccessCodeTokensForUrl(getAccessCodeTokens(), {
      preserveUrl: listingBoot.current.preserveUrl,
      bootTokens: listingBoot.current.accessCodeTokens,
    });
    const pickedOfferIds = offerIdsForNames(offerSel);
    const offerIdsForUrl = listingOfferIdsForUrl(offerSel, pickedOfferIds, {
      preserveUrl: listingBoot.current.preserveUrl,
      bootOfferIds: listingBoot.current.offerIds,
    });
    const filters: TicketingFilters = {
      quantity: anyQty ? 0 : (qtyChosen ? party : 0),
      accessible: access,
      sort: ticketingSortFromListingUi(sort),
      offerIds: offerIdsForUrl,
      accessCodes: [],
      accessCodeTokens: tokens,
      defaultQuantity: defaultPartyQuantity,
    };
    /* offer chips filter on the client (`chooseOffer` / `reinstall`); the API always gets the full catalog for these tokens */
    const fetchKey = ticketingFiltersFetchKey(
      { ...filters, quantity: 0, offerIds: [] },
      tokens,
    );
    if (listingBoot.current.preserveUrl) {
      listingBoot.current.preserveUrl = false;
    } else if (!listingSearchMatchesFilters(filters, tokens, searchParams)) {
      replaceListingUrl(
        ticketingSearchHref(pathname, filters, tokens),
        offerIdsForUrl.map(String).join(","),
      );
    }
    if (lastInventoryFetchKey.current !== fetchKey) {
      lastInventoryFetchKey.current = fetchKey;
      const gen = ++inventoryFetchGen.current;
      if (phase === "ready" && useSeatmapStore.getState().data) pulseInventoryReload();
      void refreshInventory({ ...filters, quantity: 0, offerIds: [] }).then(() => {
        if (gen === inventoryFetchGen.current) queueQtyPromptOpen();
        setOfferTick((t) => t + 1);
      }).finally(() => {
        if (gen === inventoryFetchGen.current) finishInventoryReload();
      });
    }
  }, [
    party,
    access,
    anyQty,
    eventMode,
    refreshInventory,
    eventRecord,
    pathname,
    router,
    phase,
    offersBootstrapped,
    qtyChosen,
    offerSel,
    searchParams,
    accessCodeRevision,
    sort,
    defaultPartyQuantity,
    replaceListingUrl,
  ]);
  useEffect(() => {
    if (hasListingQueryFilters(searchParams)) setQtyChosen(true);
  }, [searchParams]);
  useEffect(() => {
    if (!eventMode || phase !== "ready" || !offersBootstrapped || askedQty) return;
    if (hasListingQueryFilters(searchParams)) { askedQty = true; return; }
    askedQty = true;
    pendingQtyPrompt.current = true;
    if (!refreshInventory || !eventRecord) {
      queueQtyPromptOpen();
      setOfferTick((t) => t + 1);
    }
  }, [eventMode, phase, offersBootstrapped, refreshInventory, eventRecord, searchParams]);
  const [note, setNote] = useState("");
  const [gamesOpen, setGamesOpen] = useState(false);
  /* the single-game page asks how many tickets first, over the map (the way the ticket sites do): each count with the lowest price it can be seated together for */
  /* opened one step after the page mounts: the page makes everything outside it inert as it opens, and a dialog created in that same step would be locked with it */
  const [askQty, setAskQty] = useState(false);
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const [q, setQ] = useState("");
  const back = useRef<HTMLSpanElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const head = useRef<HTMLElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const { dark, known: themeKnown } = useSiteDark();
  /* the team colour is set on the page frame; popovers and dialogs open outside it (at the end of the page), so the seat screen lends it to the whole page while open */
  useEffect(() => {
    const t = team.color; if (!t) return;
    const root = document.documentElement, frame = sceneEl.current ? getComputedStyle(sceneEl.current) : null, on = frame?.getPropertyValue("--on-t").trim() || "#fff";
    const keep = { t: root.style.getPropertyValue("--t"), on: root.style.getPropertyValue("--on-t") };
    root.style.setProperty("--t", t); root.style.setProperty("--on-t", on);
    return () => { for (const [k, v] of [["--t", keep.t], ["--on-t", keep.on]] as const) { if (v) root.style.setProperty(k, v); else root.style.removeProperty(k); } };
  }, [team.color]);
  const narrow = useNarrow();
  const wide = useWide();
  /* the listings (with the filter row over the map) are the seat page's way of choosing; the other map (the WebGL player) keeps its own dock. On a phone the list is a sheet over the
     map, on a wide screen a panel beside it; the map is fitted into the room they leave. */
  const listed = !mapSlot;
  /* a phone: the map is the whole screen under the page header (it never changes size, not even for the 3D view); the header's bottom edge is where the map's own top room starts */
  const headRef = useRef<HTMLDivElement>(null);
  const [headB, setHeadB] = useState(0);
  useEffect(() => {
    const el = headRef.current; if (!el) return;
    const read = () => setHeadB(Math.round(el.getBoundingClientRect().bottom));
    read(); const ro = new ResizeObserver(read); ro.observe(el); window.addEventListener("resize", read);
    return () => { ro.disconnect(); window.removeEventListener("resize", read); };
  }, [listed]);
  const sheet = listed && !wide;
  const [snap, setSnap] = useState<Snap>("peek");
  useEffect(() => { if (!sheet && snap !== "mini") setGaChoice(null); }, [snap]); // eslint-disable-line react-hooks/exhaustive-deps -- the side sheet is back: it holds the choice (a phone has no sheet: the choice stays over the map)
  /* the 3D view from a seat (the player's) needs the room: on a phone the listing sheet drops to its smallest while it is open and comes back as it was */
  const snapBefore = useRef<Snap>("peek");
  /* 2026-11-30 the 3D view from a seat takes the whole screen on a phone: the map card goes fixed, edge to edge, and comes back to its place when the view closes */
  const [viewing, setViewing] = useState(false);
  const [rise, setRise] = useState(0); // counts the times the 3D view has closed: the deck slides back up and the map eases in
  const [seeReady, setSeeReady] = useState(false); // the 3D view has finished its flight in (and has not started the one out)
  useEffect(() => onSeatViewReady(setSeeReady), []);
  const [seeing, setSeeing] = useState(false); // the 3D view is open (any screen size): the ticket-type chips over the map step aside
  const onSeatView = (open: boolean) => { setSeeing(open); if (!sheet) return; setViewing(open); if (!open) { setRise((n) => n + 1); } };
  /* 2026-11-30 map first on a phone: the map is full screen (it pans, zooms and picks seats) and never resizes; the deck over its bottom follows the view (a rail of the places in
     view, the list when opened). A listing page (pageOpen, from the pick's summary) opens over it; tapping a seat or a listing picks it and shows the map, it never opens a page. */
  const [vh, setVh] = useState(() => (typeof window === "undefined" ? 800 : window.innerHeight));
  useEffect(() => { const r = () => setVh(window.innerHeight); window.addEventListener("resize", r); return () => window.removeEventListener("resize", r); }, []);
  const [deck, setDeck] = useState<Deck>("peek");
  const [deckH, setDeckH] = useState<MotionValue<number> | null>(null);
  const [pageOpen, setPageOpen] = useState(false);
  useEffect(() => { if (pageOpen) checkoutStill(); }, [pageOpen]); // a phone: the sharp picture for the checkout is drawn while the pick's page covers the map
  const mapFull = viewing;
  const openSeatMap = () => {
    setPageOpen(false); setDeck("peek");
    window.setTimeout(() => { const g = useSeatmapStore.getState().selectedFromMap.filter((x) => x.GA === false); if (g.length && g[0].sectionId != null) useSeatmapStore.getState().requestFocusSeats(String(g[0].sectionId), g.map((x) => String(x.seatId))); }, 350);
  };
  const safe = useSafeBottom();
  /* the room the floating header, filter row and listings take, so the map is fitted into what is left and nothing touches it (the hint sits under the header on narrow screens) */
  const [inset, setInset] = useState({ top: 84, right: 12, bottom: 96, left: 12 });
  useEffect(() => {
    const f = frame.current, h = head.current;
    if (!f || !h) return;
    const gap = 10;
    const measure = () => {
      const fr = f.getBoundingClientRect(), hr = h.getBoundingClientRect();
      if (listed) {
        /* the map is a card of its own: the header, filters and listings are outside it, so it only keeps a margin and room for its seat key */
        const wide = window.innerWidth >= 1024;
        /* desktop: 8px each side, so the bigger whole-venue view (fit 1 in PlayerSeatmap) still clears the card's edges; and at the top the room of the ticket type chips
           (16px from the card's edge, 32px tall, a 12px gap), so a tall venue that fills the height never runs under them. The bottom keeps the seat key's room. */
        const next = { top: wide ? 60 : 16, right: wide ? 8 : 16, bottom: 64, left: wide ? 8 : 16 };
        setInset((p) => (p.top === next.top && p.bottom === next.bottom && p.right === next.right ? p : next));
        return;
      }
      const d = dock.current;
      if (!d) return;
      const dr = d.firstElementChild?.getBoundingClientRect() ?? d.getBoundingClientRect();
      const phone = window.innerWidth < 768;
      const narrow = window.innerWidth < 1280;
      /* wider screens: equal room top and bottom, so the map's centre is the screen's centre. A phone is too short to give up room twice, so the map takes
         exactly what is free between the header and the dock (the hint is a toast over the map there, not a strip of its own). */
      const room = Math.max(Math.round(hr.bottom - fr.top + gap + (narrow ? 76 : 0)), Math.round(fr.bottom - dr.top + gap));
      const next = phone
        ? { top: Math.round(hr.bottom - fr.top + gap), right: 8, bottom: Math.round(fr.bottom - dr.top + gap), left: 8 }
        : { top: room, right: 12, bottom: room, left: 12 };
      setInset((p) => (Math.abs(p.top - next.top) < 3 && Math.abs(p.bottom - next.bottom) < 3 && p.left === next.left ? p : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(f); ro.observe(h);
    if (rail.current) ro.observe(rail.current);
    if (dock.current) ro.observe(dock.current);
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [listed, sheet, snap, safe]);

  const seats = useSeatmapStore((s) => s.selectedFromMap);
  const unselectSeat = useSeatmapStore((s) => s.unselectSeat);
  const tap = useSeatmapStore((s) => s.sectionTap);
  const ready = phase === "ready";
  const mapDataReady = useSeatmapStore((s) => s.data != null);
  /* the venue picture behind the sections is its own download: the loading orb stays until it is decoded too, so the map and its background fade in together in one go */
  const bgUrl = useSeatmapStore((s) => s.background?.url);
  const bgDecoded = useImageReady(bgUrl);
  const [playerFrameReady, setPlayerFrameReady] = useState(false);
  useEffect(() => {
    setPlayerFrameReady(false);
  }, [playerVenue, playerApi]);
  /* 2026-12-02 the WebGL player needs nothing from the page to draw the venue: it starts with the scene and takes what is for sale when that arrives; the solving orb stays on top until the frame is painted */
  const mapEarly = playerVenue !== undefined || (ready && (!bgUrl || bgDecoded));
  const mapPainted =
    playerVenue !== undefined
      ? playerVenue !== "pending" && themeKnown && playerFrameReady
      : ready && mapDataReady && (!bgUrl || bgDecoded);
  useEffect(() => {
    mapPaintedRef.current = mapPainted;
    if (!mapPainted) dismissInventoryReload();
  }, [mapPainted]);
  useEffect(() => { if (phase !== "ready") mapAvailabilitySeeded.current = false; }, [phase]);
  useEffect(() => () => window.clearTimeout(inventoryReloadEnd.current), []);
  const kindOptions = useMemo(() => (ready ? seatKinds() : []), [ready, offerTick]);
  /* the offers as stubs over the map (OfferStubs.tsx): the one picked is the single offer kind in the filter */
  const offerList = useMemo(() => (ready ? offersOf() : []), [ready, offerTick]);
  const pulseInventoryReloadFromUser = () => {
    if (!ready || !mapPaintedRef.current || !useSeatmapStore.getState().data) return;
    pulseInventoryReload();
    inventoryReloadUserPulse.current = true;
  };
  const applyOfferPick = (names: string[]) => {
    const nextFilter: SeatFilter = { kinds, accessible: access, offers: names };
    applyOfferOnMap(names, anyQty ? 1 : party, range, nextFilter);
    setOfferTick((t) => t + 1);
    setOfferSel(names);
    /* 2026-11-29 a ticket type picked over the map keeps the picked seats only when they are sold as that type (chooseOffer has just put each seat under it where it
       can be); otherwise the pick goes, so the map, the list and the bar never show seats that are not of the type on show */
    if (!names.length) {
      if (inventoryReloadFromOfferChip.current) completeInventoryReload();
      return;
    }
    const st = useSeatmapStore.getState(), picks = st.selectedFromMap;
    const soldAs = (g: (typeof picks)[number]) => g.GA === true
      ? (gaAreaOf(String(g.sectionId))?.tiers.some((t) => names.includes(t.group.offer?.name?.trim() ?? "")) ?? false)
      : names.includes(st.seatLookupTable[String(g.seatId)]?.offer?.name?.trim() ?? "");
    if (picks.length && !picks.every(soldAs)) { st.resetMapSelection(); setDetailKey(null); }
    if (inventoryReloadFromOfferChip.current) completeInventoryReload();
  };
  const pickOffers = (names: string[], opts?: { silent?: boolean }) => {
    const changed = offerSelKey(names) !== offerSelKey(offerSel);
    if (!changed) return;
    const showReload = !opts?.silent && ready && mapPaintedRef.current;
    if (showReload) {
      pulseInventoryReloadFromUser();
      inventoryReloadFromOfferChip.current = inventoryReloadUserPulse.current;
    }
    if (showReload && inventoryReloadFromOfferChip.current) {
      /* paint the overlay before `reinstall`; keep offer state and the map in sync inside `applyOfferPick` */
      requestAnimationFrame(() => {
        requestAnimationFrame(() => applyOfferPick(names));
      });
      return;
    }
    applyOfferPick(names);
  };
  pickOffersSilentRef.current = (names) => pickOffers(names, { silent: true });
  const seatCount = useRef(0);
  useEffect(() => { if (seats.length !== seatCount.current) { if (seats.length > seatCount.current) buzz(12); seatCount.current = seats.length; } }, [seats.length]);
  const value: [number, number] = span ?? [min, max];
  /* the whole range is no filter at all, so the map is left as the API draws it */
  const range: PriceRange = span && !(span[0] <= min && span[1] >= max) ? { lo: span[0], hi: span[1] } : null;
  const rangeLo = range?.lo ?? null, rangeHi = range?.hi ?? null;
  useEffect(() => { onRange?.(rangeLo == null || rangeHi == null ? null : { lo: rangeLo, hi: rangeHi }); }, [rangeLo, rangeHi, onRange]);
  const groups = groupSeats(seats);
  /* on the single-event page the count is never below the seats already on the map (tapping an extra seat raises it) */
  /* seats added one by one on the map (free picking) do not change the ticket count the list is for; seats added inside a listing do */
  const freePick = useRef(false);
  useEffect(() => { if (!seats.length) freePick.current = false; }, [seats.length]);
  const total = groups.reduce((a, g) => a + g.price * g.count * n, 0);
  const pickedCount = groups.reduce((a, g) => a + g.count, 0);
  const setSeatedError = useSeatmapStore((s) => s.setSeatedError);
  const tryPay = useCallback(() => {
    if (pickedCount <= 0) return;
    const offerRestriction = seatedPerOfferCheckoutRestriction(seats, maxSeats);
    if (offerRestriction) {
      setSeatedError(
        invalidOfferQuantityError(
          offerRestriction.restrictionLabel,
          offerRestriction.offerName,
        ),
      );
      return;
    }
    setSeatedError(null);
    onPay();
  }, [pickedCount, seats, maxSeats, onPay, setSeatedError]);

  /* the listings: every place to sit that fits the filters, for the party, in the order chosen; the one holding the seats you picked is marked */
  const setSort = (next: ListingSort) => {
    if (next !== sort) dismissInventoryReload();
    setSortRaw(next);
  };
  const together = useMemo(() => (ready && listed ? (anyQty ? rowListingsFor(range, sort, filter) : listingsFor(party, range, sort, filter)) : []), [ready, listed, anyQty, party, rangeLo, rangeHi, sort, filter, offerTick]); // eslint-disable-line react-hooks/exhaustive-deps
  /* "All tickets" counts every place for this many, whatever offer is picked */
  const allCount = useMemo(() => (ready && listed && offerList.length > 1 ? (anyQty ? rowListingsFor(range, "low", { kinds: [], accessible: access }) : listingsFor(party, range, "low", { kinds: [], accessible: access })).length : 0), [ready, listed, offerList, anyQty, party, rangeLo, rangeHi, access]); // eslint-disable-line react-hooks/exhaustive-deps
  /* a group no single row can hold: instead of an empty list, how long the longest row is and places in two or three rows of one section */
  const [splitMode, setSplitMode] = useState(false);
  useEffect(() => setSplitMode(false), [party, rangeLo, rangeHi, filter]); // eslint-disable-line react-hooks/exhaustive-deps
  /* only ticket types behind a code are picked: nothing can be bought until the code is in, so the list asks for it instead of saying no seats are together */
  const accessTokens = getAccessCodeTokens();
  const offerLocked = (name: string) => {
    const o = offerList.find((x) => x.name === name);
    if (!o?.locked) return false;
    if (accessTokens.some((t) => offerNamesForIds([offerIdFromAccessToken(t)]).includes(name))) return false;
    return true;
  };
  const lockedOnly = !urlUnlockPending && offerSel.length > 0 && offerSel.every((nm) => offerLocked(nm));
  const stuck = ready && listed && !anyQty && party > 1 && together.length === 0 && !lockedOnly;
  const longest = useMemo(() => (stuck ? longestRun(range, filter) : 0), [stuck, rangeLo, rangeHi, filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const partySizeBlock = useMemo(() => (stuck ? seatedPartySizeBlockReason(party, range, filter, maxSeats) : null), [stuck, party, rangeLo, rangeHi, filter, maxSeats]); // eslint-disable-line react-hooks/exhaustive-deps
  /* seats in two or three rows are offered only to a group bigger than the venue's biggest row (no row could ever seat it); any smaller group stays in one row, and
     when no row has that many open the list says so and offers the most that sit together */
  const splits = useMemo(() => (stuck && party >= 3 && party > maxRowCapacity() ? splitListingsFor(party, range, filter) : []), [stuck, party, rangeLo, rangeHi, filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const listings = splitMode ? splits : together;
  const pickedId = seats[0]?.seatId != null ? String(seats[0].seatId) : null;
  const selectedKey = seats[0]?.GA === true && seats[0]?.sectionId != null ? `ga-${seats[0].sectionId}` : pickedId ? (listings.find((l) => l.ids.includes(pickedId))?.key ?? null) : null;
  const filtered = range != null || kinds.length > 0 || access || offerSel.length > 0;
  /* filters narrow where you sit (count, price, seller, wheelchair); the ticket type is chosen in the row over the map. "Clear" in the filters clears the filters only;
     the empty list's own button clears both, since it is the one place both can be the reason nothing shows */
  const clearFilters = () => {
    dismissInventoryReload();
    setSpan(null);
    setKinds([]);
    setAccess(false);
    setNote("");
  };
  const clearEverything = () => { clearFilters(); if (offerSel.length) pickOffers([]); };
  /* a section tapped on the map narrows the list to it; the chip over the list takes it off */
  const [secFilter, setSecFilter] = useState<string | null>(null);
  const narrowToSection = (sid: string) => {
    dismissInventoryReload();
    setSecFilter(sid);
  };
  useEffect(() => {
    if (!tap || !ready || !listed) return;
    const sid = String(tap.sectionId);
    narrowToSection(sid);
    /* a general-admission area tapped on the map: its listing opens (how many, the price), or the code prompt when it is behind a code; a sold-out one only narrows the
       list, which then says it is sold out */
    const area = gaAreaOf(sid);
    if (area?.locked) { setAskCode("seat"); return; }
    const gl = area ? gaListingOf(sid) : null;
    /* with the listings folded away (wide screen) there is no sheet to choose in: an area with several open ticket types asks over the map before anything is picked. A phone has the deck and its listing page for the ticket type and the quantity, so no card over the map. */
    const held = useSeatmapStore.getState().selectedFromMap.some((g) => g.GA === true && String(g.sectionId) === sid);
    if (gl && area && !sheet && snap === "mini" && !held && area.tiers.filter((t) => !t.locked && t.available > 0).length > 1) { setGaChoice(sid); return; }
    setGaChoice(null);
    if (gl) openDetail(gl, 0, Math.min(party, gl.open)); // a phone too: the pick shows in the dock, no page opens
  }, [tap?.tick]); // eslint-disable-line react-hooks/exhaustive-deps
  /* a price tag on every section that has a place to sit: the cheapest one there; the section holding the best match carries a green dot. Hovering a tag or a listing points at the other. */
  const [hoverSec, setHoverSec] = useState<string | null>(null);
  const pricePins = useMemo(() => {
    const low = new Map<string, number>();
    let best: Listing | null = null;
    for (const l of listings) {
      if (l.sectionId == null) continue;
      const k = String(l.sectionId);
      low.set(k, Math.min(low.get(k) ?? Infinity, l.price));
      if (!best || l.score < best.score) best = l;
    }
    const bestSid = best?.sectionId != null ? String(best.sectionId) : null;
    return [...low].map(([sid, price]) => ({ sid, label: listingPrice(price), best: sid === bestSid }));
  }, [listings]);
  const offerPartySizes = useMemo(
    () => (ready && listed ? allowedPartySizes(filter, maxSeats) : null),
    [ready, listed, maxSeats, filter, offerTick], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const partyOptions = useMemo(() => {
    if (!ready || !listed) return [];
    const quantities = offerPartySizes?.length
      ? offerPartySizes
      : Array.from({ length: maxSeats }, (_, i) => i + 1);
    return quantities.map((q) => {
      const ls = listingsFor(q, range, "low", filter);
      return {
        n: q,
        from: ls.length ? ls[0].price : null,
        count: ls.length,
        block: ls.length > 0 ? null : seatedPartySizeBlockReason(q, range, filter, maxSeats),
      };
    });
  }, [ready, listed, maxSeats, rangeLo, rangeHi, filter, offerTick, offerPartySizes]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!offerPartySizes?.length || offerPartySizes.includes(party)) return;
    const next = offerPartySizes.reduce(
      (best, n) => (Math.abs(n - party) < Math.abs(best - party) ? n : best),
      offerPartySizes[0],
    );
    setPartyRaw(next);
  }, [offerPartySizes, party]);
  useEffect(() => {
    if (!pendingOpenQtyPrompt.current || !pendingQtyPrompt.current || !partyOptions.length) return;
    pendingOpenQtyPrompt.current = false;
    pendingQtyPrompt.current = false;
    setFrozenQtyOptions([...partyOptions]);
    setAskQty(true);
  }, [offerTick, partyOptions]);
  useEffect(() => {
    if (party > maxSeats) setPartyRaw(maxSeats);
  }, [party, maxSeats]);
  const anyFrom = useMemo(() => (ready && listed ? (rowListingsFor(range, "low", filter)[0]?.price ?? null) : null), [ready, listed, rangeLo, rangeHi, filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const setAnyQty = (v: boolean) => { if (v === anyQty) return; setDetailKey(null); setSecFilter(null); useSeatmapStore.getState().resetMapSelection(); setAnyQtyRaw(v); };
  /* the list follows the map: zoomed or moved off the whole venue, it shows the sections in view (a tapped section still wins) */
  const [viewSecs, setViewSecs] = useState<string[] | null>(null);
  const viewKey = viewSecs ? `in:${viewSecs.join("|")}` : "whole"; // "nothing in view" and "the whole venue" must differ
  /* 2026-11-30 price pins on the phone map: the cheapest price of every section that has a listing, as the section's badge (a section with none keeps its name, greyed by the map) */
  const pins = useMemo(() => { const low = new Map<string, number>(); for (const l of listings) { if (l.sectionId == null) continue; const k = String(l.sectionId); low.set(k, Math.min(low.get(k) ?? Infinity, l.price)); } return Object.fromEntries([...low].map(([k, v]) => [k, `$${Math.round(v)}`])); }, [listings]);
  const shownListings = useMemo(() => (secFilter ? listings.filter((l) => l.sectionId != null && String(l.sectionId) === secFilter) : viewSecs ? listings.filter((l) => l.sectionId != null && viewSecs.includes(String(l.sectionId))) : listings), [listings, secFilter, viewKey]); // eslint-disable-line react-hooks/exhaustive-deps
  /* a section picked on the map that has nothing for this many tickets: the name of the section, the biggest group it can seat together, and what the other sections have */
  const sectionEmpty = useMemo(() => {
    if (!secFilter || shownListings.length > 0 || !ready || !listed) return null;
    if (lockedOnly && lockedIn(secFilter, offerSel)) return null; // its seats of the picked type are there, locked: the list asks for the code (codeEmpty), it never says there are none
    const inSec = (l: Listing) => l.sectionId != null && String(l.sectionId) === secFilter;
    let name = "";
    let q: number | null = null, count = 0, from = 0;
    for (let k = Math.max(1, party - 1); k >= 1; k--) {
      const ls = listingsFor(k, range, "low", filter).filter(inSec);
      if (ls.length) { q = k; count = ls.length; from = Math.min(...ls.map((l) => l.price)); name = ls[0].section; break; }
    }
    /* a general-admission area is a section too: it has tiers, not seats, and the listings above leave it out when the picked ticket type is not one of its tiers */
    const area = gaAreaOf(secFilter);
    if (!name) name = listingsFor(1, null, "low", filter).find(inSec)?.section ?? area?.name ?? "";
    /* 2026-11-29 a ticket type is picked and the section sells others: that is the reason, not "sold out" (2026-11-30 the same for a general-admission area) */
    const gaOther = !!area && !area.locked && area.available > 0 && !area.tiers.some((t) => offerSel.includes(t.group.offer?.name?.trim() ?? "") || offerSel.includes(t.name));
    const offer = offerSel.length === 1 && !q && (gaOther || listingsFor(1, null, "low", { ...filter, offers: [] }).some(inSec)) ? offerTitle(offerSel[0]) : null;
    return { name: name || mapSectionName(secFilter) || "this section", q, count, from, elsewhere: listings.length, offer };
  }, [secFilter, shownListings.length, ready, listed, party, rangeLo, rangeHi, filter, listings.length, offerSel]); // eslint-disable-line react-hooks/exhaustive-deps
  /* a tapped section with nothing to show raises the drawer to half, so its "sold out" message is seen (at rest only the filter chips would show) */
  useEffect(() => { if (sheet && secFilter && sectionEmpty && (snap === "peek" || snap === "mini")) setSnap("half"); }, [secFilter, sectionEmpty == null]); // eslint-disable-line react-hooks/exhaustive-deps
  const secLabel = secFilter ? (listings.find((l) => l.sectionId != null && String(l.sectionId) === secFilter)?.section ?? (sectionEmpty?.name !== "this section" ? sectionEmpty?.name : null) ?? mapSectionName(secFilter) ?? "this section") : null;

  /* a listing opened: the sheet slides up to show it, the map flies to its seats; the seats slide along the row; previous and next move through the list */
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const [detailStart, setDetailStart] = useState(0);
  /** seats to pick while a listing is open; not the global filter count until the buyer leaves detail */
  const [detailQty, setDetailQty] = useState(1);
  /* a seat tapped on the map whose row could not seat the whole group: the group size it came down from, said in the listing until the count is changed */
  const [reducedFrom, setReducedFrom] = useState<number | null>(null);
  useEffect(() => { if (!detailKey) setReducedFrom(null); }, [detailKey]);
  /* the opened listing is the same place even when its key changes (changing how many tickets re-reads the rows): it is found again by its section, row and price, and the page only goes back to the list when that place is really gone */
  const lastDetail = useRef<Listing | null>(null);
  const detail = detailKey ? (shownListings.find((l) => l.key === detailKey) ?? listings.find((l) => l.key === detailKey) ?? (lastDetail.current?.key === detailKey ? lastDetail.current : null)) : null; // 2026-11-29 also a listing outside the map's view (the pick summary opens it again from anywhere)
  useEffect(() => { if (detail) lastDetail.current = detail; }, [detail]);
  useEffect(() => {
    if (!detailKey || detail) return;
    const d = lastDetail.current;
    const alt = d ? (shownListings.find((l) => l.sectionId === d.sectionId && l.section === d.section && l.row === d.row && l.price === d.price) ?? listings.find((l) => l.sectionId === d.sectionId && l.section === d.section && l.row === d.row && l.price === d.price)) : null;
    if (alt) { setDetailKey(alt.key); return; }
    if (d?.key === detailKey) return; /* same row, detail stepper: global list may not show this party size */
    setDetailKey(null);
  }, [detailKey, detail, shownListings, listings]);
  /* on the single-event page the count follows free map picks, not the detail stepper (detailQty) */
  useEffect(() => {
    if (!eventMode || freePick.current || detailKey) return;
    if (seats.length > party) setPartyRaw(Math.min(seats.length, maxSeats));
  }, [eventMode, seats.length, party, maxSeats, detailKey]);
  /* listings already opened are marked "Viewed"; the opened one is in the address (#listing=...) so the link brings you back to it */
  const [viewed, setViewed] = useState<Set<string>>(() => new Set());
  /* opening a listing adds a history entry, so the browser's Back button returns to the list (and not off the page); changing the same listing's seats or count only rewrites the address */
  const pushed = useRef(false);
  const pageKey = sheet && !pageOpen ? null : detailKey; // a phone: the address follows the listing page only, a pick on the map is not a page
  useEffect(() => {
    if (typeof window === "undefined") return;
    const base = window.location.pathname + window.location.search;
    if (pageKey) {
      const h = `#listing=${encodeURIComponent(pageKey)}`;
      if (pushed.current) window.history.replaceState(window.history.state, "", base + h);
      else { window.history.pushState({ btDetail: 1 }, "", base + h); pushed.current = true; }
    } else if (pushed.current) {
      pushed.current = false;
      window.history.back();
    } else if (window.location.hash.startsWith("#listing=")) window.history.replaceState(null, "", base);
  }, [pageKey]);
  useEffect(() => {
    const pop = () => { if (pushed.current) { pushed.current = false; setPageOpen(false); if (!sheet) setDetailKey(null); } };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  /* a new visit starts clean: no listing opened from an old link, no section, nothing picked. Seats picked earlier in this same visit (back to the game page and in again) are kept. */
  const wanted = useRef<string | null>(null);
  useEffect(() => {
    if (window.location.hash.startsWith("#listing=")) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    if (!visited) { visited = true; useSeatmapStore.getState().resetMapSelection(); }
  }, []);
  /* the summary in the bottom bar was tapped: the listing of the pick opens again (with the same seats), else the map just brings the seats back into view */
  const showPick = () => {
    const st = useSeatmapStore.getState(), picks = st.selectedFromMap;
    if (!picks.length) return;
    if (!sheet && snap === "mini") setSnap("peek"); // the pill with the listings folded away: its summary brings the side sheet back
    const ga = picks.find((g) => g.GA === true);
    if (ga) { const l = gaListingOf(String(ga.sectionId)); if (l) { openDetail(l, 0, Number(ga.quantity) || 1); if (sheet) setPageOpen(true); } return; }
    const ids = picks.map((g) => String(g.seatId));
    const l = [...shownListings, ...listings].find((x) => !x.any && !x.parts && ids.every((id) => x.ids.includes(id)));
    if (l) { openDetail(l, Math.min(...ids.map((id) => l.ids.indexOf(id))), ids.length); if (sheet) setPageOpen(true); return; }
    if (picks[0].sectionId != null) st.requestFocusSeats(String(picks[0].sectionId), ids);
  };
  const openDetail = (l: Listing, start?: number, qty?: number) => {
    const raw = qty ?? party;
    setViewed((v) => (v.has(l.key) ? v : new Set(v).add(l.key)));
    buzz(); setNote(""); setStage(2);
    const at = l.exact ? 0 : start ?? bestStart(l.ids, raw);
    const q = clampListingDetailQty(
      l,
      at,
      raw,
      l.ga
        ? useFiltersStore.getState().eventTicketLimit
        : useFiltersStore.getState().eventTicketLimit ?? maxSeats,
    );
    setDetailQty(q);
    setDetailKey(l.key); setDetailStart(at);
    requestAnimationFrame(() => {
      if (l.ga) { pickGa(l, q); return; }
      if (!l.any) { pickListing(l, q, at); return; }
      /* any number: nothing is picked for the buyer; seats of another row are dropped, the rest stays, and the map goes to the row's section */
      const st = useSeatmapStore.getState();
      if (st.selectedFromMap.some((g) => !l.ids.includes(String(g.seatId)))) st.resetMapSelection();
      if (l.sectionId != null) st.requestFocusSection(String(l.sectionId));
    });
  };
  useEffect(() => {
    if (!wanted.current || !ready || !listed) return;
    const l = listings.find((x) => x.key === wanted.current);
    wanted.current = null;
    if (l) openDetail(l);
  }, [ready, listed, listings]); // eslint-disable-line react-hooks/exhaustive-deps
  /* a seat tapped on the map goes straight to its listing (the second screen of the sheet), with your seats starting at the one you tapped */
  /* the seats a tap here would pick (the same group pickFromMap opens), so the buyer sees them under the pointer; none when no number is chosen */
  const hoverGroup = (seatId: string) => {
    if (anyQty) return null;
    const l = shownListings.find((x) => x.ids.includes(seatId)) ?? listings.find((x) => x.ids.includes(seatId));
    if (!l) return null;
    const q = Math.min(party, l.ids.length), start = l.exact ? 0 : Math.min(Math.max(0, l.ids.indexOf(seatId)), slideMax(l, q));
    return l.ids.slice(start, start + q);
  };
  const pickFromMap = (seatId: string) => {
    if (anyQty) {
      /* any number: a tap on a seat opens its row if it is not open, and picks the seat or takes it out */
      const row = shownListings.find((x) => x.ids.includes(seatId)) ?? listings.find((x) => x.ids.includes(seatId));
      if (!row) return;
      if (detailKey === row.key) toggleInListing(row, seatId);
      else { openDetail(row); requestAnimationFrame(() => requestAnimationFrame(() => toggleInListing(row, seatId))); }
      return;
    }
    /* the first tap picks a group of the chosen size around the seat. The ticket count is the buyer's choice and taps never grow it (2026-11-29: a pick of 1 kept
       turning into 2, 3, 4 as the buyer tapped around to compare places): a tap on another seat MOVES the pick there, as a group of the same size, in any row.
       Only a pick that is short of the count (a picked seat was tapped off) takes a seat back, and only one right next to it, so the seats stay side by side. A tap on a picked seat lets that one seat go. A pick
       is always one row (2026-11-28 rule). To change how many, the stepper. */
    let picked = useSeatmapStore.getState().selectedFromMap.map((g) => String(g.seatId));
    /* the SVG map selects the tapped seat itself before it calls here (the player does not): take it back out, so this tap is read as a new tap and not as a tap on a picked seat */
    if (picked.includes(seatId) && !seats.some((g) => String(g.seatId) === seatId)) { picked = picked.filter((id) => id !== seatId); reselect(picked); }
    if (picked.includes(seatId)) {
      buzz(); const rest = picked.filter((id) => id !== seatId); reselect(rest);
      if (!rest.length) setDetailKey(null);
      return;
    }
    if (picked.length && picked.length < party && besidePick(picked, seatId)) { // 2026-11-29 only a seat right next to the pick: a seat further along the row moves the pick (below), so a pick never has a gap
      if (picked.length >= maxSeats) return;
      if (!listingsFor(1, range, "low", filter).some((x) => x.ids.includes(seatId))) return;
      /* the seats may no longer sit in one listing (a gap, another price): the drawer goes back to the list, and the pill at the bottom lists the seats picked */
      buzz(); freePick.current = true; setDetailKey(null); reselect([...picked, seatId]);
      return;
    }
    if (picked.length) { freePick.current = false; useSeatmapStore.getState().resetMapSelection(); } // a full pick, or another row: the pick moves, the new one starts below
    const keep = party;
    /* the row has the seats for the group: that listing; if not, the biggest group of that row that fits, down to the one seat you tapped */
    let l = shownListings.find((x) => x.ids.includes(seatId)) ?? listings.find((x) => x.ids.includes(seatId));
    let q = keep;
    for (let k = keep - 1; !l && k >= 1; k--) {
      const alt = listingsFor(k, range, "low", filter).find((x) => x.ids.includes(seatId));
      if (alt) { l = alt; q = k; }
    }
    if (!l) return;
    if (q !== keep) setPartyRaw(q);
    setReducedFrom(q !== keep ? keep : null);
    openDetail(l, l.exact ? 0 : Math.min(Math.max(0, l.ids.indexOf(seatId)), slideMax(l, q)), q);
    /* the tapped seat joined the selection, which would raise the ticket count: the listing re-picks the same number of seats, so the count stays */
    requestAnimationFrame(() => setPartyRaw(q));
  };
  /* A tap on a seat the map shows as not on offer. When the row is open but too short for the party, say so plainly and offer the way out (take what the row holds, or change the count).
     The same for both players: each only reports the tap. */
  const [short, setShort] = useState<{ seatId: string; open: number } | null>(null);
  const blockedTap = (seatId: string) => { if (anyQty || party < 2) return; const open = togetherAt(seatId); if (open > 0 && open < party) { buzz(); setShort({ seatId, open }); } };
  const pickRef = useRef<(id: string) => void>(() => {}); pickRef.current = pickFromMap;
  const takeShort = () => { if (!short) return; const { seatId, open } = short; setShort(null); buzz(); setPartyRaw(open); setNote(""); requestAnimationFrame(() => requestAnimationFrame(() => pickRef.current(seatId))); };
  useEffect(() => { setShort(null); }, [party, anyQty, detailKey]);
  const slideDetail = (start: number) => { if (!detail) return; setDetailStart(start); pickListing(detail, detailQty, start); };
  const stepDetail = (dir: 1 | -1) => { const i = shownListings.findIndex((l) => l.key === detailKey); const next = shownListings[i + dir]; if (next) openDetail(next); };

  /* the help when no row holds the group */
  /* no row holds the group: the library's empty state (its filter version, as in the list), with the two ways out. With the wheelchair filter on and none on sale,
     the list's own message says why instead. */
  const notOnSale = ready && listed && ticketScheduled && offerList.length === 0;
  const soldOutEvent = ready && listed && ticketSoldOut && offerList.length === 0 && !notOnSale;
  const notice = notOnSale ? (
    <Empty size="sm" role="status">
      <EmptyHeader>
        <EmptyMedia><Clock weight="bold" className="size-8" aria-hidden /></EmptyMedia>
        <EmptyTitle>Not on sale yet</EmptyTitle>
        <EmptyDescription>{ticketScheduledAt ? `Tickets go on sale ${ticketScheduledAt}.` : "Tickets are not on sale yet."}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  ) : soldOutEvent ? (
    <Empty size="sm" role="status">
      <EmptyHeader>
        <EmptyMedia><Ticket weight="bold" className="size-8" aria-hidden /></EmptyMedia>
        <EmptyTitle>Sold out</EmptyTitle>
        <EmptyDescription>No tickets are available for this event.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  ) : stuck && !splitMode && !(access && !hasAccessible()) ? (
    <Empty size="sm" role="status">
      <EmptyHeader>
        <EmptyMedia><Ticket weight="bold" className="size-8" aria-hidden /></EmptyMedia>
        <EmptyTitle>No {party} seats together</EmptyTitle>
        <EmptyDescription>{partySizeBlock ?? (longest >= 2 ? `The longest row has ${longest} open.` : "No two seats are side by side.")}{offerSel.length === 1 && !partySizeBlock ? ` None for ${offerTitle(offerSel[0])} sit side by side at this count.` : ""}{splits.length ? " You can still sit close, in two or three rows of one section." : ""}</EmptyDescription>
      </EmptyHeader>
      {splits.length || longest >= 2 || offerSel.length === 1 ? (
        <EmptyContent>
          {splits.length ? <Button size="md" onClick={() => setSplitMode(true)}>Sit in 2 or 3 rows · {splits.length} {splits.length === 1 ? "place" : "places"}</Button> : null}
          {longest >= 2 ? <Button size="md" variant="outline" onClick={() => cmd.setParty(longest)}>Take {longest} together</Button> : null}
          {offerSel.length === 1 ? <Button size="md" variant="outline" onClick={() => pickOffers([])}>All ticket types</Button> : null}
        </EmptyContent>
      ) : null}
    </Empty>
  ) : splitMode ? (
    <div className="flex items-center justify-between gap-3 rounded-[18px] bg-h-default px-3.5 py-2.5 text-sm" role="status">
      <span className="min-w-0">Seats split across rows, in one section</span>
      <Button variant="ghost" size="sm" className="shrink-0" onClick={() => setSplitMode(false)}>Back</Button>
    </div>
  ) : null;

  /* the price you pick shows on the map (the other sections fade, seats at other prices look taken). The party size applies even when the list is empty, so seats that cannot be bought together do not look open. */
  useEffect(() => {
    if (!ready) return;
    applyAvailability(anyQty ? 1 : party, range, filter);
    if (!mapPainted) return;
    if (!mapAvailabilitySeeded.current) { mapAvailabilitySeeded.current = true; return; }
    /* offer chips finish in `applyOfferPick`; unlock finishes after paint (below); API refetch finishes here or in fetch `finally` */
    if (inventoryReloadFromOfferChip.current) return;
    if (inventoryReloadFromUnlock.current) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          applyAvailability(anyQty ? 1 : party, range, filter);
          inventoryReloadFromUnlock.current = false;
          inventoryReloadUserPulse.current = false;
          finishInventoryReload();
        });
      });
      return;
    }
    if (inventoryReloadUserPulse.current || inventoryReloading) {
      inventoryReloadUserPulse.current = false;
      finishInventoryReload();
    }
  }, [ready, mapPainted, range?.lo, range?.hi, filter, party, anyQty, offerTick]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Escape steps back one level at a time (listing to list, section filter to all sections) and never throws away picked seats: it only leaves the page when nothing is picked */
  const sceneEl = useRef<HTMLElement | null>(null);
  /* the scene's own element, for dialogs that must live inside it (everything outside the scene is made inert while it is open) */
  const [sceneNode, setSceneNode] = useState<HTMLElement | null>(null);
  const escStep = useRef<() => boolean>(() => false);
  escStep.current = () => {
    if (detailKey) { closeDetail(); return true; }
    if (secFilter) { setSecFilter(null); return true; }
    return seats.length > 0;
  };
  useEffect(() => {
    /* the site's own bar is hidden while the seat page is open (see pages-styles), and the page behind does not scroll */
    document.documentElement.dataset.seasonScene = "1";
    /* the site behind the seat page cannot be reached by keyboard or screen reader while it is open: everything outside the scene's own branch is made inert */
    const root = sceneEl.current ?? document.querySelector('[aria-label="Choose your seats"]'); // our own element: on a full page load the server's hidden streamed copy of the page is in the DOM too, and the first match would be that one (the live page would then be made inert)
    const inerted: Element[] = [];
    for (let el: Element | null = root; el && el !== document.body; el = el.parentElement) {
      for (const sib of Array.from(el.parentElement?.children ?? [])) {
        if (sib !== el && !(sib as HTMLElement).inert && !["SCRIPT", "STYLE", "LINK"].includes(sib.tagName)) { (sib as HTMLElement).inert = true; inerted.push(sib); }
      }
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    back.current?.querySelector("button")?.focus({ preventScroll: true });
    /* a seat's card says what its price comes to: a game, times the games a season seat covers */
    useSeatmapStore.getState().setPriceContext(eventMode && !eventMode.season ? "" : "a game", n);
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector('[role="dialog"]') && !escStep.current()) onBack(); };
    document.addEventListener("keydown", esc);
    return () => { inerted.forEach((el) => { (el as HTMLElement).inert = false; }); delete document.documentElement.dataset.seasonScene; document.body.style.overflow = prev; document.removeEventListener("keydown", esc); useSeatmapStore.getState().setPriceContext("", 1); };
  }, [onBack, n]);

  /* the guide moves on at a click or tap (a drag, a scroll or a pinch to zoom is not one): tapping a section zooms in and asks for a seat, the next click ends it */
  useEffect(() => {
    if (stage === 2 || !ready) return;
    let x = 0, y = 0;
    const down = (e: PointerEvent) => { x = e.clientX; y = e.clientY; };
    const up = (e: PointerEvent) => { if (Math.hypot(e.clientX - x, e.clientY - y) < 6) setStage(2); };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("pointerup", up, true); };
  }, [stage, ready]);

  /* tapping a section zooms the map to it (the map does that); the guide then asks for a seat */
  useEffect(() => { if (tap && ready && seats.length === 0) setStage(1); }, [tap?.tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const cmd: Cmd = {
    n, maxSeats, ready, party,     setParty: (v) => {
      const next = Math.min(maxSeats, Math.max(1, v));
      if (next !== party) dismissInventoryReload();
      buzz();
      if (eventMode) setQtyChosen(true);
      setPartyRaw(next);
      setNote("");
    },
    min, max, value, setValue: (v) => {
      const cur = span ?? [min, max];
      if (v[0] !== cur[0] || v[1] !== cur[1]) dismissInventoryReload();
      setSpan(v);
      setNote("");
    },
    access, setAccess: (v) => { if (v !== access) dismissInventoryReload(); setAccess(v); setNote(""); }, hasAccess: ready && (hasAccessible() || mapHasAccessible()), /* whenever the venue has wheelchair spaces; none on sale is said in the list */
    kinds, setKinds: (v) => { if (v.join("|") !== kindsKey) dismissInventoryReload(); setKinds(v); setNote(""); }, kindOptions,
    stepper: !!eventMode, note, find: () => { const ok = findSeats ? findSeats(party, range) : pickTogether(party, range, filter); setNote(ok ? "" : `No ${party === 1 ? "seat" : `${party} seats together`}${range || kinds.length || access ? " with those filters" : ""}.`); }, onPay: tryPay, payLabel, payPending,
  };
  const drop = (g: { section: string; row: string; price: number; ga?: boolean }) => g.ga
    ? useSeatmapStore.setState((st) => ({ selectedFromMap: st.selectedFromMap.filter((x) => !(x.GA === true && String(x.sectionName || x.sectionNumber) === g.section && x.price === g.price)) }))
    : seats.filter((s: TicketGroup) => String(s.sectionName || s.sectionNumber) === g.section && String(s.rowName || s.rowNumber) === g.row && ticketGroupUnitPrice(s) === g.price).forEach((s) => unselectSeat(s.seatId ?? s.id ?? "", s));
  const from = `${origin.x}px ${origin.y}px`;
  const unit = eventMode && !eventMode.season ? "per seat" : "a game";
  /* tapping a listing puts its seats in the selection and the map flies to them; on a phone the sheet drops to rest so the map is what you see */
  /* the room free right now for zooming the map to a section or to seats: on a phone, what the sheet leaves above it in its current state */
  const focusInset = useMemo(() => {
    return inset;
  }, [listed, sheet, snap, safe, inset]);

  /* the number of tickets changed from an opened listing: the seats are picked again in the same row, the slide position kept as near as it can be */
  const changeQty = (q: number) => {
    if (!detail) return;
    const st = Math.min(detailStart, slideMax(detail, q));
    const next = clampListingDetailQty(
      detail,
      st,
      q,
      detail.ga
        ? useFiltersStore.getState().eventTicketLimit
        : useFiltersStore.getState().eventTicketLimit ?? maxSeats,
    );
    setDetailQty(next);
    setDetailStart(st);
    if (detail.ga) { pickGa(detail, next, undefined, false); return; } // a GA area: only how many changes (the tier stays)
    pickListing(detail, next, st, false); // the same row, so the map stays where it is: only the picked seats change
  };
  /** leaving a listing: the filter count catches up to how many seats were picked there */
  const closeDetail = () => {
    const q = detailQty;
    setPageOpen(false);
    if (!sheet) {
      if (q !== party) setPartyRaw(Math.min(maxSeats, Math.max(1, q)));
      setDetailKey(null);
    }
  };

  /* the filters, one set of props for the chip row and for the filter page; on a phone a chip opens the page inside the drawer (raised to half if it is lower) */
  useEffect(() => { if (snap === "mini" || snap === "peek") setFilterPage(null); }, [snap]);
  useEffect(() => { if (deck === "peek") setFilterPage(null); }, [deck]); // a phone: the drawer pulled down leaves the filter page
  const offersInDrawer = false; // a phone has no drawer: the ticket types ride over the map
  const hasLockedOffers = offerList.some((o) => o.locked);
  const submitUnlockCode = async (code: string) => unlockCode(code.trim(), { deferMapApply: true });
  const onUnlockOpened = (names: string[]) => {
    setAskCode(null);
    applyUnlockWithReload(names);
  };
  const onUnlockOfferFromMap = async (_offer: TicketGroup["offer"], code?: string) => {
    if (!code?.trim()) {
      setAskCode("seat");
      return [];
    }
    return unlockCode(code.trim(), { deferMapApply: true });
  };
  const onUnlockOfferAppliedFromSeat = (names: string[]) => {
    if (!names.length) return;
    dismissSeatUnlockTip.current?.();
    applyUnlockWithReload(names);
  };
  const toggleOfferChip = (name: string) => {
    const next = offerSel.includes(name)
      ? offerSel.filter((n) => n !== name)
      : [...offerSel, name];
    pickOffers(next);
  };
  const offerRow =
    offerList.length > 1 ? (
      <OfferStubs
        offers={offerList}
        total={allCount}
        selected={offerSel}
        onToggle={toggleOfferChip}
        onAskCode={() => setAskCode("chip")}
      />
    ) : null;
  const railProps: FilterRailProps = {
    ready, offerRow: offerList.length > 1, party, setParty: cmd.setParty, anyQty: false, anyFrom, /* no "Any": a number is always chosen; free picking is done on the map */ maxSeats, partyOptions, count: shownListings.length, prices,
    min, max, value, setValue: cmd.setValue, priceLabel: eventMode && !eventMode.season ? "Price a seat" : "Price a game",
    kinds, setKinds: cmd.setKinds, kindOptions: offerList.length > 1 ? kindOptions.filter((k) => !k.id.startsWith("offer:")) : kindOptions,
    hasAccess: cmd.hasAccess, access, setAccess: cmd.setAccess, onFind: cmd.find, onClear: clearFilters,
    onOpen: sheet ? (f) => { setDetailKey(null); setFilterPage(f); setDeck("open"); /* a filter opens inside the drawer, raised to its open height so the map stays in view */ if (snap === "mini" || snap === "peek") setSnap("half"); } : undefined,
  };

  /* a line about who sells the tickets, outside the map card: the same sentence for every team, with the team's name; a page can give its own wording */
  const trustLine = eventMode?.partnerLine ?? "Official marketplace";

  /* opened by a tap, the seats grow out of it in a circle; landed on directly (a refresh, a shared link) the screen is simply there from the first paint, so the page under it
     (and its top nav) never shows through while the circle opens */
  const [landed] = useState(() => { if (typeof window === "undefined") return true; /* the server always draws it landed */ const first = !sceneOpenedOnce; sceneOpenedOnce = true; return first; });

  /* 2026-11-30 a phone: the seats picked on the map show as a card in the deck (not the checkout bar): their view, where, the price; its page has the details and Continue */
  const pickedN = groups.reduce((a, g) => a + g.count, 0);
  const pickIds = detail && !detail.ga && !detail.any ? detail.ids.slice(detailStart, detailStart + Math.max(1, pickedN)) : [];
  const viewSeat = detail && pickIds.length ? { row: detail.row.replace(/^row\s+/i, ""), number: seatNumberOf(pickIds[Math.floor((pickIds.length - 1) / 2)]) } : undefined; // the picture is the view from the middle one of the seats
  const pickCard = sheet && detail && pickedN > 0 && !pageOpen ? { l: detail, sub: groups.length === 1 ? `${pickedN} ${groups[0].ga ? (pickedN === 1 ? "ticket" : "tickets") : pickedN === 1 ? "seat" : "seats"}${groups[0].ga ? "" : ` · Seats ${groups[0].seats}`}` : `${pickedN} tickets`, each: `${money(total / pickedN)} each`, total: money(total), view: viewSeat } : null;

  const headerEl = (
        <motion.header ref={head} className={listed ? `relative z-20 flex w-fit max-w-full items-center gap-3 rounded-full max-sm:w-full max-sm:gap-2.5 ${GLASS} p-1.5 pr-2 max-md:p-1` : `absolute left-3 top-[max(0.75rem,env(safe-area-inset-top))] z-20 flex max-w-[calc(100%-24px)] items-center gap-3 rounded-full max-sm:right-3 max-sm:gap-2.5 ${GLASS} p-1.5 pr-2`} initial={still ? false : { opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SOFT, delay: 0.3 }}>
    <span ref={back} className="shrink-0"><Button variant="secondary" size="sm" iconOnly aria-label={eventMode?.backLabel ?? "Back to the season"} onClick={onBack}><ArrowLeft weight="bold" aria-hidden /></Button></span>
    <div className="min-w-0 max-sm:flex-1">
      <h1 className="truncate text-[15px] font-semibold leading-tight tracking-[-0.01em]">{eventMode ? eventMode.title : <><span className="max-sm:hidden">{team.name.replace(/ Athletics$/, "")} season seats</span><span className="sm:hidden">Season seats</span></>}</h1>
      <p className="flex min-w-0 items-center gap-1 text-[13px] leading-tight text-h-muted"><MapPin weight="bold" aria-hidden className="size-3.5 shrink-0" /><span className="truncate">{venueName}</span></p>
    </div>
    <Sep />
    {eventMode
      ? <span className="contents md:hidden"><Button variant="secondary" size="sm" iconOnly className="shrink-0" aria-label="Game details" onClick={() => setGamesOpen(true)}><Info weight="bold" aria-hidden /></Button></span> : null}
      {eventMode ? <span className="contents max-md:hidden"><Button variant="secondary" size="md" className="shrink-0" aria-label="Game details" onClick={() => setGamesOpen(true)}><Info weight="bold" aria-hidden /><span>Details</span></Button></span> : null}
      {eventMode ? null
      : <Button variant="secondary" size="md" className="shrink-0 max-md:h-11" aria-label={`${games.length} ${games.length === 1 ? "game" : "games"}, see them all`} onClick={() => setGamesOpen(true)}><ListBullets weight="bold" aria-hidden />{games.length}<span className="max-[359px]:hidden">{games.length === 1 ? "game" : "games"}</span></Button>}
  </motion.header>
  );

  return (
    <Wording.Provider value={eventMode && !eventMode.season ? { one: "per seat", many: "each", price: "Price a seat" } : { one: "a game", many: "a game each", price: "Price a game" }}>
    <motion.section
      role="region"
      aria-label="Choose your seats"
      className={`fixed inset-0 z-40 overflow-hidden overscroll-none bg-h-background [:root[data-nt=light]_&]:bg-white text-h-foreground ${listed ? "flex flex-col gap-3 p-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))] max-md:gap-2 max-md:p-2 max-md:pb-[max(8px,env(safe-area-inset-bottom))] max-md:pt-[max(8px,env(safe-area-inset-top))]" : "md:p-3"} [--h-default:color-mix(in_oklab,var(--h-foreground)_8%,transparent)] [--h-default-hover:color-mix(in_oklab,var(--h-foreground)_14%,transparent)] [--h-border:color-mix(in_srgb,var(--h-foreground)_16%,transparent)]`}
      initial={still || landed ? false : { clipPath: `circle(0px at ${from})` }}
      animate={{ clipPath: `circle(160vmax at ${from})` }}
      exit={still ? undefined : { opacity: 0, transition: { duration: 0.18 } }}
      transition={{ duration: 0.55, ease: [0.77, 0, 0.175, 1] }}
      ref={(el: HTMLElement | null) => { sceneEl.current = el; setSceneNode(el); }}
      /* team colour for text and icons on the page: lifted to a readable lightness in dark, held down in light (the same rule as the team pages) */
      style={{ ...TEAM_ACCENT, "--t-ui": dark ? "oklch(from var(--t) max(l, .68) c h)" : "oklch(from var(--t) min(l, .55) c h)" } as React.CSSProperties}
    >
      {/* the map is the whole page: one rounded frame, edge to edge. The room it leaves below is for the dock. */}
      {/* the page header and the filters sit above the map card, not on it */}
      {listed ? (
        <div ref={headRef} className="relative z-20 flex shrink-0 items-center gap-2 max-sm:gap-2">
          <div className="min-w-0 max-sm:flex-1">{headerEl}</div>
          {/* who sells the tickets, in the brand's own mark, right beside the list switch */}
          <p className="m-0 ml-auto flex min-w-0 justify-end max-md:hidden">
            <span className="flex min-w-0 max-w-full items-center gap-2.5 rounded-full bg-[color-mix(in_oklab,var(--h-foreground)_7%,transparent)] px-3 py-1.5 text-h-foreground/70">
              {team.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={team.logo} alt={team.name} className="h-5 w-auto max-w-[44px] shrink-0 object-contain" />
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/blocktickets-logo.svg" alt="Blocktickets" className="h-3 w-auto shrink-0 [:root[data-nt=light]_&]:hidden" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/blocktickets-logo-navy.svg" alt="Blocktickets" className="hidden h-3 w-auto shrink-0 [:root[data-nt=light]_&]:block" />
                </>
              )}
              <span aria-hidden className="h-3 w-px shrink-0 bg-h-foreground/20" />
              <span className="min-w-0 truncate text-[13px] font-medium leading-tight">{trustLine}</span>
            </span>
          </p>
          {/* the list's own switch, outside the map card: it names what it does and how many places there are */}
          {ready && !urlUnlockPending ? (
            <span className="inline-flex shrink-0 rounded-full max-md:hidden bg-h-surface [:root[data-nt=light]_&]:bg-[color-mix(in_oklab,#000_5%,var(--h-surface))]">
              <Button variant="ghost" size="md" className="gap-2 rounded-full max-md:h-11" aria-expanded={snap !== "mini"} aria-label={snap === "mini" ? `Show the ${shownListings.length} listings` : "Hide the listings"} onClick={() => setSnap(snap === "mini" ? "peek" : "mini")}>
                <ListBullets weight="bold" aria-hidden />
                <span className="max-sm:hidden">{snap === "mini" ? "Show listings" : "Hide listings"}</span>
                <Badge variant="secondary" color="default" size="lg" className="min-w-7 justify-center bg-h-background tabular-nums shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--h-foreground)_8%,transparent)]">{shownListings.length}</Badge>
              </Button>
            </span>
          ) : null}
        </div>
      ) : null}
      <div className={listed ? `flex min-h-0 flex-1 gap-3 ${sheet ? "flex-col max-md:gap-2" : ""}` : "contents"}>
      <motion.div ref={frame} style={sheet && listed ? ({ "--head": `${headB}px` } as React.CSSProperties) : undefined} className={`${sheet && listed ? "fixed inset-0 rounded-none" : "relative"} ${sheet && listed ? (mapFull ? "z-[60]" : "z-10") : ""} overflow-hidden bg-[color-mix(in_oklab,var(--h-surface-secondary)_50%,var(--h-surface))] [:root[data-nt=light]_&]:bg-[color-mix(in_oklab,#000_5%,var(--h-surface))] ${listed ? (sheet ? "" : "min-h-0 min-w-0 flex-1 rounded-[32px]") : "h-full md:rounded-[32px]"}`}>
        <AnimatePresence>
          {gaChoice && gaAreaOf(gaChoice) ? (() => {
            const a = gaAreaOf(gaChoice)!, open = a.tiers.filter((t) => !t.locked && t.available > 0);
            return <GaChoice key={gaChoice} name={a.name} tiers={open} party={party} maxQty={maxSeats} onClose={() => setGaChoice(null)}
              onAdd={(key, qty) => { const gl = gaListingOf(gaChoice); if (gl) pickGa(gl, qty, key); setGaChoice(null); }} />;
          })() : null}
        </AnimatePresence>
        <div className="absolute inset-0 select-none [-webkit-touch-callout:none]">
          <AnimatePresence initial={false}>
            {phase === "error" ? (
              <div key="err" className="absolute inset-0 grid place-items-center p-6"><Empty><EmptyHeader><EmptyTitle>The seat map is not available</EmptyTitle><EmptyDescription>We could not load the seats for this game. Please try again in a moment.</EmptyDescription></EmptyHeader></Empty></div>
            ) : mapSlot ? (
              <div key="slot" className="absolute inset-0">{mapSlot}</div>
            ) : (
              <motion.div key="map" className="absolute inset-0" initial={still || !mapPainted ? false : { opacity: 0, filter: "blur(8px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} transition={{ duration: 0.45, ease: EASE }}>
                {mapEarly && (playerVenue === "pending" || !themeKnown ? null : playerVenue !== undefined ? (
                  <PlayerSeatmap venue={playerVenue} api={playerApi} onLoadFailed={onPlayerFailed} onMapReady={() => setPlayerFrameReady(true)} theme={dark ? "dark" : "light"} onSeatPick={pickFromMap} onBlockedSeat={blockedTap} onSeatView={onSeatView} party={anyQty ? 1 : party} photoVenue={venueSlug} covered={sheet && deck === "full"} sheetHidden={!sheet && snap === "mini"} deckH={sheet && deckH ? deckH : undefined} pins={sheet && !secFilter ? pins : undefined} insets={{ top: (ready && offerList.length > 1 && !offersInDrawer ? 50 : 0) + (sheet ? headB + 4 : 0), bottom: sheet ? deckCover(deck, vh, safe, !!pickCard) : snap === "mini" && seats.length > 0 ? 50 : 0 }} team={team.color} onLockedSeat={() => setAskCode("seat")} tall={false} onView={setViewSecs} onSectionCleared={() => setSecFilter(null)} onContinue={sheet ? tryPay : undefined} pickTotal={listingPrice(total)} />
                ) : mapDataReady ? (
                  <InteractiveSeatmap className="h-full w-full !rounded-none !border-0 !bg-transparent" lookupsMode="external" accent={team.color} selectedColor="#16A34A" hoverGroup={hoverGroup} pageOwnsChoices onBlockedSeat={blockedTap} onSeatPick={pickFromMap} onUnlockOffer={onUnlockOfferFromMap} onUnlockOfferApplied={onUnlockOfferAppliedFromSeat} dismissUnlockTipRef={dismissSeatUnlockTip} inset={inset} focusInset={focusInset} glassChrome pins={access ? accessibleSectionIds() : undefined} pricePins={SHOW_PRICE_PINS && listed && !mapSlot ? pricePins : undefined} activeSection={hoverSec ?? (detail?.sectionId != null ? String(detail.sectionId) : null)} onPinHover={setHoverSec} onPinSelect={(sid) => narrowToSection(sid)} onSectionCleared={() => setSecFilter(null)} sectionPreview={(name) => sectionPreviewSrc(venueSlug, name)} seatPictures={(section) => <Pictures venueSlug={venueSlug} section={section} />} />
                ) : null)}
                {!mapPainted ? (
                  <motion.div key="wait" className="absolute inset-0 z-[1] grid place-items-center overflow-hidden bg-[color-mix(in_oklab,var(--h-surface-secondary)_50%,var(--h-surface))] [:root[data-nt=light]_&]:bg-[color-mix(in_oklab,#000_5%,var(--h-surface))]" exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                    <Loader state="solving" label="Loading seats" />
                  </motion.div>
                ) : null}
                <AnimatePresence>
                  {inventoryReloading && mapPainted ? (
                    <motion.div key="inv-reload" className="pointer-events-none absolute inset-0 z-[2]"
                      initial={false} animate={{ opacity: 1 }} exit={still ? undefined : { opacity: 0 }} transition={{ duration: still ? 0 : 0.12 }}>
                      <div aria-hidden className="absolute inset-0 backdrop-blur-md bg-[color-mix(in_oklab,var(--h-surface)_40%,transparent)] [:root[data-nt=light]_&]:bg-[color-mix(in_oklab,#fff_25%,transparent)]" />
                      <div className="relative grid size-full place-items-center">
                        <InventoryReloadLoader key={`map-inv-${inventoryReloadKey}`} caption />
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

{!listed ? headerEl : null}

        {/* top centre: what to do, or why nothing came up. Bottom centre: the dock with every command. */}
        {/* the drawer pulled all the way up leaves the map a sliver too thin to read: it becomes one bar that says what the map is on and brings it back */}
        {sheet && snap === "full" ? (
          <button type="button" onClick={() => setSnap("half")} aria-label="Show the map"
            className="absolute inset-0 z-30 flex items-center justify-center gap-2.5 bg-[color-mix(in_oklab,var(--h-surface-secondary)_50%,var(--h-surface))] px-4 outline-none [:root[data-nt=light]_&]:bg-[color-mix(in_oklab,#000_5%,var(--h-surface))] focus-visible:shadow-[inset_0_0_0_2px_var(--h-focus)]">
            <MapTrifold weight="bold" className="size-4 shrink-0" aria-hidden />
            <b className="text-[14px] font-semibold">Show map</b>
            <span className="text-[13px] text-h-muted">Tap here or drag the list down</span>
          </button>
        ) : null}
        {/* the offers ride on the bigger surface: over the map while the drawer is low, inside the drawer once it is pulled up (offersInDrawer) */}
        <AnimatePresence initial={false}>
        {listed && ready && offerList.length > 1 && !offersInDrawer && !mapFull && !seeing && !(sheet && deck === "full") ? (
          /* the row fades and slides down from the top as it arrives, and back up as it leaves for the drawer */
          <motion.div key="offers-map" className="pointer-events-none absolute inset-x-2.5 top-[calc(var(--head,0px)+0.375rem)] z-20" initial={still ? { opacity: 0 } : { opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} exit={still ? { opacity: 0 } : { opacity: 0, y: -14, transition: { duration: 0.18, ease: [0.4, 0, 1, 1] } }} transition={{ duration: 0.3, ease: EASE }}>{/* 10px from the card's top and sides, inside its corner curve */}
            {offerRow}
          </motion.div>
        ) : null}
        </AnimatePresence>
        {/* a tap on a row too short for the party says why and offers the way out (no permanent note: the greyed rows speak for themselves) */}
        {short && listed && ready && !anyQty && party > 1 && !stuck && !mapFull && !seeing && !(sheet && deck === "full") ? (
          <div className="pointer-events-none absolute z-20 flex justify-center" style={{ left: inset.left, right: inset.right, bottom: 72 }}>
            <div role="alert" className="pointer-events-auto glass glass-float grid w-full max-w-[440px] gap-3 rounded-[24px] p-4">
                <div className="flex items-start justify-between gap-3">
                  <span className="grid min-w-0 gap-0.5">
                    <b className="text-[17px] font-semibold leading-tight tracking-[-0.015em]">Only {short.open} {short.open === 1 ? "seat" : "seats"} together in this row</b>
                    <span className="text-[14px] text-h-foreground/70">You asked for {party}. Pick a row that is not greyed, or take {short.open}.</span>
                  </span>
                  <Button variant="ghost" size="sm" iconOnly aria-label="Close" onClick={() => setShort(null)}><X weight="bold" aria-hidden /></Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="md" onClick={takeShort}>Take {short.open} here</Button>
                  <Button size="md" variant="outline" onClick={() => { setShort(null); setFrozenQtyOptions(null); setAskQty(true); }}>Change tickets</Button>
                </div>
            </div>
          </div>
        ) : null}
        {/* a wide screen: the way out of the 3D view is the library's own button, bottom centre beside the side sheet (top left when the listings are folded and the view is full width, where the bottom edge belongs to the pick bar), once the view has settled */}
        <AnimatePresence>
          {!sheet && seeing && seeReady ? (
            <motion.div key="back-to-map" className={`pointer-events-none absolute z-30 flex ${snap === "mini" ? "left-3 top-3" : "inset-x-0 bottom-4 justify-center"}`} initial={still ? { opacity: 0 } : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ duration: 0.3, ease: EASE }}>
              <Button variant="secondary" size="md" className="pointer-events-auto gap-1.5 rounded-full glass glass-float" onClick={() => closeSeatView()}><CaretLeft weight="bold" aria-hidden />Back to map</Button>
            </motion.div>
          ) : null}
        </AnimatePresence>
        <div className={listed ? `pointer-events-none absolute inset-x-3 ${offerList.length > 1 && !offersInDrawer ? "top-[calc(var(--head,0px)+3.25rem)]" : "top-[calc(var(--head,0px)+0.5rem)]"} z-20 flex justify-center` : "pointer-events-none absolute inset-x-3 top-[4.5rem] z-20 flex justify-center max-md:top-[calc(max(0.75rem,env(safe-area-inset-top))+4.25rem)] xl:top-3"}><Hint c={cmd} stage={stage} show={ready && Boolean(note)} /></div>

        {listed ? (
          <>
            {/* a tag tapped once on a touch screen: a small card for the cheapest place in that section; tap it to open, or the tag again to zoom in */}
            <AnimatePresence>
              {sheet && hoverSec && !detail && typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches ? (() => {
                const l = listings.filter((x) => x.sectionId != null && String(x.sectionId) === hoverSec).sort((a, b) => a.price - b.price)[0];
                return l ? (
                  <motion.button key="pinpreview" type="button" onClick={() => { setHoverSec(null); openDetail(l); }}
                    className="pointer-events-auto absolute left-3 right-3 top-[calc(var(--head,0px)+0.5rem)] z-20 flex items-center gap-3 rounded-[22px] glass glass-float p-3 text-left outline-none active:scale-[0.985]"
                    initial={still ? false : { opacity: 0, y: -10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, transition: { duration: 0.14 } }} transition={{ duration: 0.28, ease: EASE }}>
                    <span className="grid min-w-0 flex-1 gap-0.5 leading-tight"><b className="truncate text-base font-semibold">Sec {l.section} · {l.row}</b><span className="truncate text-sm opacity-70">Seats {l.seats} · tap to see it, or the tag to zoom in</span></span>
                    <b className="text-lg font-semibold tabular-nums">{money(l.price)}</b>
                    <ArrowRight weight="bold" className="size-4 opacity-60" aria-hidden />
                  </motion.button>
                ) : null;
              })() : null}
            </AnimatePresence>
            <div ref={setHost} aria-hidden className="pointer-events-none absolute inset-0 z-30 [&>*]:pointer-events-auto" />
          </>
        ) : (
          <div ref={dock} className="pointer-events-none absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 grid justify-items-center md:bottom-4">
            <Dock c={cmd} total={total} picked={pickedCount} still={still} narrow={narrow} groups={groups} onDrop={drop} />
          </div>
        )}
      </motion.div>
      {/* until the seats and listings have come — or inventory is refreshing — the side panel shows the orb */}
      {listed && ((phase !== "ready" && phase !== "error") || urlUnlockPending || inventoryReloading) ? (
        sheet
          ? <div aria-busy="true" className="fixed inset-x-0 bottom-0 z-40 grid place-items-center rounded-t-[32px] bg-[color-mix(in_oklab,var(--h-surface-secondary)_50%,var(--h-surface))] [:root[data-nt=light]_&]:bg-[color-mix(in_oklab,#000_5%,var(--h-surface))]" style={{ height: deckCover("peek", vh, safe) }}><motion.div key={inventoryReloading ? `peek-inv-${inventoryReloadKey}` : "peek-listings"} layout={false} initial={false} className="grid size-16 place-items-center"><SidePanelBusyLoader inventory={inventoryReloading} reloadKey={inventoryReloadKey} /></motion.div></div>
          : <section aria-busy="true" className="relative z-20 grid w-[400px] shrink-0 self-stretch place-items-center rounded-[32px] bg-[color-mix(in_oklab,var(--h-surface-secondary)_50%,var(--h-surface))] [:root[data-nt=light]_&]:bg-[color-mix(in_oklab,#000_5%,var(--h-surface))]"><motion.div key={inventoryReloading ? `panel-inv-${inventoryReloadKey}` : "panel-listings"} layout={false} initial={false} className="grid size-16 place-items-center"><SidePanelBusyLoader inventory={inventoryReloading} reloadKey={inventoryReloadKey} /></motion.div></section>
      ) : null}
      {listed && ready && !urlUnlockPending && !inventoryReloading ? (
            <MapVenue.Provider value={playerVenue && !["api", "pending"].includes(playerVenue) ? playerVenue : apiPlanKey()}>
              <ListingsPanel
                listings={shownListings} allListings={listings} party={detail ? detailQty : party} selectedKey={selectedKey} hoverSection={hoverSec} onHoverSection={setHoverSec} viewed={viewed} sort={sort} onSort={setSort} onPick={(l) => { openDetail(l); if (sheet) setDeck("peek"); }}
                notice={detailKey && detail ? null : notice} detail={sheet && !pageOpen ? null : detail} detailStart={detailStart} onSlide={slideDetail} onToggle={(id) => { if (detail) toggleInListing(detail, id); }} onStep={stepDetail} onBack={closeDetail}
                onQty={(q) => { setReducedFrom(null); changeQty(q); }} maxQty={maxSeats} reducedFrom={reducedFrom}
                codeEmpty={lockedOnly ? { title: `${offerTitle(offerSel[0])} needs a code`, onCode: () => setAskCode("chip") } : undefined}
                onGaTier={(k) => { if (!detail) return; const h = useSeatmapStore.getState().selectedFromMap.find((g) => g.GA === true && String(g.sectionId) === detail.sectionId); pickGa(detail, Number(h?.quantity) || detailQty, k, false); }}
                onClear={clearEverything} filtered={filtered} offerLabel={offerSel.length === 1 ? offerTitle(offerSel[0]) : offerSel.length > 1 ? `${offerSel.length} ticket types` : null} onClearOffers={offerSel.length ? () => pickOffers([]) : undefined} venueSlug={venueSlug} unit={unit}
                inView={!secFilter && !!viewSecs && shownListings.length < listings.length}
                sectionLabel={secLabel} onClearSection={() => setSecFilter(null)} sectionEmpty={sectionEmpty} onParty={(n) => cmd.setParty(n)}
                sheet={sheet} snap={snap} onSnap={setSnap} overlayHost={host} onSeatMap={sheet ? openSeatMap : undefined} deck={deck} onDeck={setDeck} onDeckH={setDeckH} rise={rise} onFilters={sheet ? () => railProps.onOpen?.("all") : undefined} filterCount={appliedFilters(railProps)} pick={pickCard} onPickOpen={() => setPageOpen(true)} onPickClear={() => { useSeatmapStore.getState().resetMapSelection(); setDetailKey(null); }}
                filters={<div ref={rail} className="relative">
                            <FilterRail {...railProps} />
                          </div>}
                page={filterPage && sheet ? <FilterPanel p={railProps} focus={filterPage} close={() => setFilterPage(null)} inline /> : null} onPageBack={() => setFilterPage(null)} pageTitle={filterPage === "tickets" ? "Tickets" : filterPage === "price" ? "Price" : filterPage === "kind" ? "Seat type" : "Filters"} onPageClear={filtered ? clearFilters : undefined}
                topRow={offersInDrawer || (sheet && deck === "full") ? offerRow : null}
                accessEmpty={access && ready && !hasAccessible()} onAccessOff={() => cmd.setAccess(false)}
                footerShown={seats.length > 0}
                footer={<PickBar total={total} picked={pickedCount} n={n} groups={groups} still={still} onDrop={(g) => { drop(g); setDetailKey(null); }} onPay={tryPay} payLabel={payLabel} payPending={payPending} onShow={showPick} pill={!sheet && snap === "mini"} compact={sheet ? pageOpen : !!detail && snap !== "mini"} />}
              />
            </MapVenue.Provider>
            ) : null}
      </div>

      {/* the first question, and it must be answered: no close button, and Escape or a tap outside does nothing (every listing and price is for that many seats) */}
      {hasLockedOffers ? (
        <UnlockCodeDialog open={askCode != null} onOpenChange={(open) => { if (!open) setAskCode(null); }} portal={sceneNode} fromSeat={askCode === "seat"} onUnlock={submitUnlockCode} onOpened={onUnlockOpened} />
      ) : null}

      <Dialog open={askQty && !!sceneNode && ready} onOpenChange={(v) => { if (v) setAskQty(true); }}>
        <DialogContent size="md" backdrop="blur" showCloseButton={false} portalContainer={sceneNode ?? undefined} className="gap-0 pb-5"
          onEscapeKeyDown={(e) => e.preventDefault()} onPointerDownOutside={(e) => e.preventDefault()} onInteractOutside={(e) => e.preventDefault()}
          onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus({ preventScroll: true }); }}>
          <DialogHeader align="center">
            <DialogTitle className="text-[22px] leading-tight tracking-[-0.02em]">How many tickets?</DialogTitle>
            <DialogDescription className="sr-only">Pick how many seats you need side by side. The price shown is the lowest for that many together.</DialogDescription>
          </DialogHeader>
          <div className="mt-5"><PartyPrompt start={party} max={maxSeats} options={frozenQtyOptions ?? partyOptions} ready={ready && offersBootstrapped && (frozenQtyOptions ?? partyOptions).length > 0} onDone={(v) => { setQtyChosen(true); setFrozenQtyOptions(null); cmd.setParty(v); setAskQty(false); }} /></div>
        </DialogContent>
      </Dialog>

      {narrow ? (
        /* a phone: a pull-down drawer (vaul), so the handle and the top of the sheet drag it closed; the list scrolls inside */
        <Drawer open={gamesOpen} onOpenChange={setGamesOpen}>
          <DrawerContent className="h-[88dvh] max-h-none rounded-t-[28px] !p-0 !pt-5 pb-[env(safe-area-inset-bottom)]">
            <DrawerTitle className="sr-only">{eventMode ? eventMode.detailsTitle : "Every seat includes"}</DrawerTitle>
            <DrawerDescription className="sr-only">{eventMode ? eventMode.detailsText : games.length === 1 ? "The home game" : `All ${games.length} home games`}{eventMode ? "" : ", for the same seat."}</DrawerDescription>
            <div data-vaul-no-drag className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">{eventMode ? eventMode.details : <GamesList games={games} q={q} onQuery={setQ} total={games.length} compact />}</div>
          </DrawerContent>
        </Drawer>
      ) : (
        <Sheet open={gamesOpen} onOpenChange={setGamesOpen}>
          <SheetContent side="right" className="w-[min(560px,100vw)] sm:max-w-none">
            <SheetHeader className={eventMode ? "sr-only" : undefined}><SheetTitle>{eventMode ? eventMode.detailsTitle : "Every seat includes"}</SheetTitle><SheetDescription>{eventMode ? eventMode.detailsText : games.length === 1 ? "The home game" : `All ${games.length} home games`}{eventMode ? "" : ", for the same seat."}</SheetDescription></SheetHeader>
            <SheetBody style={eventMode ? { maskImage: "none", WebkitMaskImage: "none" } : undefined}>{eventMode ? eventMode.details : <GamesList games={games} q={q} onQuery={setQ} total={games.length} compact />}</SheetBody>
          </SheetContent>
        </Sheet>
      )}
    </motion.section>
    </Wording.Provider>
  );
}
