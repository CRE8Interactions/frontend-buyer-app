"use client";

import type { ReactNode } from "react";
import { Armchair, ArrowsClockwise, Check, Sparkle, Tag, Ticket, Wheelchair, X } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollShadow } from "@/components/ui/scroll-shadow";
import { Slider } from "@/components/ui/slider";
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
      <ToggleGroup type="multiple" detached tone="neutral" size="md" value={kinds} onValueChange={setKinds} className="flex-wrap">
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
        "has-[[data-state=open]]:[--glass-fill-float:color-mix(in_oklab,var(--h-foreground)_26%,transparent)] " +
        "data-[active=true]:[--glass-fill-float:color-mix(in_oklab,var(--t,var(--green))_46%,transparent)] " +
        "before:pointer-events-none before:absolute before:inset-0 before:rounded-full before:border-2 before:border-transparent before:transition-[border-color] before:duration-150 " +
        "data-[active=true]:before:border-[var(--t,var(--green))] has-[[data-state=open]]:before:border-h-foreground/60 active:scale-[0.97]"}>
      {children}
    </span>
  );
}
const CHIP_BTN = "shrink-0 gap-1.5 whitespace-nowrap rounded-full tabular-nums";

/** how the prices on offer are spread, so you can see where most of the seats are; the bars inside your range are tinted */
function Histogram({ prices, min, max, lo, hi }: { prices: number[]; min: number; max: number; lo: number; hi: number }) {
  const N = 24;
  const span = Math.max(1, max - min);
  const bins = Array.from({ length: N }, () => 0);
  for (const v of prices) bins[Math.min(N - 1, Math.floor(((v - min) / span) * N))]++;
  const top = Math.max(1, ...bins);
  return (
    <div className="mb-2 flex h-14 items-end gap-[3px] px-1" aria-hidden>
      {bins.map((c, i) => {
        const from = min + (i / N) * span, to = min + ((i + 1) / N) * span;
        const inside = to > lo && from < hi;
        return <i key={i} className={`flex-1 rounded-sm transition-colors duration-150 ${inside ? "bg-[var(--t,var(--green))]" : "bg-h-foreground/20"}`} style={{ height: `${Math.max(c ? 10 : 4, (c / top) * 100)}%` }} />;
      })}
    </div>
  );
}

export type FilterRailProps = {
  ready: boolean;
  party: number; setParty: (v: number) => void; maxSeats: number;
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
};

export function FilterRail(p: FilterRailProps) {
  const [a, b] = p.value;
  const anyPrice = a <= p.min && b >= p.max;
  const kindLabel = p.kinds.length === 0 ? "Seat type" : p.kinds.length === 1 ? (p.kindOptions.find((k) => k.id === p.kinds[0])?.label ?? "1 type") : `${p.kinds.length} types`;
  const active = !anyPrice || p.kinds.length > 0 || p.access;
  return (
    <ScrollShadow orientation="horizontal" hideScrollBar className="pointer-events-auto -mx-3 px-3 py-2 [--scroll-shadow-size:28px]">
      <div className="flex w-max items-center gap-2" role="toolbar" aria-label="Seat filters">
        <GlassChip>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="md" className={CHIP_BTN} disabled={!p.ready} aria-label={`Tickets: ${p.party}`}>
                <Ticket weight="bold" aria-hidden />{p.party === 1 ? "1 ticket" : `${p.party} tickets`}
              </Button>
            </PopoverTrigger>
            <PopoverContent side="bottom" align="start" sideOffset={10} className="grid w-[min(320px,calc(100vw-24px))] gap-1 p-2">
              <span className="grid gap-0.5 px-2 pb-1.5 pt-1 leading-tight"><b className="text-base font-semibold">How many tickets?</b><small className="text-sm opacity-70">You will be seated together</small></span>
              <div role="radiogroup" aria-label="Number of tickets" className="grid gap-0.5">
                {p.partyOptions.map((o) => {
                  const on = o.n === p.party;
                  return (
                    <button key={o.n} type="button" role="radio" aria-checked={on} onClick={() => p.setParty(o.n)}
                      className={`flex min-h-11 items-center gap-3 rounded-2xl px-3 text-left outline-none transition-[background-color,transform] duration-150 active:scale-[0.985] focus-visible:shadow-[0_0_0_2px_var(--h-focus)] ${on ? "bg-[color-mix(in_oklab,var(--t,var(--green))_18%,transparent)]" : "[@media(hover:hover)_and_(pointer:fine)]:hover:bg-h-foreground/8"} ${o.from == null && !on ? "opacity-55" : ""}`}>
                      <span className="grid size-5 shrink-0 place-items-center">{on ? <Check weight="bold" className="size-4" aria-hidden /> : null}</span>
                      <b className="text-base font-semibold tabular-nums">{o.n === 1 ? "1 ticket" : `${o.n} tickets`}</b>
                      <span className="ml-auto text-sm tabular-nums opacity-70">{o.from == null ? (o.n >= 3 ? "In two rows" : "Not together") : `From ${dollars(o.from)}`}</span>
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        </GlassChip>

        <GlassChip active={!anyPrice}>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="md" className={CHIP_BTN} disabled={!p.ready || p.max <= p.min} aria-label={p.priceLabel}>
                {anyPrice ? "Any price" : `${dollars(a)} – ${dollars(b)}`}
              </Button>
            </PopoverTrigger>
            <PopoverContent side="bottom" align="start" sideOffset={10} className="w-[min(340px,calc(100vw-24px))]">
              <Histogram prices={p.prices} min={p.min} max={p.max} lo={a} hi={b} />
              <Slider label={p.priceLabel} output={() => (anyPrice ? "Any" : `${dollars(a)} – ${dollars(b)}`)} min={p.min} max={p.max} step={1} value={[a, b]} onValueChange={(v) => p.setValue([v[0], v[v.length - 1]])} aria-label={`${p.priceLabel}, lowest and highest`} />
              <p className="m-0 mt-2 px-1 text-sm tabular-nums opacity-70" aria-live="polite">{p.count === 1 ? "1 place to sit" : `${p.count} places to sit`}</p>
            </PopoverContent>
          </Popover>
        </GlassChip>

        {p.kindOptions.length > 1 ? (
          <GlassChip active={p.kinds.length > 0}>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="md" className={CHIP_BTN} disabled={!p.ready} aria-label={`Seat type: ${kindLabel}`}>
                  <Armchair weight="bold" aria-hidden />{kindLabel}
                </Button>
              </PopoverTrigger>
              <PopoverContent side="bottom" align="start" sideOffset={10} className="w-[min(340px,calc(100vw-24px))]">
                <KindPicker kinds={p.kinds} setKinds={p.setKinds} options={p.kindOptions} />
              </PopoverContent>
            </Popover>
          </GlassChip>
        ) : null}

        {p.hasAccess ? (
          <GlassChip active={p.access}>
            <Button variant="ghost" size="md" className={CHIP_BTN} aria-pressed={p.access} aria-label="Wheelchair spaces only" onClick={() => p.setAccess(!p.access)}>
              <Wheelchair weight="bold" aria-hidden />Wheelchair
            </Button>
          </GlassChip>
        ) : null}

        <GlassChip>
          <Button variant="ghost" size="md" className={CHIP_BTN} disabled={!p.ready} onClick={p.onFind} aria-label="Best seats together">
            <Sparkle weight="bold" aria-hidden />Best seats
          </Button>
        </GlassChip>

        {active ? (
          <GlassChip>
            <Button variant="ghost" size="md" className={CHIP_BTN} onClick={p.onClear} aria-label="Clear the price, seat type and wheelchair filters">
              <X weight="bold" aria-hidden />Clear
            </Button>
          </GlassChip>
        ) : null}
      </div>
    </ScrollShadow>
  );
}
