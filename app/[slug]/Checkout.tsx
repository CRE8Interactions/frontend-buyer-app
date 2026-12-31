"use client";

import type { GuestDetails, GuestFieldError } from "./GuestStep";
import Link from "next/link";
import { secPair } from "@/lib/secName";
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import NumberFlow from "@number-flow/react";
import { ArrowLeft, ArrowRight, Check, Lock } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import { Alert, AlertContent, AlertDescription, AlertIndicator, AlertTitle } from "@/components/ui/alert";
import { ApplePayButton, LinkButton } from "./ExpressPay";
import { EASE, Money, Words } from "./SeasonMotion";
import SeatPeek from "./SeatPeek";
import { useSiteDark } from "@/lib/site-dark";
import StripeCard, { type CardApi } from "./StripeCard";
import TearToPay from "./TearToPay";
import type {
  CheckoutHoldTimerCopy,
  CheckoutSceneExpiredCopy,
} from "@/lib/checkoutStartOver";
import type { FlexPackQuoteInput } from "@/lib/flexPackFees";

/* The checkout and the confirmation for season seats and flex packs. One screen, two panels: the order (bold, in the team colour: the seat as huge numerals, a photo of the
   view that opens a dialog with the pictures, the total) and the payment (the wallet buttons, a compact card form, and the pay button, which is a stub you tear off).
   The clock at the top is the hold (it turns amber for the last minute). The fields are real and validated; nothing is sent anywhere. The card
   4000 0000 0000 0002 is declined (a fresh stub is printed), so the failure path can be seen. If the order carries a hold (seats), it counts down, warns at one
   minute and releases the seats at zero. In development, ?hold=20 shortens it. */

import { money } from "@/lib/money";
export { money };
/** `seat` turns the line into a seat ticket, the same as beside the map */
export type Line = {
  title: string;
  note: string;
  amount: number;
  seat?: { section: string; row: string; seats: string; count: number; venueSlug?: string };
  key?: string;
  /** When there is no seat line, Total due can show `count × unit price` before "taxes and fees included". */
  unitCount?: number;
  unitLabels?: { one: string; other: string };
};
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Stripe test card 4000 0000 0000 0002 makes a payment method like any other and only fails when charged, so the demo reads its last four to show the declined path */
export const DECLINED_LAST4 = "0002";
export const DEMO_EMAIL = "jordan.reyes@gmail.com";

/** How a payment is said on the confirmation and the receipt: "Visa ending 4242", or just "Card" when the form did not say. */
export const cardMethod = (r: { brand?: string; last4?: string }) => {
  const b = r.brand && r.brand !== "unknown" ? (r.brand === "amex" ? "Amex" : r.brand.charAt(0).toUpperCase() + r.brand.slice(1)) : "";
  return r.last4 ? `${b || "Card"} ending ${r.last4}` : b || "Card";
};
/** What the demo checkout tells the page when it is paid: how, so the confirmation and its receipt can say so. */
export type Paid = { method: string };

/** Characters that roll up into place one after another, like a departure board. Rests at once under reduced motion. */
export function Roll({ text, delay = 0, still }: { text: string; delay?: number; still: boolean }) {
  return (
    <span className="inline-flex" aria-label={text}>
      {[...text].map((c, i) => (
        <span key={i} aria-hidden className="inline-block overflow-hidden pb-[0.1em] align-bottom">
          <motion.span className="inline-block" initial={still ? false : { y: "108%" }} animate={{ y: 0 }} transition={{ duration: 0.62, delay: delay + i * 0.05, ease: EASE }}>{c === " " ? "\u00a0" : c}</motion.span>
        </span>
      ))}
    </span>
  );
}

/** the site's light or dark (moved to lib so the shared Loader can use it) */
export { useSiteDark };

/** the screen takes the whole window, like the seat map: the site's bar is out of the way and the page behind does not scroll */
export function useScene() {
  useEffect(() => {
    document.documentElement.dataset.seasonScene = "1";
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { delete document.documentElement.dataset.seasonScene; document.body.style.overflow = prev; };
  }, []);
}

/** The hold, as a small ring that drains with the time (so it reads at a glance), digits that roll each second, and an amber state for the last minute. */
export function HoldTimer({ left, span, low, expired }: { left: number; span: number; low: boolean; expired: boolean }) {
  const r = 10;
  const c = 2 * Math.PI * r;
  const share = expired ? 0 : Math.max(0, Math.min(1, left / span));
  const t = Math.max(left, 0);
  const hot = low || expired;
  /* a clean white pill with a hairline ring; for the last minute the whole pill turns solid amber with dark type (amber type on grey does not read) */
  return (
    <div
      role="timer"
      aria-label={expired ? "The hold has ended" : `Your seats are held for ${clock(left)}`}
      className={`flex h-10 items-center gap-2.5 rounded-full pl-2.5 pr-4 transition-[background-color,color,box-shadow] duration-300 md:h-9 ${hot ? "bg-h-warning text-h-warning-foreground shadow-[0_6px_18px_-6px_color-mix(in_oklab,var(--h-warning)_70%,transparent)]" : "bg-h-surface text-h-foreground shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--h-foreground)_9%,transparent),0_1px_2px_color-mix(in_srgb,var(--shade)_8%,transparent)]"}`}
    >
      <svg viewBox="0 0 24 24" className={`size-[22px] -rotate-90 ${low ? "motion-safe:animate-pulse" : ""}`} aria-hidden>
        <circle cx="12" cy="12" r={r} fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="3" />
        <circle cx="12" cy="12" r={r} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - share)} style={{ transition: "stroke-dashoffset 1s linear" }} />
      </svg>
      <span aria-hidden className="flex items-baseline text-[16px] font-semibold leading-none tracking-[-0.01em] tabular-nums">
        <NumberFlow value={Math.floor(t / 60)} /><span>:</span><NumberFlow value={t % 60} format={{ minimumIntegerDigits: 2 }} />
      </span>
      <span aria-hidden className={`text-[13px] font-medium max-sm:hidden ${hot ? "opacity-75" : "text-h-muted"}`}>{expired ? "hold ended" : low ? "left to pay" : "seats held"}</span>
    </div>
  );
}

/** a short line, not a banner: a field that needs a fix, or the last minute of the hold */
export function Note({ tone, children }: { tone: "danger" | "warning"; children: React.ReactNode }) {
  return (
    <p role={tone === "danger" ? "alert" : "status"} className={`rounded-2xl px-3.5 py-2.5 text-sm leading-snug ${tone === "danger" ? "bg-[color-mix(in_oklab,var(--h-danger)_12%,transparent)] text-h-danger" : "bg-[color-mix(in_oklab,var(--h-warning)_22%,transparent)] text-h-foreground"}`}>{children}</p>
  );
}

/** What the real checkout puts in the scene in place of the demo's: the real card form and its pay call, the things an order can take before it is paid (a promo code, a donation),
 *  and the ledger the total is made of. The scene draws and the page behind it owns the payment, so the look is changed in one place and a payment in another. */
export type RealCheckout = {
  /** the card form (Stripe's). It reports when it is filled (`onComplete`), how far (`onProgress`, 0 to 4, which brings the seat view into focus) and hands its `submit` and `touch` back through `apiRef`. */
  form: (h: { dark: boolean; apiRef: React.MutableRefObject<CardApi | null>; onComplete: (done: boolean) => void; onProgress: (n: number) => void }) => React.ReactNode;
  /** under the form: a donation, anything else the order can take */
  extras?: React.ReactNode;
  /** what the total is made of, under the total */
  ledger?: { label: string; value: string; strike?: boolean }[];
  /** guest checkout: collect details before the card form (scene only) */
  guest?: {
    organizationName?: string | null;
    optInMessage?: string | null;
    signInHref: string;
    onSubmit?: (d: GuestDetails) => void | Promise<boolean | void>;
    submitting?: boolean;
    submitError?: GuestFieldError | null;
    onClearSubmitError?: () => void;
  };
};

export type CheckoutProps = {
  onBack: () => void; holdSeconds?: number; onExpired?: () => void; productTitle: string; productNote: string; logo: string; lines: Line[]; total: number; onPaid: (paid?: Paid) => void; intro?: string;
  /** the real checkout: a real payment instead of the demo's (see RealCheckout) */
  real?: RealCheckout;
  holdTimerCopy?: CheckoutHoldTimerCopy;
  sceneExpiredCopy?: CheckoutSceneExpiredCopy;
  /** Under Total due after the unit line; default "taxes and fees included". */
  totalDueFinePrint?: string;
  /** Flex pack on the cart — per-voucher subtitle uses the same quoted display total as the storefront. */
  flexPackForUnitPrice?: FlexPackQuoteInput | null;
};

/** The two-panel checkout (the order on a bold team-colour panel, the payment beside it). It is still here: `CheckoutView` in CheckoutSwitch.tsx picks between this and the scene. */
export function CheckoutClassic({ onBack, holdSeconds, onExpired, productTitle, productNote, logo, lines, total, onPaid }: CheckoutProps) {
  const still = !!useReducedMotion();
  const dark = useSiteDark();
  const [cardOk, setCardOk] = useState(false);
  const cardApi = useRef<CardApi | null>(null);
  const mounted = useRef(true);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [fresh, setFresh] = useState(0);
  const [apple, setApple] = useState(true);
  const [left, setLeft] = useState(() => {
    if (!holdSeconds) return null;
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") { const q = Number(new URLSearchParams(window.location.search).get("hold")); if (q > 0) return q; }
    return holdSeconds;
  });
  const [span] = useState(left);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notes = useRef<HTMLDivElement>(null);
  const tear = useRef<HTMLDivElement>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; if (timer.current) clearTimeout(timer.current); }; }, []);
  useScene();
  useEffect(() => {
    if (left === null || left <= 0) return;
    const id = setTimeout(() => setLeft((s) => (s === null ? s : s - 1)), 1000);
    return () => clearTimeout(id);
  }, [left]);
  const expired = left !== null && left <= 0;
  const low = left !== null && left > 0 && left <= 60;

  /** Asked when the stub starts to tear: the card form has to be complete first. If it is not, Stripe's form marks what is wrong (and the stub shakes). */
  const attempt = () => {
    if (paying || expired) return false;
    if (!cardApi.current) { setPayError("The card form is not ready yet. Try again in a moment."); return false; }
    if (!cardOk) { cardApi.current.touch(); return false; }
    return true;
  };
  /** The stub has come away: Stripe checks the card and makes a test payment method (nothing is charged), then the confirmation, or a problem and a fresh stub. */
  const torn = async () => {
    setPaying(true); setPayError(null);
    const t0 = performance.now();
    const res = await (cardApi.current ? cardApi.current.submit() : Promise.resolve({ ok: false as const, message: "The card form is not ready yet. Try again in a moment." }));
    const rest = Math.max(0, 1000 - (performance.now() - t0));
    await new Promise<void>((done) => { timer.current = setTimeout(done, rest); });
    if (!mounted.current) return;
    setPaying(false);
    const declined = res.ok && res.last4 === DECLINED_LAST4;
    if (!res.ok || declined) {
      setPayError(res.ok ? "Your card was declined. Nothing was charged. Check the number or try another card; a fresh stub is ready." : `${res.message} Nothing was charged; a fresh stub is ready.`);
      setFresh((n) => n + 1);
      requestAnimationFrame(() => notes.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    } else onPaid({ method: cardMethod(res) });
  };
  /** a wallet: no card to check, the payment goes straight through (a press while one is already going is ignored) */
  const wallet = (method: string) => { if (paying || expired) return; setPaying(true); timer.current = setTimeout(() => { setPaying(false); onPaid({ method }); }, 900); };
  const seatLines = lines.filter((l) => l.seat);
  const plainLines = lines.filter((l) => !l.seat);

  return (
    <div role="region" aria-label="Checkout" className="fixed inset-0 z-40 overflow-y-auto overscroll-contain bg-h-background text-h-foreground [--h-default:color-mix(in_oklab,var(--h-foreground)_8%,transparent)] [--h-default-hover:color-mix(in_oklab,var(--h-foreground)_14%,transparent)] [--h-border:color-mix(in_srgb,var(--h-foreground)_16%,transparent)]">
      <div className="cx mx-auto grid min-h-full max-w-[1280px] grid-rows-[auto_minmax(0,1fr)] gap-3 p-3 md:p-4">
        <header className="flex items-center justify-between gap-3">
          <Button variant="secondary" onClick={onBack}><ArrowLeft weight="bold" aria-hidden />Back</Button>
          {left !== null && span !== null && <HoldTimer left={left} span={span} low={low} expired={expired} />}
        </header>

        <div className="grid min-h-0 gap-3 min-[960px]:grid-cols-[minmax(0,1.06fr)_minmax(0,1fr)] min-[960px]:gap-4">
          {/* the order: bold and in the team colour. The seat leads, the photo and the price sit under it, the total is last and biggest. */}
          <motion.section aria-label="Your order" className="relative flex flex-col gap-4 overflow-hidden rounded-[28px] bg-[var(--t,var(--h-accent))] p-5 text-[var(--on-t,var(--h-accent-foreground))] md:min-h-[320px] md:gap-6 md:p-8" initial={still ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
            <div className="flex items-center gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo} alt="" className="size-10 shrink-0 rounded-[12px] bg-white object-contain p-1.5 md:size-12 md:rounded-[14px]" />
              <div className="min-w-0">
                <p className="text-lg font-medium leading-tight tracking-[-0.02em] text-balance">{productTitle}</p>
                <p className="mt-0.5 text-sm opacity-75">{productNote}</p>
              </div>
            </div>

            {seatLines.length > 0 && (
              <ul className="my-auto grid gap-5 md:gap-7">
                {seatLines.map((l, n) => {
                  const s = l.seat!;
                  const cells: [string, string][] = [secPair(s.section), ["Row", s.row], [s.count === 1 ? "Seat" : "Seats", s.seats]];
                  /* the numerals take the room there is: huge when the place is short ("G, 16, 23"), smaller for a long one, smaller again for several places */
                  const chars = s.section.length + s.row.length + s.seats.length;
                  const size = seatLines.length > 1 ? "text-[clamp(30px,4.2vw,58px)]" : chars <= 7 ? "text-[clamp(44px,8.6vw,120px)]" : chars <= 11 ? "text-[clamp(36px,6.2vw,84px)]" : "text-[clamp(30px,4.4vw,60px)]";
                  return (
                    <li key={l.key ?? l.title} className="grid gap-3 md:gap-4">
                      <div className="grid grid-cols-[auto_auto_minmax(0,1fr)] gap-x-5 sm:gap-x-8">
                        {cells.map(([label, value], i) => (
                          <div key={label} className="min-w-0">
                            <p className="text-sm font-medium opacity-75">{label}</p>
                            <p className={`mt-1.5 truncate ${size} font-medium leading-none tracking-[-0.055em] tabular-nums`}><Roll text={value} delay={0.4 + n * 0.12 + i * 0.1} still={still} /></p>
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center gap-4">
                        {s.venueSlug ? <SeatPeek venueSlug={s.venueSlug} section={s.section} row={s.row} /> : null}
                        <div className="grid min-w-0 flex-1 gap-0.5">
                          <b className="text-xl font-medium tabular-nums">{money(l.amount)}</b>
                          <span className="text-sm opacity-75">{l.note}</span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {plainLines.length > 0 && (
              <ul className="my-auto grid gap-6">
                {plainLines.map((l) => { const longest = Math.max(...plainLines.map((x) => x.title.length)); return (
                  <li key={l.key ?? l.title} className="grid gap-1.5">
                    <span className={`[overflow-wrap:anywhere] ${longest <= 24 ? "text-[clamp(34px,4.6vw,64px)]" : longest <= 38 ? "text-[clamp(26px,3.2vw,44px)]" : "text-[clamp(22px,2.4vw,32px)]"} font-medium leading-[1.02] tracking-[-0.045em] text-balance`}>{l.title}</span>
                    <span className="flex items-baseline justify-between gap-4 text-sm opacity-80"><span>{l.note}</span><b className="text-xl font-medium tabular-nums opacity-100">{money(l.amount)}</b></span>
                  </li>
                ); })}
              </ul>
            )}

            <div className="mt-auto grid gap-2 border-t border-dashed border-current/30 pt-4 md:gap-3 md:pt-5">
              <div className="flex items-baseline justify-between text-sm opacity-80"><span>Taxes &amp; fees</span><span>Included</span></div>
              <div className="flex items-end justify-between gap-4">
                <span className="pb-1.5 text-base font-semibold md:pb-2">Total due</span>
                <Money value={total} className="text-[clamp(40px,5.8vw,88px)] font-medium leading-none tracking-[-0.05em] tabular-nums" />
              </div>
            </div>
          </motion.section>

          {/* the payment: the wallets, a compact card form, and the stub */}
          <motion.section aria-label="Payment" className="flex flex-col gap-3 rounded-[28px] bg-h-surface p-5 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_20px_44px_-20px_color-mix(in_srgb,var(--shade)_40%,transparent)] md:px-6 md:py-5" initial={still ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.12, ease: EASE }}>
            <h1 className="pg-h1 !text-[clamp(26px,2.6vw,34px)]">Payment</h1>

            {expired && (
              <Alert variant="danger"><AlertIndicator /><AlertContent><AlertTitle>Your seats were released</AlertTitle><AlertDescription>The hold ran out before payment. Nothing was charged. Pick your seats again to start a new hold.</AlertDescription>
                <Button className="mt-2 w-max" onClick={() => (onExpired ?? onBack)()}>Pick seats again</Button></AlertContent></Alert>
            )}

            <div className={`grid gap-2.5 ${apple ? "grid-cols-2" : "grid-cols-1"}`}>
              <ApplePayButton dark={dark} onPress={() => wallet("Apple Pay")} onShown={setApple} />
              <LinkButton total={money(total)} email={DEMO_EMAIL} onPaid={() => wallet("Link")} />
            </div>
            <div className="flex items-center gap-3 text-sm text-h-muted before:h-px before:flex-1 before:bg-h-separator after:h-px after:flex-1 after:bg-h-separator">Or pay by card</div>
            <div className="flex flex-col gap-3 md:mt-3">
              <StripeCard amount={total} dark={dark} apiRef={cardApi} onComplete={(done) => { setCardOk(done); if (done) setPayError(null); }} />

              <div ref={notes} className="grid gap-2 empty:hidden">
                {low && !expired && <Note tone="warning">Under a minute left. Your seats are released when the clock runs out.</Note>}
                {payError && <Note tone="danger">{payError}</Note>}
              </div>

            </div>

            <div ref={tear} className="mt-auto pt-1 max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-5 max-md:bg-h-surface max-md:px-5 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:pt-3 max-md:shadow-[0_-10px_16px_-12px_color-mix(in_srgb,var(--shade)_35%,transparent)]">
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
            <p className="text-xs leading-snug text-h-muted">By paying you agree to the Purchase Policy and Terms &amp; Conditions. All prices are all-in. Payments by Stripe, in test mode: nothing is charged. 4242 4242 4242 4242 works; 4000 0000 0000 0002 is declined.</p>
          </motion.section>
        </div>
      </div>
    </div>
  );
}

/** The picture of the event on the confirmation: the two crests as a pair of overlapping cards (a matchup), one crest or photo, or the team's colour with a mark. It is a square, the wallet's flyer. */
export type ConfirmFlyer = { crests?: (string | undefined)[]; photo?: string; mark?: string };

function FlyerArt({ flyer }: { flyer?: ConfirmFlyer }) {
  const crests = (flyer?.crests ?? []).filter((c): c is string => !!c).slice(0, 2);
  const frame = "relative isolate aspect-square overflow-hidden rounded-[28px] shadow-[0_32px_56px_-28px_rgb(0_0_0/.6),0_0_0_1px_rgb(255_255_255/.06)]";
  /* eslint-disable @next/next/no-img-element */
  if (crests.length === 2) {
    return (
      /* side by side, overlapping and tilted the same way as before, so the pair is wide and short: it used to stand in a square that pushed the buttons off a phone's screen */
      <div className="relative isolate aspect-[2/1]">
        <img src={crests[0]} alt="" decoding="async" className="absolute left-0 top-1/2 aspect-square w-[54%] -translate-y-[56%] -rotate-[7deg] rounded-[22%] border-[3px] border-white object-cover shadow-[0_22px_40px_-18px_rgb(0_0_0/.65)]" />
        <img src={crests[1]} alt="" decoding="async" className="absolute right-0 top-1/2 aspect-square w-[54%] -translate-y-[44%] rotate-[6deg] rounded-[22%] border-[3px] border-white object-cover shadow-[0_22px_40px_-18px_rgb(0_0_0/.65)]" />
      </div>
    );
  }
  if (flyer?.photo) return <div className={frame}><img src={flyer.photo} alt="" decoding="async" className="absolute inset-0 size-full object-cover" /><div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" /></div>;
  if (crests.length === 1) return <div className={`${frame} grid place-items-center bg-white p-[14%]`}><img src={crests[0]} alt="" decoding="async" className="size-full object-contain" /></div>;
  return <div className={`${frame} grid place-items-center bg-[var(--t,var(--h-accent))] text-[var(--on-t,var(--h-accent-foreground))]`}><span className="text-[clamp(64px,16vw,104px)] font-semibold leading-none tracking-[-0.05em] opacity-60">{flyer?.mark ?? <Check weight="bold" className="size-16" aria-hidden />}</span></div>;
}

/** One thing that was bought. A place to sit carries `seat`, which the confirmation sets large (Section, Row, Seats, like the checkout); anything else is a headline of its own. */
export type DoneItem = { key: string; title: string; note?: string; seat?: { section: string; row: string; seats: string; count: number } };

/** The confirmation, shared by the demo flows and the real checkout. It is the checkout's last page and looks like it: the whole screen is the team's colour, white type, the seat set large
 *  and rolling in, the event named once at the top. The flyer sits above the headline; on the right is the breakdown of what was paid (`summary`, rows with the total last) and under it
 *  two buttons in one line: the first (the wallet) and the second (`actions`, or the "again" button of a demo). `extra` is a quiet line under them (a wallet pass). */
export function DoneView({ title, text, subject, items, againLabel, onAgain, walletHref = "/wallet#tickets", walletLabel = "Open my wallet", summary, actions, extra, flyer, more, contentPaddingBottom }: {
  title: string; text?: React.ReactNode; /** the event, once, at the top */ subject?: { title: string; line?: string; logo?: string }; items: DoneItem[]; againLabel?: string; onAgain?: () => void; walletHref?: string; walletLabel?: string;
  summary?: { label: string; value: string; strong?: boolean }[]; actions?: React.ReactNode; extra?: React.ReactNode; flyer?: ConfirmFlyer;
  /** Extra scroll padding when a portaled bottom bar (checkout wallet footer) clears content. */
  contentPaddingBottom?: string;
  /** the ways to keep exploring, so the page is never a dead end: `browse` is the slim bar at the top (the site mark goes home, "More events" goes here); `team` is the quiet link under the buttons */
  more?: { browse?: string; team?: { name: string; href: string } };
}) {
  const still = !!useReducedMotion();
  useScene();
  const root = useRef<HTMLDivElement>(null);
  /* the whole screen is the team's colour, so the phone's status bar takes it too (one theme-color per scheme in the head: both are set, and put back when the page closes) */
  useEffect(() => {
    const t = root.current ? getComputedStyle(root.current).getPropertyValue("--t").trim() : "";
    if (!t) return;
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const prev = metas.map((m) => m.content);
    metas.forEach((m) => { m.content = t; });
    return () => { metas.forEach((m, i) => { m.content = prev[i]; }); };
  }, []);
  const glow = flyer?.photo ?? flyer?.crests?.find(Boolean);
  const pair = (flyer?.crests ?? []).filter(Boolean).length >= 2; // two team crests stand side by side, so that flyer is wide
  const seated = items.filter((i) => i.seat);
  const plain = items.filter((i) => !i.seat);
  const lead = seated.length === 1 ? seated[0] : null;
  /* each piece comes up in turn, on a strong ease-out; nothing waits on the one before it for more than a beat */
  const rise = (d: number) => (still ? {} : { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.55, ease: EASE, delay: d } });
  const onTeam = {
    ["--h-accent" as string]: "var(--on-t, #fff)", ["--h-accent-foreground" as string]: "var(--t, #1f419c)", ["--h-accent-hover" as string]: "color-mix(in oklab, var(--on-t, #fff) 90%, var(--t, #1f419c))", ["--foreground" as string]: "var(--on-t, #fff)", ["--h-default-foreground" as string]: "var(--on-t, #fff)", ["--on-green" as string]: "var(--t, #1f419c)",
  } as React.CSSProperties;

  return (
    <div ref={root} role="region" aria-label="Order confirmed" className="fixed inset-0 z-40 overflow-y-auto overscroll-contain bg-[var(--t,var(--h-accent))] text-[var(--on-t,var(--h-accent-foreground))] [-webkit-overflow-scrolling:touch]" style={contentPaddingBottom ? { paddingBottom: contentPaddingBottom } : undefined}>
      {/* the colour has depth: a light from above, shade below, and the flyer's picture, blown up and blurred, as a faint texture */}
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-[radial-gradient(120%_60%_at_50%_0%,rgb(255_255_255/0.2),transparent_62%),linear-gradient(to_bottom,transparent_45%,rgb(0_0_0/0.3))]" />
      {glow ? <img src={glow} alt="" aria-hidden decoding="async" className="pointer-events-none fixed inset-0 size-full scale-125 object-cover opacity-[0.13] mix-blend-luminosity blur-2xl" /> : null}

      <div role="status" className="relative mx-auto grid min-h-full max-w-[1280px] grid-rows-[auto_minmax(0,1fr)] gap-3 pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1rem,env(safe-area-inset-top))] md:p-6">
        {/* the event, once */}
        <motion.header className="flex min-w-0 items-center justify-between gap-3 md:pt-1" {...rise(0)}>
          <div className="flex min-w-0 items-center gap-3">
            {subject?.logo ? <img src={subject.logo} alt="" className="size-10 shrink-0 rounded-[12px] bg-white object-contain p-1.5" /> : null}
            {subject ? (
              <div className="min-w-0">
                <p className="truncate text-base font-medium leading-tight tracking-[-0.01em]">{subject.title}</p>
                {subject.line ? <p className="truncate text-sm opacity-70">{subject.line}</p> : null}
              </div>
            ) : null}
          </div>
          {more?.browse ? (
            <div className="flex shrink-0 items-center gap-1" style={onTeam}>
              <Link href="/" aria-label="Blocktickets home" className="hidden h-10 items-center rounded-full px-3 opacity-80 transition-opacity duration-150 [@media(hover:hover)]:hover:opacity-100 sm:flex"><img src="/blocktickets-logo.svg" alt="" className="h-[18px] w-auto brightness-0 invert" /></Link>
              <Button href={more.browse} variant="glass" size="md" className="max-md:h-11">More events<ArrowRight weight="bold" aria-hidden /></Button>
            </div>
          ) : null}
        </motion.header>

        <div className="grid min-h-0 content-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,400px)] md:grid-rows-[minmax(0,1fr)_auto] md:gap-x-14 md:gap-y-4">
          {/* the flyer above the headline, then the words and the place, on one left edge */}
          <section aria-label="Your order" className="grid content-end gap-6 md:col-start-1 md:row-span-2 md:row-start-1 md:gap-6">
            <motion.div className={`relative shrink-0 md:mt-0 ${pair ? "mt-4" : "mt-2"} ${pair ? "w-[min(52vw,200px)] md:w-[min(24vw,30svh,300px)]" : "w-[min(40vw,168px)] md:w-[min(15vw,19svh,190px)]"}`} initial={still ? false : { opacity: 0, y: 22, rotate: -7, scale: 0.94 }} animate={{ opacity: 1, y: 0, rotate: -3, scale: 1 }} transition={{ type: "spring", stiffness: 240, damping: 24, delay: 0.1 }}>
              <FlyerArt flyer={flyer} />
              <motion.span aria-hidden className="absolute -bottom-3 -right-3 grid size-12 place-items-center rounded-full bg-[var(--on-t,var(--h-accent-foreground))] text-[var(--t,var(--h-accent))] ring-[5px] ring-[var(--t,var(--h-accent))] md:size-14" initial={still ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 22, delay: 0.5 }}>
                <svg viewBox="0 0 24 24" className="size-6 md:size-7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><motion.path d="M5 12.5 10 17.5 19 7" initial={still ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.34, ease: EASE, delay: 0.62 }} /></svg>
              </motion.span>
            </motion.div>

            <div className="grid gap-3">
              <h1 className="text-[clamp(44px,min(8vw,11svh),112px)] font-medium leading-[0.94] tracking-[-0.055em] text-balance"><Words text={`${title}.`} delay={0.2} /></h1>
              {text ? <motion.p className="max-w-[44ch] text-base leading-snug opacity-80 text-pretty" {...rise(0.45)}>{text}</motion.p> : null}
            </div>

            {lead?.seat ? (
              <div className="grid grid-cols-[auto_auto_minmax(0,1fr)] gap-x-6 sm:gap-x-10">
                {([secPair(lead.seat.section), ["Row", lead.seat.row], [lead.seat.count === 1 ? "Seat" : "Seats", lead.seat.seats]] as [string, string][]).map(([label, value], i) => {
                  const chars = lead.seat!.section.length + lead.seat!.row.length + lead.seat!.seats.length;
                  const size = chars <= 7 ? "text-[clamp(52px,min(9vw,15svh),132px)]" : chars <= 11 ? "text-[clamp(40px,min(6.4vw,11svh),92px)]" : "text-[clamp(30px,min(4.6vw,8svh),64px)]";
                  return (
                    <div key={label} className="min-w-0">
                      <p className="text-sm font-medium leading-none opacity-70">{label}</p>
                      <p className={`mt-3 truncate ${size} font-medium leading-[0.9] tracking-[-0.055em] tabular-nums [text-shadow:0_2px_24px_rgb(0_0_0/0.3)]`}><Roll text={value} delay={0.55 + i * 0.1} still={still} /></p>
                    </div>
                  );
                })}
              </div>
            ) : null}
            {seated.length > 1 ? (
              <motion.ul className="m-0 grid list-none gap-2 p-0" {...rise(0.55)}>
                {seated.map((i) => <li key={i.key} className="text-[clamp(22px,2.6vw,34px)] font-medium leading-tight tracking-[-0.03em]">{i.title}</li>)}
              </motion.ul>
            ) : null}
            {plain.length > 0 && plain.length <= 3 ? (
              <motion.div className="grid gap-4" {...rise(0.55)}>
                {plain.map((i) => (
                  <div key={i.key} className="grid gap-1.5">
                    <span className="break-words text-[clamp(30px,4.4vw,60px)] font-medium leading-[0.98] tracking-[-0.045em] text-balance">{i.title}</span>
                    {i.note ? <span className="text-base opacity-75">{i.note}</span> : null}
                  </div>
                ))}
              </motion.div>
            ) : null}
            {plain.length > 3 ? (
              <motion.ul className="m-0 grid max-h-[28svh] list-none gap-0 overflow-y-auto overscroll-contain p-0 [scrollbar-width:none]" {...rise(0.55)}>
                {plain.map((i) => <li key={i.key} className="border-t border-dashed border-current/30 py-2.5 first:border-0"><p className="break-words text-lg font-medium tracking-[-0.01em]">{i.title}</p>{i.note ? <p className="text-sm opacity-70">{i.note}</p> : null}</li>)}
              </motion.ul>
            ) : null}
          </section>

          {/* the breakdown, on the right: what was paid and how, the total last */}
          {summary?.length ? (
            <motion.dl aria-label="What you paid" className="grid gap-2 rounded-[24px] bg-black/20 p-5 text-[15px] ring-1 ring-white/20 backdrop-blur-sm md:col-start-2 md:row-start-1 md:self-end" {...rise(0.6)}>
              {summary.map((r) => (
                <div key={r.label} className={`flex items-baseline justify-between gap-4 ${r.strong ? "mt-1 border-t border-dashed border-current/30 pt-3" : ""}`}>
                  <dt className={r.strong ? "text-base font-semibold" : "opacity-75"}>{r.label}</dt>
                  <dd className={`tabular-nums ${r.strong ? "text-2xl font-medium leading-none tracking-[-0.04em] md:text-4xl" : ""}`}>{r.value}</dd>
                </div>
              ))}
            </motion.dl>
          ) : null}

          {/* two buttons in one line, under it */}
          <motion.div className="grid gap-3 max-md:mt-auto md:col-start-2 md:row-start-2" style={onTeam} {...rise(0.7)}>
            <div className="grid grid-cols-2 gap-2">
              <Button href={walletHref} size="lg" className="w-full" onClick={(e) => { try { document.cookie = "bt-session=1; path=/; max-age=2592000; samesite=lax"; } catch {} /* a full page load: the soft navigation reused the wallet page's prefetched "go to login" answer from before the cookie existed */ e.preventDefault(); window.location.assign(walletHref); }}>{walletLabel}</Button>
              {actions ?? (onAgain ? <Button variant="glass" size="lg" className="w-full" onClick={onAgain}>{againLabel}</Button> : <span />)}
            </div>
            {extra}
            {more?.team ? <Button href={more.team.href} variant="ghost" size="sm" className="justify-self-center max-md:h-11 [--button-bg-hover:rgb(255_255_255/0.14)]">More from {more.team.name}<ArrowRight weight="bold" aria-hidden /></Button> : null}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
