"use client";

import { useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import NumberFlow from "@number-flow/react";
import { Minus, Plus } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import useFiltersStore from "@/stores/filtersStore";
import { priceIncludes } from "@/lib/priceNote";

/* "How many tickets?" as a row of seats you fill: the number is big in the middle with − and + beside it, and under it a short row of the venue's seats that light up in the
   team colour, joined by the same line the map draws between picked seats. Tap a seat, or drag along the row, to set the count. Under the row the price for that many side by
   side (always "from": seats and rows can cost more); the price a seat rolls to its new value when it changes. The button says how many places fit. */

type Option = { n: number; from: number | null; count: number };

const buzz = (ms = 6) => { try { navigator.vibrate?.(ms); } catch {} };

/* a stadium seat: a curved shell back with a soft highlight, armrests, a centre leg, and a seat pan that is folded up while the seat is empty and drops down when it is
   yours (with a small overshoot). Lit seats take the team colour and rise a touch. */
function StadiumSeat({ lit, i, still }: { lit: boolean; i: number; still: boolean }) {
  const back = lit ? "fill-[var(--t,var(--green))]" : "fill-[color-mix(in_oklab,var(--h-foreground)_14%,transparent)]";
  const arm = lit ? "fill-[color-mix(in_oklab,var(--t,var(--green))_58%,#000)]" : "fill-[color-mix(in_oklab,var(--h-foreground)_22%,transparent)]";
  const pan = lit ? "fill-[color-mix(in_oklab,var(--t,var(--green))_74%,#000)]" : "fill-[color-mix(in_oklab,var(--h-foreground)_26%,transparent)]";
  return (
    <motion.span aria-hidden className="relative block aspect-[40/46] w-[var(--seat)] shrink-0"
      initial={false} animate={{ y: lit ? -2 : 0 }} transition={still ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 22, delay: lit ? i * 0.015 : 0 }}>
      <svg viewBox="0 0 40 46" className="size-full overflow-visible" aria-hidden>
        {/* leg and foot */}
        <rect x="18.5" y="33" width="3" height="9" rx="1" className="fill-[color-mix(in_oklab,var(--h-foreground)_18%,transparent)]" />
        <rect x="13" y="41" width="14" height="3" rx="1.5" className="fill-[color-mix(in_oklab,var(--h-foreground)_14%,transparent)]" />
        {/* the shell back, a little wider at the top */}
        <path d="M8 4.6C8 2.6 9.6 1.5 11.6 1.3c5.5-.5 11.3-.5 16.8 0 2 .2 3.6 1.3 3.6 3.3l-1 18.6c-.1 2-1.5 3.1-3.5 3.1H12.5c-2 0-3.4-1.1-3.5-3.1z" className={`transition-[fill] duration-200 ${back}`} />
        <rect x="12" y="4" width="16" height="2.4" rx="1.2" className={`transition-opacity duration-200 ${lit ? "fill-white/35 opacity-100" : "fill-white/10 opacity-60"}`} />
        {/* armrests with their pads */}
        <rect x="2.5" y="20" width="4" height="15" rx="2" className={`transition-[fill] duration-200 ${arm}`} />
        <rect x="33.5" y="20" width="4" height="15" rx="2" className={`transition-[fill] duration-200 ${arm}`} />
        <rect x="1.5" y="18.5" width="6" height="3.2" rx="1.6" className={`transition-[fill] duration-200 ${arm}`} />
        <rect x="32.5" y="18.5" width="6" height="3.2" rx="1.6" className={`transition-[fill] duration-200 ${arm}`} />
        {/* the seat pan: folded up while empty, down when yours */}
        <rect x="6.5" y="25" width="27" height="10" rx="4.5"
          style={{ transformBox: "fill-box", transformOrigin: "50% 0%", transform: lit ? "scaleY(1)" : "scaleY(0.38)", transition: still ? "none" : `transform 260ms cubic-bezier(.34,1.56,.64,1) ${lit ? i * 15 : 0}ms, fill 200ms` }}
          className={pan} />
      </svg>
    </motion.span>
  );
}

export function PartyPrompt({ start, max, options, ready, onDone }: { start: number; max: number; options: Option[]; ready: boolean; onDone: (n: number) => void }) {
  const still = useReducedMotion() ?? false;
  /* the most an order can hold is set per event in admin (max) and the number goes that high; the row of seats shows at most 6 (most groups), one a ticket. Above 6 the
     six stay lit and the row goes on past them, fading out, with "+N" for the rest; the number above is the count itself */
  const top = Math.max(1, max);
  const seats = Math.min(top, 6);
  const litTo = (v: number) => Math.min(v, seats);
  const [n, setN] = useState(Math.min(Math.max(1, start), top));
  const included = useFiltersStore((st) => priceIncludes(st.event as Parameters<typeof priceIncludes>[0])); // "taxes and fees", "fees", "taxes" or "" for this event
  const set = (v: number) => { const c = Math.min(top, Math.max(1, v)); if (c !== n) { buzz(); setN(c); } };

  /* tap or drag along the row: the seat under the finger is the last one picked */
  const row = useRef<HTMLDivElement>(null);
  const press = useRef(false);
  const at = (x: number) => { const r = row.current?.getBoundingClientRect(); if (!r) return; set(Math.floor(Math.min(0.9999, Math.max(0, (x - r.left) / r.width)) * seats) + 1); };

  const o = options.find((x) => x.n === n);
  const from = o?.from ?? null;
  /* a count that starts lower per seat than this one, said in one line (the nearest such count) */

  return (
    <div className="grid gap-5">
      {/* 2026-12-04 right under the dialog's title: more than one ticket sit together (hidden, not removed, at one, so the dialog does not jump) */}
      <p className={`-mt-3 text-center text-[16px] font-medium leading-none text-h-foreground/70 ${n > 1 ? "" : "invisible"}`} aria-hidden={n > 1 ? undefined : true}>You&apos;re sitting together</p>
      {/* the number with − and + */}
      <div className="flex items-center justify-center gap-6">
        <Button variant="secondary" size="lg" iconOnly aria-label="One ticket fewer" disabled={n <= 1} onClick={() => set(n - 1)}><Minus weight="bold" aria-hidden /></Button>
        <div className="grid w-[5.5rem] justify-items-center leading-none" aria-live="polite">
          <b className="text-[64px] font-semibold leading-[0.95] tabular-nums tracking-[-0.05em]"><NumberFlow value={n} /></b>
          <span className="text-[14px] font-medium text-h-muted">{n === 1 ? "ticket" : "tickets"}</span>
        </div>
        <Button variant="secondary" size="lg" iconOnly aria-label="One ticket more" disabled={n >= top} onClick={() => set(n + 1)}><Plus weight="bold" aria-hidden /></Button>
      </div>

      {/* the row of seats on its floor, and past six the row going on, fading out, with how many more */}
      <div className="flex items-end justify-center gap-[3px] [--seat:36px] max-sm:[--seat:32px]">
        <div
          ref={row} role="slider" tabIndex={0} aria-label="Tickets" aria-valuemin={1} aria-valuemax={top} aria-valuenow={n} aria-valuetext={`${n} ${n === 1 ? "ticket" : "tickets"}`}
          onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); set(n + 1); } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); set(n - 1); } }}
          onPointerDown={(e) => { press.current = true; e.currentTarget.setPointerCapture(e.pointerId); at(e.clientX); }}
          onPointerMove={(e) => { if (press.current) at(e.clientX); }}
          onPointerUp={() => { press.current = false; }} onPointerCancel={() => { press.current = false; }}
          className="relative flex cursor-pointer touch-none select-none gap-[3px] rounded-[14px] px-1 pb-3 pt-2 outline-none focus-visible:shadow-[0_0_0_2px_var(--h-focus)]"
        >
          {Array.from({ length: seats }, (_, i) => <StadiumSeat key={i} lit={i < litTo(n)} i={i} still={still} />)}
          {/* the floor: lit in the team colour under the seats that are yours (the same colour that joins picked seats on the map) */}
          <span aria-hidden className={`pointer-events-none absolute bottom-1 left-1 h-[3px] overflow-hidden bg-h-foreground/10 ${top > seats ? "right-0 rounded-s-full" : "right-1 rounded-full"}`}>
            <motion.span className={`absolute inset-y-0 left-0 w-full origin-left bg-[var(--t,var(--green))] ${top > seats ? "rounded-s-full" : "rounded-full"}`}
              initial={false} animate={{ scaleX: litTo(n) / seats }} transition={still ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }} />
          </span>
        </div>
        {top > seats ? (
          /* the row goes on: two more seats, fading out to the right, lit once the count is past six; the count of the rest sits at the faded end. A tap adds one. */
          <button type="button" tabIndex={-1} aria-hidden onClick={() => set(Math.max(n + 1, seats + 1))} className="relative -ms-[4px] w-[calc(var(--seat)*2+17px)] shrink-0 cursor-pointer self-stretch outline-none">{/* pulled back over the row's own edge padding, so the space before the first faded seat is the same 3px as between all the others */}
            <span className="relative flex h-full items-end gap-[3px] pb-3 pt-2 [mask-image:linear-gradient(to_right,rgb(0_0_0/0.6),transparent_88%)]">
              {[0, 1].map((k) => <StadiumSeat key={k} lit={n > seats + k} i={seats + k} still={still} />)}{/* the 7th seat lights at 7, the 8th from 8 */}
            </span>
            {/* the floor runs on from the row's at full strength and fades out on its own, so there is no step where the two meet */}
            <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-1 h-[3px] bg-h-foreground/10 [mask-image:linear-gradient(to_right,#000,transparent_92%)]">
              <motion.span className="absolute inset-0 origin-left bg-[var(--t,var(--green))]" initial={false} animate={{ scaleX: n > seats + 1 ? 1 : n > seats ? 0.5 : 0 }} transition={still ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }} />
            </span>
            <motion.span className="pointer-events-none absolute right-0 top-[38%] -translate-y-1/2 whitespace-nowrap text-[17px] font-semibold tabular-nums tracking-[-0.02em] text-[var(--t-ui,var(--t,var(--green)))]"
              initial={false} animate={{ opacity: n > seats ? 1 : 0, x: n > seats ? 0 : -6 }} transition={still ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 32 }}>
              +<NumberFlow value={Math.max(1, n - seats)} />
            </motion.span>
          </button>
        ) : null}
      </div>

      {/* what that many costs together */}
      <div className="grid min-h-[48px] justify-items-center content-start gap-1.5 text-center" aria-live="polite">
        {!ready ? (
          <span className="h-4 w-40 animate-pulse rounded-full bg-h-default" />
        ) : from != null ? (
          <>
            {/* 2026-12-04 "From $33.64 for 2": the total leads (always "from", other rows can cost more). Small print: the sum with its unit, then what the price includes. The numbers roll when the count changes. */}
            <span className="flex items-baseline gap-1.5 leading-none text-h-foreground tabular-nums">
              <span className="text-[16px] font-medium">From</span>
              <b className="text-[22px] font-semibold tracking-[-0.03em]"><NumberFlow value={Math.round(from * n * 100) / 100} format={{ style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(from * n) ? 0 : 2 }} /></b>
              <span className="text-[16px] font-medium">for <NumberFlow value={n} /></span>
            </span>
            <span className="text-[14px] font-medium leading-snug text-h-foreground/70 tabular-nums">
              {n > 1 ? <><NumberFlow value={n} /> × <NumberFlow value={from} format={{ style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(from) ? 0 : 2 }} /> each</> : <NumberFlow value={from} format={{ style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(from) ? 0 : 2 }} />}
              {included ? ` · Incl. ${included.replace(" and ", " & ").replace(/\b\w/g, (c) => c.toUpperCase())}` : ""}
            </span>
          </>
        ) : (
          <span className="text-[15px] text-h-muted">No {n} seats side by side right now</span>
        )}
      </div>

      <Button size="lg" className="w-full" disabled={ready && !o?.count} onClick={() => onDone(n)}>
        {!ready ? "Show seats" : o?.count ? `See ${o.count} ${o.count === 1 ? "place" : "places"}` : `No ${n} together`}
      </Button>
    </div>
  );
}
