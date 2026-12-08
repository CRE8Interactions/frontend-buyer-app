"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Armchair, ArrowsClockwise, Check, CurrencyDollar, Minus, Plus, SlidersHorizontal, Sparkle, Tag, Ticket, Wheelchair, X } from "@phosphor-icons/react";
import { motion } from "framer-motion";
import { NumberStepper, NumberStepperDecrementButton, NumberStepperGroup, NumberStepperIncrementButton, NumberStepperValue } from "@/components/ui/number-stepper";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import Button from "@/components/atoms/Button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollShadow } from "@/components/ui/scroll-shadow";
import { RangeSlider } from "@/components/ui/range-slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { SeatKind, SeatKindInfo } from "./SeasonSeatmap";

/* The filters of the seat page, floating over the map as one row of frosted chips: how many tickets, the price, what kind of seat, wheelchair spaces and "best seats". A chip that is doing
   something is tinted in the team colour with a ring, so you can see at a glance what is narrowing the map. The row scrolls sideways and fades at its edge. Each chip opens one small card.
   The kind of seat (standard, resale, named offers) and wheelchair spaces are two separate filters, so nothing is in two places. */

/** a price range is whole dollars (the slider moves in dollars), so it stays short */
export const dollars = (n: number) => "$" + Math.round(n);

const KIND_ICON: Record<string, typeof Armchair> = { standard: Armchair, resale: ArrowsClockwise };

/** which kinds of seat to show: standard, resale and any named offer the map has (wheelchair spaces are their own chip). None chosen is all of them; choosing some shows only those. */
export function KindPicker({ kinds, setKinds, options }: { kinds: SeatKind[]; setKinds: (v: SeatKind[]) => void; options: SeatKindInfo[] }) {
  if (options.length < 2) return null;
  return (
    <div className="grid gap-2.5" role="group" aria-label="Seat type">
      <span className="flex items-center justify-between gap-3">
        <b className="text-base font-semibold">Seat type</b>
        {kinds.length ? <Button variant="ghost" size="sm" onClick={() => setKinds([])}>Clear</Button> : null}
      </span>
      <ToggleGroup type="multiple" detached size="md" value={kinds} onValueChange={setKinds} className="flex-wrap">
        {options.map((k) => {
          const Ic = KIND_ICON[k.id] ?? Tag;
          return <ToggleGroupItem key={k.id} value={k.id} aria-label={`${k.label}, ${k.count} seats`}><Ic weight="bold" aria-hidden />{k.label}<span className="tabular-nums opacity-60" aria-hidden>{k.count}</span></ToggleGroupItem>;
        })}
      </ToggleGroup>
    </div>
  );
}

/** a frosted chip (the site's own glass, with its soft edge and very soft shadow); tinted in the team colour with a ring while its filter is on */
function GlassChip({ active, children }: { active?: boolean; children: ReactNode }) {
  /* the glass recipe paints its own fill and shadow outside the utility layer, so a state is set through the glass's own variables (fill) and a ring drawn on a pseudo-element, never by overriding background or box-shadow */
  return (
    <span data-active={active || undefined}
      className={"glass glass-float relative inline-flex shrink-0 rounded-full transition-[transform] duration-150 [transition-timing-function:var(--e-out)] " +
        /* a firmer frost: the list now runs under the chips, so they need to hold their own over it */
        "[--glass-fill-float:rgb(38_38_42/0.78)] [:root[data-nt=light]_&]:[--glass-fill-float:rgb(255_255_255/0.86)] " +
        "has-[[data-state=open]]:[--glass-fill-float:color-mix(in_oklab,var(--h-foreground)_26%,transparent)] " +
        /* on: a plain fill in the team colour with its own text colour (no ring, no dark tint), the same look as the picked offer over the map */
        /* secondary style in the team colour, like the offer chips over the map: a soft team tint, and when on a deeper tint with a team ring */
        /* neutral: off, the plain frosted grey; on, a lighter grey with a neutral outline */
        "data-[active=true]:[--glass-fill-float:color-mix(in_oklab,var(--h-foreground)_18%,transparent)] data-[active=true]:before:border-[color-mix(in_oklab,var(--h-foreground)_45%,transparent)] " +
        "before:pointer-events-none before:absolute before:inset-0 before:rounded-full before:border-[1.5px] before:border-transparent before:transition-[border-color] before:duration-150 " +
        "has-[[data-state=open]]:before:border-h-foreground/50 active:scale-[0.97] " +
        /* light: open or on reads as a pressed white chip (a touch of grey and a soft outline), the same as a picked offer chip; a dark tint goes muddy on the light glass */
        "[:root[data-nt=light]_&]:has-[[data-state=open]]:[--glass-fill-float:color-mix(in_oklab,var(--h-foreground)_10%,rgb(255_255_255/0.7))] [:root[data-nt=light]_&]:has-[[data-state=open]]:before:border-[color-mix(in_oklab,var(--h-foreground)_28%,transparent)] " +
        "[:root[data-nt=light]_&]:data-[active=true]:[--glass-fill-float:color-mix(in_oklab,var(--h-foreground)_10%,rgb(255_255_255/0.7))] [:root[data-nt=light]_&]:data-[active=true]:before:border-[color-mix(in_oklab,var(--h-foreground)_28%,transparent)]"}>
      {children}
    </span>
  );
}
const CHIP_BTN = "shrink-0 gap-1.5 whitespace-nowrap rounded-full tabular-nums";

/** how the prices on offer are spread, so you can see where most of the seats are; the bars inside your range are tinted */
function Histogram({ prices, min, max, lo, hi, inset }: { prices: number[]; min: number; max: number; lo: number; hi: number; /** the bars are as wide as the slider's track (its thumbs need 14px each side inside the panel) */ inset?: boolean }) {
  const N = 24;
  const span = Math.max(1, max - min);
  const bins = Array.from({ length: N }, () => 0);
  for (const v of prices) bins[Math.min(N - 1, Math.floor(((v - min) / span) * N))]++;
  const top = Math.max(1, ...bins);
  return (
    <div className={`mb-2 flex h-14 items-end gap-[3px] ${inset ? "px-3.5" : "px-1"}`} aria-hidden>
      {bins.map((c, i) => {
        const from = min + (i / N) * span, to = min + ((i + 1) / N) * span;
        const inside = to > lo && from < hi;
        return <i key={i} className={`flex-1 rounded-sm transition-colors duration-150 ${inside ? "bg-[var(--t,var(--green))]" : "bg-h-foreground/20"}`} style={{ height: `${Math.max(c ? 10 : 4, (c / top) * 100)}%` }} />;
      })}
    </div>
  );
}


/** every filter in one card, with what they leave: the way to change several things at once (the chips beside it are the quick way to change one) */
export type FilterFocus = "all" | "tickets" | "price" | "kind";
/* every filter in one panel: a phone shows it as a page inside the drawer, a wider screen as a popover; the chip tapped decides which part it opens at */
export function FilterPanel({ p, close, focus = "all", inline }: { p: FilterRailProps; close: () => void; focus?: FilterFocus; /** a page in the drawer: every change shows at once, so no Show/Clear footer (Clear sits in the drawer's header) */ inline?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [a, b] = p.value;
  const anyPrice = a <= p.min && b >= p.max;
  /* the price range while a thumb is moving: shown at once; handed to the page 280 ms after the last move (a change re-sorts and repaints hundreds of listings and the whole map, which stalled the drag) */
  const [draft, setDraft] = useState<[number, number] | null>(null);
  const shown: [number, number] = draft ?? [a, b];
  const pending = useRef<[number, number] | null>(null), timer = useRef(0), sentAt = useRef(0), setValueRef = useRef(p.setValue);
  setValueRef.current = p.setValue;
  const send = () => { window.clearTimeout(timer.current); timer.current = 0; if (pending.current) { const v = pending.current; pending.current = null; sentAt.current = performance.now(); setValueRef.current(v); } };
  const slide = (v: [number, number]) => { setDraft(v); pending.current = v; window.clearTimeout(timer.current); timer.current = window.setTimeout(send, 280); }; // each move restarts the wait: the page is updated when the thumb pauses or lifts, never in the middle of a drag
  useEffect(() => { if (!pending.current) setDraft(null); }, [a, b]); // the page changed it (Clear, a preset): the slider follows the page again
  useEffect(() => () => { send(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- leaving the panel hands over the last value
  const tickets = p.anyQty ? "any" : String(p.party);
  const active = !anyPrice || p.kinds.length > 0 || p.access || !!p.anyQty;
  /* a chip opens its own filter only (a small popover, or a page in the drawer); the sliders icon ("all") opens every filter. One control changes the list as you
     move it, so it needs no Show/Clear footer; the full panel keeps them. */
  const only = focus !== "all" ? focus : null;
  const show = (f: FilterFocus | "access") => !only || only === f;
  return (
    /* as a page: sections split by hairlines (iOS-style), 20px above and below each, the first one close to the chips */
    <div ref={root} className={inline ? "grid px-1 [&>*:empty]:hidden [&>*]:py-5 [&>*:first-child]:pt-3 [&>*+*]:border-t [&>*+*]:border-[color-mix(in_oklab,var(--h-foreground)_9%,transparent)]" : "grid gap-5 p-1"}>
      {/* tickets: a stepper for how many side by side, and a switch for "any number" (as many seats of one row as you like); the lowest price for that many under it */}
      {show("tickets") ? <div className="grid scroll-mt-3 gap-3" role="group" aria-label="Tickets" data-focus="tickets">
        <div className="flex items-center justify-between gap-3">
          <span className="grid gap-0.5 leading-tight">
            <b className="text-base font-semibold">Tickets</b>
            <small className="text-[14px] font-medium text-h-foreground/70 tabular-nums">{p.anyQty ? (p.anyFrom != null ? `As many in a row as you like · from ${dollars(p.anyFrom)}` : "As many in a row as you like") : (() => { const o = p.partyOptions.find((x) => x.n === p.party); return o?.from != null ? `Side by side · from ${dollars(o.from)}` : "None side by side"; })()}</small>
          </span>
          {/* one counter: below 1 is "Any" (as many seats in a row as you like); + from Any goes to 1 */}
          {/* the library stepper; 0 is "Any" (as many seats in a row as you like), + from Any goes to 1 */}
          <NumberStepper size="lg" aria-label="Tickets" value={p.anyQty ? 0 : p.party} minValue={p.setAnyQty ? 0 : 1} maxValue={p.maxSeats}
            onChange={(v) => { if (v === 0) p.setAnyQty?.(true); else { if (p.anyQty) p.setAnyQty?.(false); p.setParty(v); } }}>
            <NumberStepperGroup>
              <NumberStepperDecrementButton aria-label={p.party <= 1 && p.setAnyQty ? "Any number of tickets" : "One ticket fewer"} />
              <NumberStepperValue className="min-w-11">{({ value }) => (value === 0 ? "Any" : value)}</NumberStepperValue>
              <NumberStepperIncrementButton aria-label="One ticket more" />
            </NumberStepperGroup>
          </NumberStepper>
        </div>
      </div> : null}
      {p.max > p.min && show("price") ? (
        <div className="grid scroll-mt-3 gap-1" role="group" aria-label={p.priceLabel} data-focus="price">
          <b className="mb-3 text-base font-semibold">Price</b>
          <Histogram prices={p.prices} min={p.min} max={p.max} lo={shown[0]} hi={shown[1]} inset={inline} />
          {/* the spring range slider (components/ui/range-slider): two thumbs, the values in bubbles that melt into one when the thumbs meet. Moving a thumb only moves the slider and the bars here; the list and the map
              follow when the thumb pauses or lifts, since every change re-sorts hundreds of listings. As a page in the drawer it stays inside the page's own padding; in a popover it is as wide as the bars. */}
          <RangeSlider className={inline ? "" : "-mx-3.5 w-[calc(100%+28px)]"} min={p.min} max={p.max} step={1} value={shown} onValueChange={slide} format={dollars} labels={[`${p.priceLabel}, lowest`, `${p.priceLabel}, highest`]} />
        </div>
      ) : null}
      {show("kind") ? <div data-focus="kind" className="scroll-mt-3"><KindPicker kinds={p.kinds} setKinds={p.setKinds} options={p.kindOptions} /></div> : null}
      {p.hasAccess && show("access") ? (
        <ToggleGroup type="multiple" detached size="md" value={p.access ? ["wheelchair"] : []} onValueChange={(v) => p.setAccess(v.includes("wheelchair"))}>
          <ToggleGroupItem value="wheelchair"><Wheelchair weight="bold" aria-hidden />Wheelchair spaces only</ToggleGroupItem>
        </ToggleGroup>
      ) : null}
      {/* Show is the team's button: the primary button's accent token points at the team colour here, with the team's own ink (the component is untouched) */}
      {inline || only ? null : <div className="flex items-center justify-between gap-3 border-t border-current/10 pt-3 [--h-accent:var(--t,var(--green))] [--color-h-accent:var(--t,var(--green))] [--h-accent-hover:color-mix(in_oklab,var(--t,var(--green))_88%,#000)] [--color-h-accent-hover:color-mix(in_oklab,var(--t,var(--green))_88%,#000)] [--h-accent-foreground:var(--on-t,#fff)] [--color-h-accent-foreground:var(--on-t,#fff)]">
        <Button variant="ghost" size="md" disabled={!active} onClick={p.onClear}>Clear all</Button>
        <Button variant="primary" size="md" onClick={close} aria-live="polite">{p.count === 0 ? "Nothing fits" : p.count === 1 ? "Show 1 place" : `Show ${p.count} places`}</Button>
      </div>}
    </div>
  );
}

export type FilterRailProps = {
  ready: boolean;
  /** the offers have their own row over the map (OfferStubs): no seat-type chip here, and the offer picked there is not counted as a filter */
  offerRow?: boolean;
  party: number; setParty: (v: number) => void; maxSeats: number;
  /** Any number of tickets: rows with open seats, and as many seats of one row as the buyer likes, together or not */
  anyQty?: boolean; setAnyQty?: (v: boolean) => void; anyFrom?: number | null;
  /** for each party size: the cheapest seat price that fits it together (null when no row holds that many) and how many places there are */
  partyOptions: { n: number; from: number | null; count: number }[];
  /** how many places the filters leave right now */
  count: number;
  /** every price on offer, for the histogram over the slider */
  prices: number[];
  min: number; max: number; value: [number, number]; setValue: (v: [number, number]) => void; priceLabel: string;
  kinds: SeatKind[]; setKinds: (v: SeatKind[]) => void; kindOptions: SeatKindInfo[];
  hasAccess: boolean; access: boolean; setAccess: (v: boolean) => void;
  onFind: () => void;
  onClear: () => void;
  /** a phone: a chip opens the filter page inside the drawer (at that filter) instead of a popover */
  onOpen?: (focus: FilterFocus) => void;
};

/** how many filters are narrowing the list (a price range, seat types, wheelchair spaces, any number of tickets): the count on the Filters button */
export function appliedFilters(p: FilterRailProps) {
  const anyPrice = p.value[0] <= p.min && p.value[1] >= p.max;
  const ownKinds = p.offerRow ? p.kinds.filter((k) => !k.startsWith("offer:")) : p.kinds;
  return (anyPrice ? 0 : 1) + (ownKinds.length ? 1 : 0) + (p.access ? 1 : 0) + (p.anyQty ? 1 : 0);
}

export function FilterRail(p: FilterRailProps) {
  const [a, b] = p.value;
  const anyPrice = a <= p.min && b >= p.max;
  const kindLabel = p.kinds.length === 0 ? "Seat type" : p.kinds.length === 1 ? (p.kindOptions.find((k) => k.id === p.kinds[0])?.label ?? "1 type") : `${p.kinds.length} types`;
  const active = !anyPrice || p.kinds.length > 0 || p.access;
  const [open, setOpen] = useState<FilterFocus | null>(null);
  /* with the offer row over the map, the offer picked there is not one more filter here: the seat-type chip and its count leave the offers to that row */
  const ownKinds = p.offerRow ? p.kinds.filter((k) => !k.startsWith("offer:")) : p.kinds;
  const applied = (anyPrice ? 0 : 1) + (ownKinds.length ? 1 : 0) + (p.access ? 1 : 0) + (p.anyQty ? 1 : 0);
  /* every chip opens the same filter panel, at its own part: a page in the drawer on a phone (onOpen), a popover elsewhere */
  const opener = (focus: FilterFocus, trigger: ReactNode, width = "w-[min(380px,calc(100vw-24px))]") => p.onOpen
    ? <span onClick={() => p.onOpen?.(focus)} className="contents">{trigger}</span>
    : (
      <Popover open={open === focus} onOpenChange={(v) => setOpen(v ? focus : null)}>
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
        <PopoverContent side="bottom" align="start" sideOffset={10} className={`${width} max-h-[min(640px,calc(100dvh-160px))] overflow-y-auto`}
          /* a control inside can turn itself off as you use it (− at "Any"), which drops focus to the page; that is not leaving the popover, so only a click outside or Escape closes it */
          onFocusOutside={(e) => e.preventDefault()}>
          <FilterPanel p={p} focus={focus} close={() => setOpen(null)} />
        </PopoverContent>
      </Popover>
    );
  return (
    <ScrollShadow orientation="horizontal" hideScrollBar className="pointer-events-auto -mx-3 px-3 py-2 [--scroll-shadow-size:28px]">
      <motion.div className="flex w-max items-center gap-2" role="toolbar" aria-label="Seat filters" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}>
        {/* wheelchair spaces: a round icon button at the very front, whenever the venue has them (a toggle: on, the list shows only those) */}
        {p.hasAccess ? (
          <GlassChip active={p.access}>
            <Button variant="ghost" size="md" iconOnly className={CHIP_BTN} aria-pressed={p.access} aria-label="Wheelchair spaces only" title="Wheelchair spaces only" onClick={() => p.setAccess(!p.access)}>
              <Wheelchair weight="bold" className="size-4" aria-hidden />
            </Button>
          </GlassChip>
        ) : null}

        {/* a phone: the one button for every filter at once (it sits in the drawer's header while the drawer is low, and leads this row once it is up) */}
        {p.onOpen ? (
          <GlassChip active={applied > 0}>
            <Button variant="ghost" size="md" className={CHIP_BTN} disabled={!p.ready} onClick={() => p.onOpen?.("all")} aria-label={applied ? `All filters, ${applied} on` : "All filters"}>
              <SlidersHorizontal weight="bold" className="size-4" aria-hidden />Filters{applied ? <span className="tabular-nums opacity-70">{applied}</span> : null}
            </Button>
          </GlassChip>
        ) : null}

        <GlassChip active={p.anyQty}>
          {(() => {
            const chip = <Button variant="ghost" size="md" className={CHIP_BTN} disabled={!p.ready} aria-label={p.anyQty ? "Tickets: any number. Change" : `Tickets: ${p.party}. Change`}>
              <Ticket weight="bold" className="size-4" aria-hidden />{p.anyQty ? "Any tickets" : p.party === 1 ? "1 ticket" : `${p.party} tickets`}
            </Button>;
            /* a phone: the filter page in the drawer; wider screens: a short list to pick from (the library dropdown), each count with its "from" price; picking one closes it */
            if (p.onOpen) return <span onClick={() => p.onOpen?.("tickets")} className="contents">{chip}</span>;
            const top = p.maxSeats; // the event's limit from admin
            return (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>{chip}</DropdownMenuTrigger>
                <DropdownMenuContent align="start" sideOffset={10} className="min-w-[260px]">
                  <DropdownMenuRadioGroup value={p.anyQty ? "any" : String(p.party)} onValueChange={(v) => { if (v === "any") p.setAnyQty?.(true); else { if (p.anyQty) p.setAnyQty?.(false); p.setParty(Number(v)); } }}>
                    {Array.from({ length: top }, (_, k) => k + 1).map((n) => {
                      const o = p.partyOptions.find((x) => x.n === n);
                      return (
                        <DropdownMenuRadioItem key={n} value={String(n)} disabled={o?.from == null}>
                          <span className="flex flex-1 items-center justify-between gap-6">
                            <span className="text-[15px] font-medium">{n === 1 ? "1 ticket" : `${n} tickets`}</span>
                            <span className="text-[14px] font-medium tabular-nums text-h-foreground/70">{o?.from != null ? `from ${dollars(o.from)}` : "None together"}</span>
                          </span>
                        </DropdownMenuRadioItem>
                      );
                    })}
                    {p.setAnyQty ? (
                      <DropdownMenuRadioItem value="any">
                        <span className="flex flex-1 items-center justify-between gap-6">
                          <span className="text-[15px] font-medium">Any number</span>
                          <span className="text-[14px] font-medium tabular-nums text-h-foreground/70">{p.anyFrom != null ? `from ${dollars(p.anyFrom)}` : ""}</span>
                        </span>
                      </DropdownMenuRadioItem>
                    ) : null}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            );
          })()}
        </GlassChip>

        {p.anyQty ? null : (
          <GlassChip>
            <Button variant="ghost" size="md" className={CHIP_BTN} disabled={!p.ready} onClick={p.onFind} aria-label="Best seats together">
              <Sparkle weight="bold" className="size-4" aria-hidden />Best seats
            </Button>
          </GlassChip>
        )}

        <GlassChip active={!anyPrice}>
          {opener("price", <Button variant="ghost" size="md" className={CHIP_BTN} disabled={!p.ready || p.max <= p.min} aria-label={p.priceLabel}>
            <CurrencyDollar weight="bold" className="size-4" aria-hidden />{anyPrice ? "Any price" : `${dollars(a)} – ${dollars(b)}`}
          </Button>, "w-[340px]")}
        </GlassChip>

        {p.kindOptions.length > 1 && !p.offerRow ? (
          <GlassChip active={p.kinds.length > 0}>
            {opener("kind", <Button variant="ghost" size="md" className={CHIP_BTN} disabled={!p.ready} aria-label={`Seat type: ${kindLabel}`}>
              <Armchair weight="bold" className="size-4" aria-hidden />{kindLabel}
            </Button>, "w-[340px]")}
          </GlassChip>
        ) : null}





        {active ? (
          <GlassChip>
            <Button variant="ghost" size="md" className={CHIP_BTN} onClick={p.onClear} aria-label="Clear the price, seat type and wheelchair filters">
              <X weight="bold" className="size-4" aria-hidden />Clear
            </Button>
          </GlassChip>
        ) : null}
      </motion.div>
    </ScrollShadow>
  );
}
