"use client";

import { useEffect, useRef, useState } from "react";
import { secPair } from "@/lib/secName";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import NumberFlow from "@number-flow/react";
import { ArrowLeft, Lock } from "@phosphor-icons/react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import Button from "@/components/atoms/Button";
import { Alert, AlertContent, AlertDescription, AlertIndicator, AlertTitle } from "@/components/ui/alert";
import { sectionImageIdentifiers } from "@/lib/seatView";
import { ApplePayButton, LinkButton } from "./ExpressPay";
import { DECLINED_LAST4, DEMO_EMAIL, Note, Roll, cardMethod, clock, money, useScene, useSiteDark, type CheckoutProps } from "./Checkout";
import { EASE, Money } from "./SeasonMotion";
import SeatPeek from "./SeatPeek";
import { useSeatStill } from "@/lib/seat-still";
import StripeCard, { type CardApi } from "./StripeCard";
import TearToPay from "./TearToPay";
import GuestStep, { GuestSummary, Stepper, type GuestDetails } from "./GuestStep";

/* The checkout as a scene: the view from the seat is the whole page. The real photo fills the screen, dimmed, grey and a little soft, as if it were locked; the seat is
   the headline over it; a solid payment card sits on top. Each card field that comes out right brings the view a step into focus and into colour, so filling the form
   is unlocking the view; tearing the stub takes it all the way, for a beat ("That's your view."), before the confirmation. An order with no seat photo (a flex pack)
   gets the team colour instead, and the rest is the same. The two-panel look is still in Checkout.tsx; CheckoutSwitch.tsx picks. */

/** What the total is made of, small, under the total. Always open on a wide screen; on a phone it folds into the app's accordion ("Price breakdown"). */
function Breakdown({ rows }: { rows: { label: string; value: string; strike?: boolean }[] }) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 899px)");
    const sync = () => setNarrow(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const list = (
    <dl style={{ rowGap: 6 }} className="grid text-[13px] leading-snug text-white/80">
      {rows.map((r) => <div key={r.label} className="flex items-baseline justify-between gap-6"><dt className="text-white/65">{r.label}</dt><dd className={`tabular-nums ${r.strike ? "text-white/55 line-through" : ""}`}>{r.value}</dd></div>)}
    </dl>
  );
  return (
    <div style={{ maxWidth: narrow ? undefined : 340 }} className="mt-1 border-t border-dashed border-white/30 pt-3">
      {narrow ? (
        <Accordion type="single" collapsible className="[--hover-fill:transparent] [--open-fill:transparent]">
          <AccordionItem value="breakdown" className="rounded-none">
            {/* px-0 keeps the text on the column's left edge, like the lines above it */}
            <AccordionTrigger className="min-h-0 px-0 py-1 text-[13px] font-normal text-white/70">Price breakdown</AccordionTrigger>
            <AccordionContent className="px-0 pt-2 pb-1">{list}</AccordionContent>
          </AccordionItem>
        </Accordion>
      ) : list}
    </div>
  );
}

/** The countdown for this screen is a fuse: a line along the very top edge of the screen that drains with the hold (the way a story's progress bar does), and the time as plain
    text beside the Back button, with no pill around it. It is white on the team colour. In the last minute the fuse turns a light coral-red and breathes, and a small dot pulses by the
    time: the red is only a thin line and a dot, and a lighter red than the danger token, so it holds on a maroon backdrop where a red block (or the plain token) would not. The digits roll each second. */
function SceneClock({ left, span, low, expired }: { left: number; span: number; low: boolean; expired: boolean }) {
  const share = expired ? 0 : Math.max(0, Math.min(1, left / span));
  const t = Math.max(left, 0);
  const hot = low && !expired;
  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-30 h-1 bg-white/15">
        <div className={`h-full origin-left will-change-transform ${hot ? "bg-[color-mix(in_oklab,var(--h-danger)_62%,white)] cx-beat" : "bg-white/85"}`} style={{ transform: `scaleX(${share})`, transition: "transform 1s linear, background-color 0.3s" }} />
      </div>
      <div role="timer" aria-label={expired ? "The hold has ended" : `Your seats are held for ${clock(left)}`} className="flex h-10 items-center gap-2.5 text-white md:h-9">
        {hot ? <i aria-hidden className="size-2 rounded-full bg-[color-mix(in_oklab,var(--h-danger)_62%,white)] cx-halo" /> : null}
        <span aria-hidden className="flex items-baseline text-[17px] font-semibold leading-none tracking-[-0.01em] tabular-nums">
          <NumberFlow value={Math.floor(t / 60)} /><span>:</span><NumberFlow value={t % 60} format={{ minimumIntegerDigits: 2 }} />
        </span>
        <span aria-hidden className="text-[13px] font-medium text-white/70 max-sm:hidden">{expired ? "hold ended" : low ? "left to pay" : "seats held"}</span>
      </div>
    </>
  );
}

export default function CheckoutScene({ onBack, holdSeconds, onExpired, productTitle, productNote, logo, lines, total, onPaid, real }: CheckoutProps) {
  const still = !!useReducedMotion();
  const dark = useSiteDark();
  const [cardOk, setCardOk] = useState(false);
  const [steps, setSteps] = useState(0);
  const cardApi = useRef<CardApi | null>(null);
  const mounted = useRef(true);
  const [paying, setPaying] = useState(false);
  const [paid, setPaid] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [fresh, setFresh] = useState(0);
  const [apple, setApple] = useState(true);
  const [guest, setGuest] = useState<GuestDetails | null>(null);
  const [guestDraft, setGuestDraft] = useState<GuestDetails | null>(null); // what they typed, kept so Edit reopens the form filled in
  const needGuest = !!real?.guest && !guest;
  const [left, setLeft] = useState(() => {
    if (!holdSeconds) return null;
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") { const q = Number(new URLSearchParams(window.location.search).get("hold")); if (q > 0) return q; }
    return holdSeconds;
  });
  const [span] = useState(left);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notes = useRef<HTMLDivElement>(null);
  const tear = useRef<HTMLDivElement>(null);
  useScene();
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; if (timer.current) clearTimeout(timer.current); }; }, []);
  useEffect(() => {
    if (left === null || left <= 0) return;
    const id = setTimeout(() => setLeft((s) => (s === null ? s : s - 1)), 1000);
    return () => clearTimeout(id);
  }, [left]);
  const expired = left !== null && left <= 0;
  const low = left !== null && left > 0 && left <= 60;

  /* the view: the first seat that has a photo */
  const seatLines = lines.filter((l) => l.seat);
  const plainLines = lines.filter((l) => !l.seat);
  const lead = seatLines.find((l) => l.seat?.venueSlug) ?? seatLines[0];
  const photoId = lead?.seat?.venueSlug ? sectionImageIdentifiers(null, lead.seat.section).find((x) => /^[a-z0-9-]+$/.test(x)) : undefined;
  /* the page behind everything is the 3D view from the seat chosen (the picture the buyer saw on the seat page), else the venue's own photo of the section */
  const viewStill = useSeatStill(lead?.seat?.section ?? "", lead?.seat?.row ?? "", lead?.seat?.seats ?? "");
  const photo = viewStill ?? (lead?.seat?.venueSlug && photoId ? `/api/seat-view/?venue=${encodeURIComponent(lead.seat.venueSlug)}&section=${encodeURIComponent(photoId)}&type=seat-view&w=1400` : null);
  /* one place is the big hero. More than one is a list grouped by section: each section has its own photo tile, its letter, and its rows (so the photo always belongs to the
     section beside it, and a long order stays short) */
  const blocks: { section: string; venueSlug?: string; rows: { key: string; row: string; seats: string; count: number; amount: number; note: string }[] }[] = [];
  for (const l of seatLines) {
    const s = l.seat!;
    let b = blocks.find((x) => x.section === s.section);
    if (!b) { b = { section: s.section, venueSlug: s.venueSlug, rows: [] }; blocks.push(b); }
    b.rows.push({ key: l.key ?? l.title, row: s.row, seats: s.seats, count: s.count, amount: l.amount, note: l.note });
  }
  const seatCount = seatLines.reduce((n, l) => n + (l.seat?.count ?? 0), 0);
  const [photoOk, setPhotoOk] = useState(true);
  useEffect(() => { if (viewStill) setPhotoOk(true); }, [viewStill]);
  const [photoIn, setPhotoIn] = useState(false);
  const hasPhoto = !!photo && photoOk;

  /* the view comes into focus a quarter at a time as the card fields come out right, and all the way when the stub is torn */
  const level = paid ? 1 : Math.min(1, steps / 4);
  const g = 1 - level;
  const ease = "cubic-bezier(0.23, 1, 0.32, 1)";

  const finish = (method: string) => { setPaid(true); timer.current = setTimeout(() => onPaid({ method }), still ? 400 : 1600); };
  /** Asked when the stub starts to tear: the card form has to be complete first. If it is not, the form marks what is wrong (and the stub shakes). */
  const attempt = () => {
    if (paying || paid || expired) return false;
    if (!cardApi.current) { setPayError("The card form is not ready yet. Try again in a moment."); return false; }
    if (!cardOk) { cardApi.current.touch(); return false; }
    return true;
  };
  /** The stub has come away: Stripe checks the card and makes a test payment method (nothing is charged), then the view, or a problem and a fresh stub. */
  const torn = async () => {
    setPaying(true); setPayError(null);
    const t0 = performance.now();
    const res = await (cardApi.current ? cardApi.current.submit() : Promise.resolve({ ok: false as const, message: "The card form is not ready yet. Try again in a moment." }));
    const rest = Math.max(0, 1000 - (performance.now() - t0));
    await new Promise<void>((done) => { timer.current = setTimeout(done, rest); });
    if (!mounted.current) return;
    setPaying(false);
    const declined = !real && res.ok && res.last4 === DECLINED_LAST4;
    if (!res.ok || declined) {
      /* a test payment never charges, so it can say so; a real one says only what the payment said */
      setPayError(real ? (res.ok ? "The payment did not go through. Please try again." : res.message) : res.ok ? "Your card was declined. Nothing was charged. Check the number or try another card; a fresh stub is ready." : `${res.message} Nothing was charged; a fresh stub is ready.`);
      setFresh((n) => n + 1);
      requestAnimationFrame(() => notes.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    } else finish(cardMethod(res));
  };
  /** a wallet: no card to check, the payment goes straight through (a press while one is already going is ignored) */
  const wallet = (method: string) => { if (paying || paid || expired) return; setPaying(true); timer.current = setTimeout(() => { setPaying(false); finish(method); }, 900); };

  const gone = paid ? "pointer-events-none translate-y-3 opacity-0" : "opacity-100";

  return (
    <div role="region" aria-label="Checkout" className="fixed inset-0 z-40 overflow-y-auto overscroll-contain text-white">
      {/* the view, and the scrim that keeps the type readable on it */}
      <div aria-hidden className="fixed inset-0 overflow-hidden bg-[var(--t,var(--h-accent))]">
        {hasPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo}
            alt=""
            decoding="async"
            onLoad={() => setPhotoIn(true)}
            onError={() => setPhotoOk(false)}
            className="absolute inset-0 size-full object-cover"
            style={{
              opacity: photoIn ? 1 : 0,
              filter: `grayscale(${g}) brightness(${0.7 + 0.3 * level})`,
              transform: `scale(${1 + 0.07 * g})`,
              transition: still ? "none" : `filter 900ms ${ease}, transform 1400ms ${ease}, opacity 600ms ease-out`,
            }}
          />
        ) : null}
        {/* the team colour over the view (heavy while it is locked, lighter as it unlocks), and a soft shade under the type */}
        {hasPhoto ? <div className="absolute inset-0 bg-[var(--t,var(--h-accent))]" style={{ opacity: 0.82 - 0.4 * level, transition: still ? "none" : `opacity 900ms ${ease}` }} /> : null}
        <div className="absolute inset-0 bg-[linear-gradient(to_top,rgb(0_0_0/0.5),rgb(0_0_0/0)_55%,rgb(0_0_0/0.28))]" />
      </div>

      <div className="relative mx-auto grid min-h-full max-w-[1280px] grid-rows-[auto_minmax(0,1fr)] gap-3 p-3 md:p-5">
        <header className={`flex items-center justify-between gap-3 transition-[opacity,transform] duration-500 ${gone}`}>
          <Button variant="ghost" onClick={onBack} className="[--button-bg-hover:rgb(255_255_255/0.14)] [--button-fg:#fff]"><ArrowLeft weight="bold" aria-hidden />Back</Button>
          {left !== null && span !== null && <SceneClock left={left} span={span} low={low} expired={expired} />}
        </header>

        <style>{`/* tablets (768-899px): two columns are too tight for the seat block and the card, so it stacks like a phone until there is room */@media (min-width:768px) and (max-width:899px){.co-grid{grid-template-columns:minmax(0,1fr)!important;gap:1rem!important}.co-pay{align-self:stretch!important}}`}</style>
        <div className={`co-grid grid min-h-0 gap-4 transition-[opacity,transform] duration-500 md:grid-cols-[minmax(0,1fr)_minmax(0,440px)] md:gap-10 ${gone}`}>
          {/* the order, top to bottom: who it is for, then the seat (the one headline), the map, and the total, which is a step quieter. Left-aligned on one edge, and
              its last line shares a bottom edge with the payment card. */}
          <motion.section aria-label="Your order" className="flex min-h-[34svh] flex-col justify-between gap-8 md:min-h-0" initial={still ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }}>
            <div className="flex items-center gap-3 md:pt-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo} alt="" className="size-10 shrink-0 rounded-[12px] bg-white object-contain p-1.5" />
              <div className="min-w-0">
                <p className="text-base font-medium leading-tight tracking-[-0.01em]">{productTitle}</p>
                <p className="text-sm text-white/70">{productNote}</p>
              </div>
            </div>

            <div className="grid gap-8 md:gap-10">
              {seatLines.length === 1 && (
                <div className="grid gap-5">
                  {/* the photo tile above the seat: it opens the pictures (the view, then where the section is on the map) */}
                  {lead?.seat?.venueSlug ? <SeatPeek venueSlug={lead.seat.venueSlug} section={lead.seat.section} row={lead.seat.row} seats={lead.seat.seats} /> : null}
                  {seatLines.map((l, n) => {
                    const s = l.seat!;
                    const cells = ([secPair(s.section), ["Row", s.row], [s.count === 1 ? "Seat" : "Seats", s.seats]] as [string, string][]).filter(([, v]) => v); // general admission has no row or seats: only the section is shown
                    const chars = s.section.length + s.row.length + s.seats.length;
                    const size = chars <= 7 ? "text-[clamp(64px,9.5vw,140px)]" : chars <= 11 ? "text-[clamp(48px,6.6vw,96px)]" : "text-[clamp(34px,4.8vw,68px)]";
                    return (
                      <div key={l.key ?? l.title} className={`grid ${cells.length > 1 ? "grid-cols-[auto_auto_minmax(0,1fr)]" : "grid-cols-[minmax(0,1fr)]"} gap-x-6 sm:gap-x-10`}>
                        {cells.map(([label, value], i) => (
                          <div key={label} className="min-w-0">
                            <p className="text-sm font-medium leading-none text-white/70">{label}</p>
                            <p className={`mt-3 truncate ${size} font-medium leading-[0.9] tracking-[-0.055em] tabular-nums [text-shadow:0_2px_24px_rgb(0_0_0/0.35)]`}><Roll text={value} delay={0.3 + n * 0.1 + i * 0.1} still={still} /></p>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
              {seatLines.length > 1 && (
                <div className="grid gap-5 pb-6 md:max-h-[max(220px,calc(100svh-300px))] md:overflow-y-auto md:overscroll-contain md:pr-3 md:[-webkit-mask-image:linear-gradient(to_bottom,#000_calc(100%-28px),transparent)] md:[mask-image:linear-gradient(to_bottom,#000_calc(100%-28px),transparent)] md:[scrollbar-width:none]">
                  {blocks.map((b, n) => (
                    <div key={b.section} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4 sm:gap-5">
                      {b.venueSlug ? <SeatPeek compact venueSlug={b.venueSlug} section={b.section} row={b.rows.length === 1 ? b.rows[0].row : undefined} seats={b.rows.length === 1 ? b.rows[0].seats : undefined} /> : null}
                      <div className="min-w-0 [grid-column:2] max-sm:[&:only-child]:[grid-column:1]">
                        <p className="text-sm font-medium leading-none text-white/70">Section</p>
                        <p className={`mt-1.5 break-words ${b.section.length > 6 ? "text-[clamp(26px,2.8vw,38px)]" : "text-[clamp(38px,4.2vw,60px)]"} font-medium leading-[0.92] tracking-[-0.05em] [text-shadow:0_2px_24px_rgb(0_0_0/0.35)]`}><Roll text={b.section} delay={0.3 + n * 0.1} still={still} /></p>
                        <ul className="mt-2 grid gap-1">
                          {b.rows.map((r) => (
                            <li key={r.key} className="flex items-baseline justify-between gap-4 text-[clamp(18px,1.7vw,24px)] font-medium leading-snug tracking-[-0.02em]">
                              <span className="min-w-0">
                                <span className="break-words">{r.row || r.seats ? <>Row {r.row} <span className="text-white/60">·</span> {r.count === 1 ? "Seat" : "Seats"} {r.seats}</> : `${r.count} ${r.count === 1 ? "ticket" : "tickets"}`}</span>
                                {/* more than one seat in the row: the sum that makes its price */}
                                {r.count > 1 ? <span className="block text-sm font-normal text-white/60">{r.note}</span> : null}
                              </span>
                              <span className="shrink-0 text-sm font-normal tabular-nums text-white/70">{money(r.amount)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {plainLines.length > 0 && (
                <div className="grid gap-5">
                  {plainLines.map((l) => {
                    /* the name is the hero, so it steps down with the longest name (and with how many there are) and never overflows: a long offer name is a title, not a poster */
                    const n = Math.max(...plainLines.map((x) => x.title.length)) + (plainLines.length > 2 ? 12 : 0); // one size for every line, set by the longest name, so the list reads as a list
                    const size = n <= 22 ? "text-[clamp(44px,6.4vw,96px)]" : n <= 34 ? "text-[clamp(36px,4.8vw,68px)]" : n <= 50 ? "text-[clamp(28px,3.4vw,48px)]" : "text-[clamp(22px,2.5vw,34px)]";
                    return (
                    <div key={l.key ?? l.title} className="grid gap-2">
                      <span className={`[overflow-wrap:anywhere] ${size} font-medium leading-[0.98] tracking-[-0.045em] text-balance`}>{l.title}</span>
                      <span className="text-base text-white/75">{l.note}</span>
                    </div>
                    );
                  })}
                </div>
              )}

              <div className="grid gap-2.5">
                <p className="text-sm font-medium leading-none text-white/70">Total due</p>
                <Money value={total} className="text-[clamp(40px,4.4vw,64px)] font-medium leading-none tracking-[-0.045em] tabular-nums" />
                <p style={{ marginTop: -14 }} className="text-sm leading-snug text-white/70">{seatLines.length === 1 ? `${seatLines[0].note} · ` : seatLines.length > 1 ? `${seatCount} seats in ${blocks.length === 1 ? "one section" : `${blocks.length} sections`} · ` : ""}taxes and fees included</p>
                {real?.ledger?.length ? <Breakdown rows={real.ledger} /> : null}
              </div>
            </div>
          </motion.section>

          {/* the payment: one solid card over the view */}
          <motion.section aria-label="Payment" className="co-pay flex flex-col rounded-[28px] bg-h-surface p-5 text-h-foreground shadow-[0_28px_70px_-24px_rgb(0_0_0/0.55)] md:self-end md:p-6" initial={still ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.12, ease: EASE }}>
            {expired && (
              <Alert variant="danger" className="mb-4"><AlertIndicator /><AlertContent><AlertTitle>Your seats were released</AlertTitle><AlertDescription>The hold ran out before payment. Nothing was charged. Pick your seats again to start a new hold.</AlertDescription>
                <Button className="mt-2 w-max" onClick={() => (onExpired ?? onBack)()}>Pick seats again</Button></AlertContent></Alert>
            )}

            <AnimatePresence mode="wait" initial={false}>
              {needGuest ? (
                <motion.div key="guest" initial={still ? false : { opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0, filter: "blur(0px)" }} exit={still ? { opacity: 0 } : { opacity: 0, x: -24, filter: "blur(4px)" }} transition={{ duration: 0.24, ease: EASE }}>
                  <GuestStep
                    team={real?.guest?.team} signInHref={real!.guest!.signInHref} initial={guestDraft}
                    onSubmit={(d) => { setGuest(d); setGuestDraft(d); real?.guest?.onSubmit?.(d); }}
                  />
                </motion.div>
              ) : (
                <motion.div key="pay" initial={still ? false : { opacity: 0, x: 24, filter: "blur(4px)" }} animate={{ opacity: 1, x: 0, filter: "blur(0px)" }} exit={{ opacity: 0 }} transition={{ duration: 0.28, ease: EASE }}>
                  {real?.guest && <Stepper step={2} />}
                  <h1 className="pg-h1 !mb-5 !text-[clamp(26px,2.6vw,34px)]">Payment</h1>
                  {guest && <GuestSummary details={guest} onEdit={() => setGuest(null)} />}

            {/* the real form carries its own wallets (Apple Pay, Google Pay, Link) inside Stripe's element; the demo draws its own */}
            {!real && (
              <>
                <div className={`grid gap-2.5 ${apple ? "grid-cols-2" : "grid-cols-1"}`}>
                  <ApplePayButton dark={dark} onPress={() => wallet("Apple Pay")} onShown={setApple} />
                  <LinkButton total={money(total)} email={DEMO_EMAIL} onPaid={() => wallet("Link")} />
                </div>
                <div className="my-5 flex items-center gap-3 text-[13px] text-h-muted before:h-px before:flex-1 before:bg-h-separator after:h-px after:flex-1 after:bg-h-separator">Or pay by card</div>
              </>
            )}

            <div className="flex flex-col">
              {real
                ? real.form({ dark, apiRef: cardApi, onComplete: (done) => { setCardOk(done); if (done) setPayError(null); }, onProgress: setSteps })
                : <StripeCard amount={total} dark={dark} apiRef={cardApi} onComplete={(done) => { setCardOk(done); if (done) setPayError(null); }} onProgress={setSteps} />}
              {real?.extras ? <div className="mt-4 grid gap-4">{real.extras}</div> : null}
              <div ref={notes} className="mt-3 grid gap-2 empty:hidden">
                {low && !expired && <Note tone="danger">Under a minute left. Your seats are released when the clock runs out.</Note>}
                {payError && <Note tone="danger">{payError}</Note>}
              </div>
            </div>

            {/* On a phone the pay card stays at the bottom while the form scrolls under it. The strip behind it is the card's own colour, with no shadow edge (an edge made it read as a separate dark bar,
                 thicker still where the phone has a home bar), and the form fades into it instead of being cut off. */}
            <div ref={tear} className="mt-5 max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-5 max-md:bg-h-surface max-md:px-5 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:pt-3 max-md:before:pointer-events-none max-md:before:absolute max-md:before:inset-x-0 max-md:before:bottom-full max-md:before:h-8 max-md:before:bg-gradient-to-t max-md:before:from-h-surface max-md:before:to-transparent">
              <TearToPay
                icon={<Lock weight="bold" className="size-[18px]" aria-hidden />}
                label={`Pay ${money(total)}`}
                description="Tap here, or tear the stub"
                stubLabel="Tear"
                confirmedLabel="Paying…"
                confirmedDescription="One moment"
                onAttempt={attempt}
                onConfirm={torn}
                disabled={expired}
                resetToken={fresh}
              />
            </div>
            <p className="mt-4 text-pretty text-center text-xs leading-relaxed text-h-muted">By paying you agree to the Purchase Policy and Terms &amp; Conditions.{real || process.env.NEXT_PUBLIC_DEMO === "true" ? null : <><br /><span className="block opacity-80">Test mode, nothing is charged.</span><span className="block opacity-80 tabular-nums">4242 4242 4242 4242 pays · 4000 0000 0000 0002 declines</span></>}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>
        </div>
      </div>

      {/* the payoff: the view, all the way in focus, with one line over it, before the confirmation */}
      <div aria-live="polite" className={`pointer-events-none fixed inset-0 z-20 grid place-items-center p-6 text-center transition-opacity duration-700 ${paid ? "opacity-100" : "opacity-0"}`}>
        <p className="text-[clamp(44px,8vw,112px)] font-medium leading-[0.98] tracking-[-0.055em] text-balance [text-shadow:0_2px_40px_rgb(0_0_0/0.45)]">{paid ? (hasPhoto ? "That’s your view." : "You’re in.") : ""}</p>
      </div>
    </div>
  );
}
