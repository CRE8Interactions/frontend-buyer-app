"use client";

import { priceIncludes } from "@/lib/priceNote";
import { secCell, secName } from "@/lib/secName";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import FloatingCard from "./FloatingCard";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { offerTitle } from "@/app/map-studio/ui/SeasonSeatmap";
import { Check, Info, Lock, LockSimpleOpen, X } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import { FieldError } from "@/components/ui/field-error";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { NumberStepper, NumberStepperDecrementButton, NumberStepperGroup, NumberStepperIncrementButton, NumberStepperValue } from "@/components/ui/number-stepper";
import { formatOfferListPrice } from "@/lib/helpers";
import { FIELD_COPY } from "@/lib/fieldValidation";
import useSeatmapStore from "@/stores/seatmapStore";
import useFiltersStore from "@/stores/filtersStore";
import type { TicketGroup } from "@/stores/filtersStore";

export type SeatmapTooltipTarget =
  | { kind: "seat"; seatId: string; x: number; y: number; pinned?: boolean }
  | { kind: "section"; sectionId: string; x: number; y: number; pinned?: boolean }
  | null;

type Props = {
  target: SeatmapTooltipTarget;
  onClose: () => void;
  onPick?: (seatId: string) => void;
  onUnlock?: (offer: TicketGroup["offer"], code?: string) => void | Promise<string[]>;
  onUnlockApplied?: (names: string[]) => void;
  /** the card as frosted glass (the site's glass recipe) instead of the opaque overlay */
  glass?: boolean;
  /** the pictures of a section, drawn at the top of a card a click opened (the page supplies them: the venue's view from the seats and the section's place on the map) */
  pictures?: (section: string) => React.ReactNode;
  /** the seats a tap would pick together with this one (the page knows the party size): a hover card names them as a range */
  hoverGroup?: (seatId: string) => string[] | null;
  /** the address of the venue's view from a section: the picture at the top of a hover card, as in the map player (none: no picture) */
  viewSrc?: (section: string) => string | null;
};

/* The card that opens on a seat (or a general-admission section): a raised overlay with the place at the top (Sec, Row, Seat, as small labels over the values, in one row),
   the price in a quiet well under it, and one button. It uses the design tokens only, so it follows the theme, and it is lifted off the map by its shadow and a hairline ring
   instead of a border. The page can say what a price means (a game, times how many games) through the store's priceContext. */
const CARD_OPAQUE = "w-[264px] rounded-[22px] bg-h-overlay p-3.5 text-h-foreground [box-shadow:var(--ss-float,0_0_0_1px_color-mix(in_srgb,var(--h-foreground)_8%,transparent),0_24px_50px_-18px_color-mix(in_srgb,var(--shade)_60%,transparent))]";

function Cell({ label, value, grow }: { label: string; value: string; grow?: boolean }) {
  return (
    <div className={`min-w-0 ${grow ? "flex-1" : "shrink-0"}`}>
      <p className="text-xs font-semibold leading-none">{label}</p>
      <p className="mt-1.5 text-[17px] font-semibold leading-tight tracking-[-0.01em] tabular-nums [overflow-wrap:anywhere]">{value}</p>
    </div>
  );
}

/* The player's seat hover card, in this map: an optional notice badge (wheelchair space), the pass (a quiet panel with the brand's seat-dot motif fading out to the left;
   small muted labels over large numerals, hairlines between), then the price row. Tapping elsewhere or Escape closes it. */
function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-[16px] bg-[color-mix(in_oklab,#f5a524_18%,transparent)] px-3 py-2 text-sm font-medium text-[color-mix(in_oklab,#f5a524_70%,var(--h-foreground))]">
      <Info weight="bold" className="size-4 shrink-0" aria-hidden />{children}
    </div>
  );
}

function Pass({ cells, chips }: { cells: { label: string; value: string }[]; chips?: string[] }) {
  return (
    <div className="relative isolate overflow-hidden rounded-[18px] bg-[color-mix(in_oklab,var(--h-foreground)_4%,var(--h-overlay))] px-3.5 pb-3.5 pt-3">
      <span aria-hidden className="pointer-events-none absolute inset-0 -z-10 [background-image:radial-gradient(circle,color-mix(in_srgb,currentColor_14%,transparent)_1.4px,transparent_1.8px)] [background-size:12px_12px] [background-position:6px_6px] [mask-image:linear-gradient(to_left,#000_0%,transparent_62%)]" />
      {chips && chips.length ? (
        <div className="mb-3 flex flex-wrap gap-2">
          {chips.map((c) => (
            <span key={c} className="inline-flex h-8 max-w-full items-center gap-2 rounded-full bg-[color-mix(in_oklab,var(--h-foreground)_8%,transparent)] px-3.5 text-sm font-medium shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--h-foreground)_8%,transparent)]">
              <i aria-hidden className="size-2 shrink-0 rounded-full bg-current" /><span className="truncate">{c}</span>
            </span>
          ))}
        </div>
      ) : null}
      <div className={`grid ${cells.length === 1 ? "grid-cols-1" : "grid-cols-3"}`}>
        {cells.map((c, i) => (
          <div key={c.label} className={`grid min-w-0 gap-0.5 ${i === 0 ? "justify-items-start" : i === cells.length - 1 ? "justify-items-end border-l border-foreground/10 pl-3" : "justify-items-center border-l border-foreground/10 px-3"}`}>
            <small className="text-[13px] font-medium leading-4 text-h-foreground/75 [overflow-wrap:anywhere]">{c.label}</small>
            <b className={`max-w-full ${c.value.length <= 9 ? "whitespace-nowrap" : ""} font-medium tracking-[-0.02em] tabular-nums [overflow-wrap:anywhere] ${c.value.length > 14 ? "text-[15px] leading-5" : c.value.length > 7 ? "text-[18px] leading-6" : "text-[22px] leading-7"}`}>{c.value}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

const SEAT_UNLOCK_GREEN = {
  "--h-success": "#97DD62",
  "--h-success-foreground": "var(--navy, #051b35)",
  "--h-success-soft": "color-mix(in oklab, #97DD62 14%, transparent)",
  "--h-success-soft-foreground": "color-mix(in oklab, #97DD62 80%, var(--h-foreground) 30%)",
} as React.CSSProperties;

type AccessCodeIssue = null | "required" | "rejected";
const ACCESS_CODE_REJECTED =
  "That code didn't open anything. Check it and try again.";
const ACCESS_CODE_REQUIRED = FIELD_COPY.accessCodeRequired;

/* the player's locked offer: matches the Unlock dialog — checking, wrong, then success with valid input and Unlocked button */
function LockedOffer({ offerName, onUnlock, onApplied }: { offerName?: string; onUnlock: (code: string) => Promise<string[]>; onApplied?: (names: string[]) => void }) {
  const still = useReducedMotion() ?? false;
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<AccessCodeIssue>(null);
  const [opened, setOpened] = useState<string[] | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const pendingOpened = useRef<string[] | null>(null);
  const finishOnce = useRef(false);
  const focusCode = () => window.setTimeout(() => field.current?.focus({ preventScroll: true }), 0);
  useLayoutEffect(() => {
    if (opened) return;
    focusCode();
  }, [opened]);
  const finishUnlock = useCallback(() => {
    const names = pendingOpened.current;
    if (!names || finishOnce.current) return;
    finishOnce.current = true;
    pendingOpened.current = null;
    onApplied?.(names);
    setOpened(null);
    setCode("");
    setIssue(null);
    setBusy(false);
  }, [onApplied]);
  useEffect(() => {
    if (!opened?.length || !pendingOpened.current) return;
    const delay = still ? 0 : 280;
    const id = window.setTimeout(finishUnlock, delay);
    return () => window.clearTimeout(id);
  }, [opened, still, finishUnlock]);
  const submit = async () => {
    if (busy) return;
    if (opened && pendingOpened.current) { finishUnlock(); return; }
    const raw = code.trim();
    if (!raw) {
      setIssue("required");
      field.current?.focus();
      return;
    }
    setBusy(true);
    setIssue(null);
    finishOnce.current = false;
    const names = await onUnlock(raw).catch(() => [] as string[]);
    setBusy(false);
    if (names.length) {
      try { navigator.vibrate?.(14); } catch { /* no vibrator */ }
      pendingOpened.current = names;
      setOpened(names);
    } else {
      try { navigator.vibrate?.(30); } catch { /* no vibrator */ }
      setIssue("rejected");
      field.current?.select();
    }
  };
  const success = !!opened;
  const state = success ? "open" : issue === "rejected" ? "wrong" : "shut";
  const pop = still ? { duration: 0 } : { type: "spring" as const, stiffness: 520, damping: 26 };
  return (
    <form
      className="grid w-full justify-items-stretch gap-1.5 px-2 pb-1 pt-3 text-center"
      style={SEAT_UNLOCK_GREEN}
      onSubmit={(e) => { e.preventDefault(); void submit(); }}
    >
      <motion.span
        key={state}
        className="mx-auto grid size-10 place-items-center rounded-[14px] bg-h-default"
        initial={still ? false : { scale: 0.6, rotate: success ? -14 : 0 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={pop}
      >
        {success ? <LockSimpleOpen weight="bold" className="size-5" aria-hidden /> : <Lock weight="bold" className="size-5" aria-hidden />}
      </motion.span>
      <div className="grid gap-1">
        <b className="text-base font-medium leading-5">{success ? "Unlocked" : "Locked offer"}</b>
        <p className="text-sm leading-5 text-h-foreground/75 text-pretty">
          {success && opened?.[0]
            ? <>{offerTitle(opened[0])} is open now.</>
            : offerName
              ? <>Enter an access code for <span className="font-medium text-h-foreground">{offerName}</span> to reveal purchasing options.</>
              : "Enter an access code to reveal purchasing options."}
        </p>
      </div>
      <Input
        ref={field}
        size="lg"
        fullWidth
        value={code}
        disabled={success}
        onChange={(e) => { setCode(e.target.value.toUpperCase()); if (issue) setIssue(null); }}
        isInvalid={issue !== null}
        isLoading={busy}
        isValid={success}
        clearable={!busy && !success}
        onClear={() => { setIssue(null); focusCode(); }}
        aria-describedby="seat-offer-code-error"
        placeholder="Add access code"
        aria-label="Access code"
        autoComplete="one-time-code"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        className="font-medium tracking-[0.06em] placeholder:tracking-normal"
      />
      <FieldError id="seat-offer-code-error" isVisible={issue !== null} className="text-left">
        {issue === "required" ? ACCESS_CODE_REQUIRED : ACCESS_CODE_REJECTED}
      </FieldError>
      <Button type="submit" size="lg" className="mt-1.5 w-full" disabled={busy}>
        {busy ? "Checking…" : success ? <><LockSimpleOpen weight="bold" aria-hidden />Unlocked</> : "Unlock"}
      </Button>
    </form>
  );
}

/* the hover card of a locked offer: what it is, without the field (the field is for the click, which keeps the card open) */
function LockedPreview({ offerName }: { offerName?: string }) {
  return (
    <div className="flex items-center gap-3 px-3.5 pb-1 pt-1">
      <span className="grid size-8 shrink-0 place-items-center rounded-[11px] bg-h-default"><Lock weight="bold" className="size-4" aria-hidden /></span>
      <span className="grid min-w-0 gap-0.5">
        <b className="text-sm font-medium leading-4">Locked offer</b>
        <span className="truncate text-xs leading-4 text-h-foreground/75">{offerName ? `${offerName} needs an access code` : "Needs an access code"}</span>
      </span>
    </div>
  );
}

function PriceRow({ price, offer, count, unit, label }: { price: number; offer: TicketGroup["offer"]; count: number; unit?: string; /** a group of seats under the pointer: how many, in full ink, on the same line as the price */ label?: string }) {
  const amount = (
    <strong className="whitespace-nowrap text-lg font-medium leading-7 tracking-[-0.02em] tabular-nums">{formatOfferListPrice(price, offer)}{unit ? <span className="ml-1.5 text-xs font-medium text-h-foreground/75">{unit}</span> : null}</strong>
  );
  if (label && count <= 1) return (
    <div className="flex items-center justify-between gap-3 px-3.5 pb-1 pt-1">
      <span className="inline-flex min-w-0 items-center gap-2 text-[15px] font-semibold leading-6"><i className="size-2 shrink-0 rounded-full bg-[#97dd62]" /><span className="truncate">{label}</span></span>
      <span className="flex items-baseline gap-1.5 whitespace-nowrap">{amount}<span className="text-xs font-medium text-h-foreground/70">each</span></span>
    </div>
  );
  /* one offer is a fixed price: just the price. "From" only where there are several offers and it is the lowest. */
  return count > 1 ? (
    <div className="flex items-center justify-between gap-3 px-3.5 pb-1 pt-1">
      <span className="inline-flex items-center gap-2 text-sm font-medium text-h-foreground/80"><i className="size-2 rounded-full bg-[#97dd62]" />{`${count} offers from`}</span>
      {amount}
    </div>
  ) : (
    <div className="flex items-center gap-2 px-3.5 pb-1 pt-1"><i className="size-2 shrink-0 rounded-full bg-[#97dd62]" />{amount}</div>
  );
}

/* the hover card's picture, as the map player draws it: a 16:9 rounded frame with the view from the section; it appears only once it has loaded (no empty frame) */
function HoverView({ src }: { src: string }) {
  const [ok, setOk] = useState(false);
  const [bad, setBad] = useState(false);
  if (bad) return null;
  return (
    <div aria-hidden className={`relative aspect-video overflow-hidden rounded-[20px] bg-h-default ${ok ? "" : "hidden"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={(el) => { if (el?.complete && el.naturalWidth) setOk(true); }} src={src} alt="" decoding="async" onLoad={() => setOk(true)} onError={() => setBad(true)} className="size-full object-cover" />
    </div>
  );
}

function Close({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 -mt-1 grid size-7 shrink-0 place-items-center rounded-full text-h-muted outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-h-focus [@media(hover:hover)]:hover:bg-h-default [@media(hover:hover)]:hover:text-h-foreground">
      <X weight="bold" className="size-3.5" aria-hidden />
    </button>
  );
}

const cardVariants: Variants = { hidden: { opacity: 0, scale: 0.92, y: 6 }, show: { opacity: 1, scale: 1, y: 0, transition: { type: "spring", stiffness: 520, damping: 34, staggerChildren: 0.04, delayChildren: 0.05 } } };
const partVariants: Variants = { hidden: { opacity: 0, y: 5 }, show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 420, damping: 32 } } };

/* the glass card (the player's seat hover card): 26px corners, 8px padding, 6px between its parts; it opens from the tap point on a short spring */
function HoverCard({ style, children, wide }: { style: React.CSSProperties; children: React.ReactNode; wide?: boolean }) {
  const still = useReducedMotion();
  return (
    <motion.div
      style={{ ...style, transformOrigin: "0% 50%" }}
      className={`grid ${wide ? "w-[min(360px,calc(100vw-24px))]" : "w-[264px]"} grid-cols-[minmax(0,1fr)] gap-1.5 rounded-[26px] glass glass-panel p-2 text-h-foreground [--glass-fill-panel:color-mix(in_oklab,var(--h-overlay)_96%,transparent)] [--glass-shadow:0_2px_6px_color-mix(in_srgb,var(--shade,#000)_14%,transparent),0_20px_44px_-10px_color-mix(in_srgb,var(--shade,#000)_34%,transparent)]`}
      onClick={(e) => e.stopPropagation()}
      initial={still ? false : "hidden"}
      animate="show"
      variants={still ? undefined : cardVariants}
    >
      {React.Children.toArray(children).map((c, i) => (
        <motion.div key={i} variants={still ? undefined : partVariants} className="grid grid-cols-[minmax(0,1fr)] gap-1.5 empty:hidden [&>*]:mt-0">{c}</motion.div>
      ))}
    </motion.div>
  );
}

/* the card goes by the pointer on whichever side has the most room and is always fully on screen (see FloatingCard) */
const Floating = FloatingCard;

export default function SeatmapTooltip({ target, onClose, onPick, onUnlock, onUnlockApplied, glass, pictures, hoverGroup, viewSrc }: Props) {
  const CARD = glass ? "w-[264px] rounded-[22px] glass glass-panel p-3.5 text-h-foreground" : CARD_OPAQUE;
  const data = useSeatmapStore((s) => s.data);
  const seatLookupTable = useSeatmapStore((s) => s.seatLookupTable);
  const seatOffersLookupTable = useSeatmapStore((s) => s.seatOffersLookupTable);
  const sectionLookupTable = useSeatmapStore((s) => s.sectionLookupTable);
  const selectSpecificSeat = useSeatmapStore((s) => s.selectSpecificSeat);
  const selectSeatedOffers = useSeatmapStore((s) => s.selectSeatedOffers);
  const unselectSeat = useSeatmapStore((s) => s.unselectSeat);
  const selectGASeats = useSeatmapStore((s) => s.selectGASeats);
  const selectedFromMap = useSeatmapStore((s) => s.selectedFromMap);
  const { unit, multiplier } = useSeatmapStore((s) => s.priceContext);

  const [gaQty, setGaQty] = useState(2);
  const [offerQtys, setOfferQtys] = useState<Record<string, number>>({});
  /* the offer picked in the radio list, per seat (the first one until the buyer chooses) */
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const included = useFiltersStore((s) => priceIncludes(s.event as Parameters<typeof priceIncludes>[0]));

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [target, onClose]);

  const seat = target?.kind === "seat" ? data?.seats?.[target.seatId] : null;
  const seatOffers =
    target?.kind === "seat"
      ? seatOffersLookupTable[target.seatId] ||
        (seatLookupTable[target.seatId]
          ? [seatLookupTable[target.seatId]]
          : [])
      : [];
  const sectionGroups =
    target?.kind === "section"
      ? sectionLookupTable[target.sectionId] || []
      : [];

  const sectionMeta = useMemo(() => {
    if (target?.kind !== "section") return null;
    return data?.sections?.[target.sectionId] || null;
  }, [data?.sections, target]);

  if (!target) return null;

  const style: React.CSSProperties = {};

  /* the price well: the price on the left, and what it comes to on the right when a page says a price repeats */
  const priceWell = (price: number, offer: TicketGroup["offer"], extra?: React.ReactNode) => {
    const shown = formatOfferListPrice(price, offer);
    return (
      <div className="mt-3 flex items-end justify-between gap-3 rounded-[16px] bg-h-default px-3 py-2.5">
        <span className="grid leading-none">
          <b className="text-2xl font-semibold tracking-[-0.03em] tabular-nums">{shown}</b>
          {unit && <span className="mt-1.5 text-xs font-medium">{unit}</span>}
        </span>
        {multiplier > 1 && price > 0 && (
          <span className="grid justify-items-end leading-none">
            <b className="text-[15px] font-semibold tabular-nums">{`$${(price * multiplier).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`}</b>
            <span className="mt-1.5 text-xs font-medium">{multiplier} games</span>
          </span>
        )}
        {extra}
      </div>
    );
  };

  if (target.kind === "seat") {
    const primary = seatOffers[0];
    const locked = Boolean(
      primary?.offer?.accessCode && !primary?.offer?.unlocked,
    );
    const alreadySelected = selectedFromMap.some(
      (g) => g.seatId === target.seatId,
    );
    const offerName = primary?.package?.name || primary?.offer?.name;

    const accessible = Boolean(seat?.accessible || primary?.accessible);
    /* hovering a group: the card names all its seats ("12–21") and says how many, small; a click or a single seat shows the one seat */
    const group = glass && !target.pinned && hoverGroup ? hoverGroup(target.seatId) : null;
    const nums = group && group.length > 1 ? group.map((id) => data?.seats?.[id]?.seatNumber).filter((n) => n != null).map(String) : [];
    const asNum = nums.map(Number);
    const range = nums.length > 1 ? (asNum.every((n) => Number.isFinite(n)) ? `${Math.min(...asNum)}–${Math.max(...asNum)}` : `${nums[0]}–${nums[nums.length - 1]}`) : null;
    const seatHeader = glass ? (
      <>
        {accessible ? <Notice>Wheelchair space</Notice> : null}
        <Pass
          chips={seatOffers.length > 1 ? undefined : offerName && offerName !== "Standard" && offerName !== "Standard Admission" ? [offerName] : undefined}
          cells={[
            secCell(String(primary?.sectionName || primary?.sectionNumber || "—")),
            { label: "Row", value: String(primary?.rowName || primary?.rowNumber || "—") },
            { label: range ? "Seats" : "Seat", value: range ?? String(seat?.seatNumber ?? "—") },
          ]} />
      </>
    ) : (
      <div className="flex items-start gap-5">
        <Cell {...secCell(String(primary?.sectionName || primary?.sectionNumber || "—"))} />
        <Cell label="Row" value={String(primary?.rowName || primary?.rowNumber || "—")} />
        <Cell label="Seat" value={String(seat?.seatNumber ?? "—")} grow />
        <Close onClose={onClose} />
      </div>
    );
    const seatBody = (
      <>

        {locked ? (
          glass ? (
            target.pinned ? (
              <LockedOffer
                offerName={primary?.offer?.name}
                onUnlock={async (c) => {
                  const names = await onUnlock?.(primary?.offer, c);
                  return names ?? [];
                }}
                onApplied={onUnlockApplied}
              />
            ) : (
              <LockedPreview offerName={primary?.offer?.name} />
            )
          ) : (
            <>
              <p className="mt-3 text-sm">
                Needs an access code for <b className="font-semibold text-h-foreground">{primary?.offer?.name}</b>.
              </p>
              <Button className="mt-3 w-full" onClick={() => { onClose(); onUnlock?.(primary?.offer); }}>Enter access code</Button>
            </>
          )
        ) : seatOffers.length > 1 && glass && !target.pinned ? (
          /* hovering: what the seat is and what it starts at; the choice itself belongs to the click */
          <PriceRow price={Math.min(...seatOffers.map((o) => o.price ?? 0))} offer={primary?.offer} count={seatOffers.length} unit={unit} />
        ) : seatOffers.length > 1 && glass ? (
          /* the ticket types of the seat card in the map player: a row each (radio, name, price), 52px high; a tap picks the seat at that type, a tap on the chosen one takes it off. There is no button: the row is the choice. */
          (() => {
            const keyOf = (o: TicketGroup) => String(o.offer?.id ?? o.id);
            const mine = selectedFromMap.find((g) => g.seatId === target.seatId);
            const chosenKey = mine ? keyOf(mine) : null;
            return (
              <div className="grid grid-cols-[minmax(0,1fr)] gap-2" role="group" aria-label="Choose a ticket type">
                {seatOffers.map((o) => {
                  const on = keyOf(o) === chosenKey;
                  return (
                    <button key={keyOf(o)} type="button" aria-pressed={on}
                      onClick={() => { if (on && mine) unselectSeat(target.seatId, mine as never); else { selectSeatedOffers(target.seatId, [{ ...o, quantity: 1 }]); onPick?.(target.seatId); onClose(); } }}
                      className={`grid min-h-[52px] grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-2xl px-4 py-3.5 text-left outline-none transition-[background-color,box-shadow,scale] duration-150 [transition-timing-function:var(--e-out)] active:scale-[0.985] focus-visible:shadow-[0_0_0_2px_var(--h-focus)] ${on ? "bg-[color-mix(in_oklab,var(--h-accent)_16%,transparent)] shadow-[inset_0_0_0_2px_var(--h-accent)]" : "bg-[color-mix(in_oklab,var(--h-foreground)_4%,transparent)] [@media(hover:hover)]:hover:bg-[color-mix(in_oklab,var(--h-foreground)_7%,transparent)]"}`}>
                      <i aria-hidden className={`relative size-5 rounded-full transition-[background-color,box-shadow] duration-150 ${on ? "bg-h-accent after:absolute after:inset-[6px] after:rounded-full after:bg-h-accent-foreground" : "bg-h-field-background shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--h-foreground)_28%,transparent)]"}`} />
                      <span className="min-w-0 text-[15px] font-medium leading-5 [overflow-wrap:anywhere]">{o.offer?.name || "Offer"}</span>
                      <span className="text-[16px] font-semibold leading-6 tracking-[-0.015em] tabular-nums">{formatOfferListPrice(o.price ?? 0, o.offer)}</span>
                    </button>
                  );
                })}
                <p className="m-0 px-1.5 text-right text-[12px] leading-4 text-h-foreground/70">{included ? `Prices include ${included}` : "Fees and taxes are added at checkout"}</p>
              </div>
            );
          })()
        ) : seatOffers.length > 1 ? (

          <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
            {seatOffers.map((offer) => {
              const key = String(offer.offer?.id ?? offer.id);
              return (
                <div key={key} className="flex min-w-0 items-center justify-between gap-2.5 rounded-[16px] bg-[color-mix(in_oklab,var(--h-foreground)_4%,transparent)] p-2.5 pl-3">
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-semibold leading-[18px] text-balance break-words" title={offer.offer?.name || undefined}>{offer.offer?.name || "Offer"}</p>
                    <p className="mt-0.5 text-[13px] tabular-nums text-h-foreground/75">{formatOfferListPrice(offer.price ?? 0, offer.offer)}</p>
                  </div>
                  <NumberStepper className="shrink-0" size="sm" minValue={1} maxValue={4} value={offerQtys[key] || 1} onChange={(v) => setOfferQtys((c) => ({ ...c, [key]: v }))} aria-label={`How many, ${offer.offer?.name || "offer"}`}>
                    <NumberStepperGroup><NumberStepperDecrementButton /><NumberStepperValue /><NumberStepperIncrementButton /></NumberStepperGroup>
                  </NumberStepper>
                </div>
              );
            })}
            <Button disabled={alreadySelected} onClick={() => {
              const picks = seatOffers.map((offer) => { const key = String(offer.offer?.id ?? offer.id); return { ...offer, quantity: offerQtys[key] || 1 }; });
              selectSeatedOffers(target.seatId, picks);
              onClose();
            }}>{alreadySelected ? <><Check weight="bold" aria-hidden />Selected</> : "Add seats"}</Button>
          </div>
        ) : (
          <>
            {glass ? <PriceRow price={primary?.price ?? 0} offer={primary?.offer} count={seatOffers.length} unit={unit} label={group && group.length > 1 ? `${group.length} seats together` : undefined} /> : priceWell(primary?.price ?? 0, primary?.offer)}
            {!glass && offerName && offerName !== "Standard" && offerName !== "Standard Admission" && <div className="mt-2"><Badge variant="soft" color="default" size="md">{offerName}</Badge></div>}
            {/* one offer: the seat is chosen by tapping it, so there is nothing to add; the button is only for a choice between offers */}
            {glass ? null : (
              <Button className="mt-3 w-full" disabled={alreadySelected || !primary} onClick={() => { if (!primary) return; selectSpecificSeat(target.seatId, primary); onClose(); }}>
                {alreadySelected ? <><Check weight="bold" aria-hidden />Selected</> : "Select seat"}
              </Button>
            )}
          </>
        )}
      </>
    );
    return (
      <Floating x={target.x} y={target.y}>
        {glass ? (
          <HoverCard style={style} wide>{target.pinned && pictures && primary?.sectionName != null ? pictures(String(primary.sectionName || primary.sectionNumber)) : !target.pinned && viewSrc && primary?.sectionName != null && !locked && viewSrc(String(primary.sectionName || primary.sectionNumber)) ? <HoverView key={viewSrc(String(primary.sectionName || primary.sectionNumber))!} src={viewSrc(String(primary.sectionName || primary.sectionNumber))!} /> : null}{seatHeader}{seatBody}</HoverCard>
        ) : (
          <div style={style} className={CARD} onClick={(e) => e.stopPropagation()}>
            {seatHeader}
            {seatBody}
          </div>
        )}
      </Floating>
    );
  }

  // GA section tooltip
  const primary = sectionGroups[0];
  const packageLimits = primary?.package || primary?.offer;
  const minQty = Math.max(1, Number(packageLimits?.minQuantity) || 1);
  const packageMax = Number(packageLimits?.maxQuantity) || 12;
  const maxQty = Math.max(minQty, Math.min(primary?.availableCount || 8, packageMax, 12));
  const selectedGaQty = Math.min(Math.max(gaQty, minQty), maxQty);

  const gaHeader = glass ? (
    <Pass cells={[{ label: "General admission", value: secName(String(sectionMeta?.sectionNumber || primary?.sectionName || "Section")) }]} />
  ) : (
    <div className="flex items-start gap-5">
      <Cell label="General admission" value={secName(String(sectionMeta?.sectionNumber || primary?.sectionName || "Section"))} grow />
      <Close onClose={onClose} />
    </div>
  );
  const gaBody = (
    <>

      {sectionGroups.length === 0 || maxQty < minQty ? (
        <p className="mt-3 text-sm">No tickets available.</p>
      ) : (
        <>
          {glass ? <PriceRow price={primary?.price ?? 0} offer={primary?.offer} count={1} unit={unit} /> : priceWell(primary?.price ?? 0, primary?.offer)}
          <div className="mt-3 flex items-center justify-between gap-3 px-3.5 [&:first-child]:mt-0">
            <span className="text-sm font-medium">How many</span>
            <NumberStepper size="md" minValue={minQty} maxValue={maxQty} value={selectedGaQty} onChange={setGaQty} aria-label="How many tickets">
              <NumberStepperGroup><NumberStepperDecrementButton /><NumberStepperValue /><NumberStepperIncrementButton /></NumberStepperGroup>
            </NumberStepper>
          </div>
          <Button className="mt-3 w-full" onClick={() => { selectGASeats(sectionGroups.map((g) => ({ ...g, quantity: selectedGaQty }))); onClose(); }}>Add to selection</Button>
        </>
      )}
    </>
  );
  return (
    <Floating x={target.x} y={target.y}>
      {glass ? (
        <HoverCard style={style} wide={Boolean(target.pinned)}>{gaHeader}{gaBody}</HoverCard>
      ) : (
        <div style={style} className={CARD} onClick={(e) => e.stopPropagation()}>
          {gaHeader}
          {gaBody}
        </div>
      )}
    </Floating>
  );
}
