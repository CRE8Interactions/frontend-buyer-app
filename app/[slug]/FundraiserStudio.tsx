"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { AnimatePresence, animate, motion, useReducedMotion } from "framer-motion";
import { CaretDown, Check, CreditCard, Crown, Heart, Lock, PencilSimple, Receipt, UserCircle, Users } from "@phosphor-icons/react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { DockBar, DockButton } from "@/components/ui/dock-bar";
import { Alert, AlertContent, AlertDescription, AlertIndicator } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { GroupedList, GroupedListItem, groupedListClass, groupedRowClass } from "@/components/ui/grouped-list";
import { Button } from "@/components/ui/button";
import { Description } from "@/components/ui/description";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { pressable } from "@/components/ui/card";
import { StatusMark } from "@/components/ui/status-mark";
import { Switch } from "@/components/ui/switch";
import { After, BigAmount, CountUp, FlowShell, StubCard, Tracker } from "@/components/organisms/WalletFlow";
import { Initials, ResponsiveSheet, SheetPage } from "@/components/organisms/WalletParts";
import { cn } from "@/lib/utils";
import { confirmLandingPageDonation, createLandingPageDonationIntent, getPublicFundraisingCampaign } from "@/lib/api";
import { formatCurrency, imageUrl } from "@/lib/helpers";
import { Pic } from "./BuyCard";
import { useSiteDark } from "./Checkout";
import PageHead from "./PageHead";
import { onColor, type Team } from "./teams";

type Campaign = {
  slug: string; title?: string; description?: string; heroImage?: unknown; enableLandingPageDonation?: boolean; organizationUUID?: string;
  suggestedAmounts?: Array<number | string>; participants?: Array<{ uuid: string; name: string; role?: string; goal?: number; raised?: number }>;
  /* optional facts a campaign can carry; each block of the page shows only when its facts are there */
  organizerName?: string; goalAmount?: number; raisedAmount?: number; donorCount?: number; endDate?: string;
  uses?: Array<{ label: string; percent: number }>;
  recentDonors?: Array<{ name: string; amount: number; message?: string; when?: string }>;
};

/* A made-up campaign, the template for every fundraising page: open any fundraiser address with ?sample to see every block filled. */
const SAMPLE: Campaign = {
  slug: "sample", title: "Send the Wolves to Nationals", enableLandingPageDonation: true, organizerName: "Booster Club",
  description: "Our women’s volleyball team won the conference title for the first time in 14 years, and nationals are three weeks away in Louisville.\n\nThe athletic budget covers the bus. It doesn’t cover hotel rooms, meals or the tournament fee for 16 players and 4 staff. That’s $18,000 we have to raise ourselves, and every gift, big or small, gets us closer to the court.",
  goalAmount: 18000, raisedAmount: 11640, donorCount: 214, endDate: new Date(Date.now() + 19 * 864e5).toISOString(),
  suggestedAmounts: [10, 25, 50, 100, 250],
  uses: [{ label: "Hotel rooms", percent: 45 }, { label: "Tournament fee", percent: 25 }, { label: "Team meals", percent: 20 }, { label: "Gear and travel", percent: 10 }],
  participants: [{ uuid: "p1", name: "Maya Torres", role: "Captain · Setter", goal: 1500, raised: 980 }, { uuid: "p2", name: "Priya Shah", role: "Libero", goal: 1500, raised: 1210 }, { uuid: "p3", name: "Coach Daniels", role: "Head coach", goal: 1500, raised: 640 }],
  recentDonors: [{ name: "Dana R.", amount: 50, message: "Proud of you all!", when: "2 hours ago" }, { name: "Anonymous", amount: 100, when: "Yesterday" }, { name: "The Okafor family", amount: 25, message: "Bring it home.", when: "Yesterday" }],
};

const parseAmount = (v: string | number) => {
  const n = Number(String(v || "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/* Stripe's iframe cannot read CSS variables, so the form is themed with hex values: the site's light or dark surface, and the team's colour for the accents (as at checkout). */
const appearance = (dark: boolean, color: string) => ({
  theme: dark ? ("night" as const) : ("stripe" as const),
  variables: {
    fontFamily: "Geist, system-ui, sans-serif", fontSizeBase: "16px", borderRadius: "14px", colorPrimary: color,
    colorBackground: dark ? "#151517" : "#ffffff", colorText: dark ? "#F2F2F0" : "#111114", colorTextSecondary: dark ? "#A6A6A8" : "#5d5d63", colorDanger: "#E5645A",
  },
});
const fonts = [{ cssSrc: "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&display=swap" }];

type Pricing = { donationAmount: number; platformFee: number; processingFee: number; totalCharge: number };
const usd = (n: number) => formatCurrency(n).replace(".00", "");

/* The card form. It lives inside Stripe's Elements; the flow's one button (outside it) pays through `payRef`. */
function PayForm({ payRef, onBusy, onDone, onError }: { payRef: React.MutableRefObject<(() => void) | null>; onBusy: (b: boolean) => void; onDone: () => void; onError: (m: string) => void }) {
  const stripe = useStripe();
  const elements = useElements();
  useEffect(() => {
    payRef.current = async () => {
      if (!stripe || !elements) return;
      onBusy(true);
      onError("");
      try {
        const { error, paymentIntent } = await stripe.confirmPayment({ elements, redirect: "if_required" });
        if (error) { onError(error.message || "Payment failed."); return; }
        if (paymentIntent?.status === "succeeded") { await confirmLandingPageDonation(paymentIntent.id); onDone(); }
      } catch {
        onError("Unable to complete your donation right now.");
      } finally {
        onBusy(false);
      }
    };
    return () => { payRef.current = null; };
  }, [stripe, elements, payRef, onBusy, onDone, onError]);
  return <PaymentElement options={{ wallets: { link: "never" } }} />;
}


/* ---- the information a donor needs before giving: progress, story, where the money goes, who it is for, what's new, who already gave ---- */
/* a section heading: big and quiet, with an optional small line at its right (the stage's headings follow the page's own h2 rhythm) */
const H = ({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1">
    <h2 className="text-[clamp(22px,2.4vw,28px)] font-medium leading-[1.1] tracking-[-0.035em]">{children}</h2>
    {aside && <span className="text-[15px] text-ink2">{aside}</span>}
  </div>
);
const daysLeft = (iso?: string) => { if (!iso) return null; const d = Math.ceil((+new Date(iso) - Date.now()) / 864e5); return d >= 0 ? d : 0; };

/* The suggested gifts: one row that scrolls sideways. The fade at each edge is continuous, not switched: it grows from nothing to 28px as you scroll away from that edge and shrinks back on reaching it, written straight to CSS variables on scroll (no re-render), so it never pops. Choosing a chip that is cut off by an edge glides the row (a framer-motion ease-out on scrollLeft, 450ms) until the chip is centred, or as far as the row allows; a chip already in view just changes state, like any button. */
function ChipRail({ presets, amount, onPick }: { presets: number[]; amount: number | null; onPick: (q: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const run = useRef<{ stop: () => void } | null>(null);
  const reduce = useReducedMotion();
  const fade = () => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    el.style.setProperty("--fl", `${Math.min(28, el.scrollLeft)}px`);
    el.style.setProperty("--fr", `${Math.max(0, Math.min(28, max - el.scrollLeft))}px`);
  };
  useEffect(() => {
    fade();
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fade);
    ro.observe(el);
    return () => ro.disconnect();
  }, [presets.length]);
  const glide = (chip: HTMLElement) => {
    const el = ref.current;
    if (!el) return;
    /* a chip that is fully in view is left alone: choosing it is just the button's own state change */
    const room = 12;
    if (chip.offsetLeft - el.scrollLeft >= room && chip.offsetLeft + chip.offsetWidth - el.scrollLeft <= el.clientWidth - room) return;
    const max = el.scrollWidth - el.clientWidth;
    const to = Math.max(0, Math.min(max, chip.offsetLeft + chip.offsetWidth / 2 - el.clientWidth / 2));
    run.current?.stop();
    if (reduce) { el.scrollLeft = to; return; }
    run.current = animate(el.scrollLeft, to, { duration: 0.45, ease: OUT, onUpdate: (v) => { el.scrollLeft = v; } });
  };
  return (
    <div ref={ref} onScroll={fade} onPointerDown={() => run.current?.stop()} className="-mx-(--sheet-x) overflow-x-auto overscroll-x-contain [--fl:0px] [--fr:28px] [-webkit-mask-image:linear-gradient(to_right,transparent,#000_var(--fl),#000_calc(100%-var(--fr)),transparent)] [mask-image:linear-gradient(to_right,transparent,#000_var(--fl),#000_calc(100%-var(--fr)),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div className="flex w-max min-w-full justify-center gap-2 px-(--sheet-x)" role="group" aria-label="Suggested gifts">
        {presets.map((q) => <Button key={q} size="md" variant={amount === q ? "primary" : "secondary"} className="shrink-0" onClick={(e) => { onPick(q); glide(e.currentTarget); }}>{usd(q)}</Button>)}
      </div>
    </div>
  );
}

/* The page has two shapes: from 960px the stage and the giving flow sit side by side; under it the stage is one short column and the flow is a sheet that opens from a floating bar. */
const WIDE = "(min-width: 960px)";
function useWide() {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(WIDE); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
}

/* The story: all of it on a computer; on a phone its first paragraph, with the rest one tap away. */
function Story({ c, wide }: { c: Campaign; wide: boolean }) {
  const [more, setMore] = useState(false);
  const reduce = useReducedMotion();
  if (!c.description) return null;
  const paras = c.description.split(/\n{2,}/);
  const shown = wide || more ? paras : paras.slice(0, 1);
  return (
    <div className="grid gap-3 min-[960px]:gap-4"><H aside={wide && c.organizerName ? `Organised by ${c.organizerName}` : undefined}>The story</H>
      <div className="grid gap-3 px-1 min-[960px]:gap-4">
        {shown.map((para, i) => (
          <motion.p key={i} initial={i > 0 && !reduce ? { opacity: 0, y: 6 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: OUT }} className={cn("whitespace-pre-wrap text-pretty", i === 0 ? "text-[17px] leading-snug tracking-[-0.015em] min-[960px]:text-[22px]" : "text-[14px] leading-relaxed text-foreground/70 min-[960px]:text-[17px]")}>{para}</motion.p>
        ))}
        {!wide && (paras.length > 1 || c.organizerName) && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {paras.length > 1 ? <button type="button" onClick={() => setMore((m) => !m)} className="-ml-1 inline-flex min-h-11 items-center px-1 text-[15px] font-semibold text-[var(--t)] [touch-action:manipulation]">{more ? "Show less" : "Read the full story"}</button> : <span />}
            {c.organizerName && <span className="text-[14px] text-foreground/65">By {c.organizerName}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

/* A bar that fills to its value once, when it scrolls into view (a spring-less ease-out: it is information, not play). Still for reduced motion. */
const OUT = [0.23, 1, 0.32, 1] as const;
function Grow({ pct, className, delay = 0 }: { pct: number; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  return <motion.span className={cn("block h-full origin-left rounded-full", className)} style={{ width: `${pct}%` }} initial={reduce ? false : { scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.9, ease: OUT, delay }} />;
}

/* The fee explanation: what a donor sees on a good fundraising page, in plain words, before any money moves. */
function FeesExplained({ team, flat }: { team: string; flat?: boolean }) {
  const rows: [React.ReactNode, string, string][] = [
    [<Heart key="a" weight="fill" aria-hidden />, "Your gift reaches the campaign in full", `Whatever amount you choose is what ${team} receives. Fees are added on top, never taken out of it.`],
    [<CreditCard key="b" weight="bold" aria-hidden />, "Two small fees, shown before you pay", "A platform fee that runs this page, and a card processing fee charged by Stripe. You see both on the last step, before you confirm."],
    [<Receipt key="c" weight="bold" aria-hidden />, "A receipt every time", "Your receipt is emailed the moment your payment goes through, with the gift and the fees listed separately."],
  ];
  return (
    <div className="grid gap-4">{!flat && <H aside="No surprises">How giving works</H>}
      <ul className={cn("grid", flat ? "gap-4" : "gap-px overflow-hidden rounded-[28px] bg-border")}>
        {rows.map(([icon, t, d]) => (
          <li key={t} className={cn("flex gap-4", !flat && "bg-h-surface p-5")}>
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--t)]/12 text-[var(--t)] [&>svg]:size-5">{icon}</span>
            <div className="grid gap-1"><p className="text-[16px] font-semibold tracking-[-0.01em]">{t}</p><p className="text-[15px] leading-snug text-foreground/70">{d}</p></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* the small round pencil at the end of a review row: the whole row is the button, this only says so */
const Edit = () => <span aria-hidden className="ml-2.5 inline-grid size-7 place-items-center rounded-full bg-[var(--t)]/12 align-middle text-[var(--t)]"><PencilSimple weight="bold" className="size-3.5" /></span>;

/* the fees, in the library's grouped list (label left, figure right); what each line is for is written under it, in plain words */
function Ledger({ rows, receives, team }: { rows: { k: string; v: string; hint?: string }[]; receives: string; team: string }) {
  return (
    <div className="grid gap-3">
      <GroupedList>
        {rows.map((r, i) => <GroupedListItem key={r.k} label={r.k} className={i === rows.length - 1 ? "[&>span]:font-semibold [&>span:last-child]:text-[17px]" : undefined}>{r.v}</GroupedListItem>)}
      </GroupedList>
      <ul className="grid gap-1.5 px-1 text-[13.5px] leading-snug text-foreground/70">
        {rows.filter((r) => r.hint).map((r) => <li key={r.k}><b className="font-semibold text-foreground/85">{r.k}.</b> {r.hint}</li>)}
      </ul>
      <p className="flex items-center gap-2 px-1 text-[15px] text-foreground/80"><Check weight="bold" aria-hidden className="size-4 shrink-0 text-[var(--t)]" /><span><b className="font-semibold">{team}</b> receives <b className="font-semibold tabular-nums">{receives}</b>.</span></p>
    </div>
  );
}

function Progress({ c }: { c: Campaign }) {
  const goal = c.goalAmount ?? 0, raised = c.raisedAmount ?? 0;
  const left = daysLeft(c.endDate);
  if (!goal && !raised && !c.donorCount && left == null) return null;
  const pct = goal ? Math.min(100, Math.round((raised / goal) * 100)) : 0;
  const stats: [string, string][] = [
    ...(goal ? [[`${pct}%`, "funded"] as [string, string]] : []),
    ...(c.donorCount ? [[String(c.donorCount), c.donorCount === 1 ? "supporter" : "supporters"] as [string, string]] : []),
    ...(left != null ? [[String(left), left === 1 ? "day left" : "days left"] as [string, string]] : []),
  ];
  return (
    <div className="grid gap-4 rounded-[22px] bg-h-surface p-4 sm:p-5">
      <div className="flex items-end justify-between gap-4">
        <div className="grid gap-1"><span className="text-[13px] font-medium text-foreground/65">Raised so far</span><p className="text-[clamp(28px,3.4vw,36px)] font-semibold leading-none tracking-[-0.035em] tabular-nums">{usd(raised)}</p></div>
        {goal > 0 && <div className="grid gap-1 text-right"><span className="text-[13px] font-medium text-foreground/65">Goal</span><p className="text-[clamp(18px,2vw,22px)] font-medium leading-none tracking-[-0.02em] tabular-nums text-foreground/80">{usd(goal)}</p></div>}
      </div>
      {goal > 0 && (
        <div role="progressbar" aria-label="Fundraising progress" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={raised} className="h-2.5 overflow-hidden rounded-full bg-foreground/10">
          <Grow pct={pct} className="bg-[var(--t)]" />
        </div>
      )}
      {stats.length > 0 && (
        <dl className="grid divide-x divide-border rounded-2xl bg-secondary/60 py-3" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}>
          {stats.map(([n, l]) => <div key={l} className="grid gap-0.5 px-4 text-center"><dd className="order-1 text-[20px] font-semibold leading-none tracking-[-0.02em] tabular-nums">{n}</dd><dt className="order-2 text-[13px] text-foreground/65">{l}</dt></div>)}
        </dl>
      )}
    </div>
  );
}

function Uses({ items, goal, flat }: { items?: Campaign["uses"]; goal?: number; flat?: boolean }) {
  if (!items?.length) return null;
  const tone = (i: number) => `color-mix(in srgb, var(--t) ${Math.max(28, 100 - i * 24)}%, transparent)`;
  return (
    <div className="grid gap-3">{!flat && <H aside="Of every dollar">Where your gift goes</H>}
      <div className={cn("grid gap-3.5", !flat && "rounded-[22px] bg-h-surface p-4")}>
        <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={items.map((u) => `${u.label} ${u.percent}%`).join(", ")}>
          {items.map((u, i) => <span key={u.label} className="h-full" style={{ width: `${u.percent}%`, background: tone(i) }} />)}
        </div>
        <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {items.map((u, i) => (
            <li key={u.label} className="flex items-center gap-2 text-[14px] leading-tight">
              <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: tone(i) }} />
              <span className="min-w-0 flex-1 truncate">{u.label}</span>
              <span className="tabular-nums text-foreground/65">{goal ? usd(Math.round((goal * u.percent) / 100)) : `${u.percent}%`}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* Each person is a wide card in a horizontal rail: a progress ring around their initials, what they have raised, and a plain "Back" button, so it is clear the card can be chosen (and chosen again to undo). */
function Ring({ pct, children }: { pct: number; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <span className="relative flex size-12 shrink-0 items-center justify-center">
      <svg viewBox="0 0 72 72" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="36" cy="36" r="32" fill="none" strokeWidth="5" className="stroke-foreground/10" />
        <motion.circle cx="36" cy="36" r="32" fill="none" strokeWidth="5" strokeLinecap="round" stroke="var(--t)" initial={reduce ? false : { pathLength: 0 }} whileInView={{ pathLength: pct / 100 }} viewport={{ once: true }} transition={{ duration: 1, ease: OUT, delay: 0.15 }} />
      </svg>
      {children}
    </span>
  );
}

function Backing({ people, picked, onPick }: { people: NonNullable<Campaign["participants"]>; picked: string; onPick: (id: string) => void }) {
  const reduce = useReducedMotion();
  if (!people.length) return null;
  return (
    <div className="grid gap-4"><H aside="Choose one to give to them">Who you can back</H>
      <ul className={groupedListClass}>
        {people.map((p, i) => {
          const pct = p.goal ? Math.min(100, Math.round(((p.raised ?? 0) / p.goal) * 100)) : 0;
          const on = picked === p.uuid;
          return (
            <motion.li key={p.uuid} initial={reduce ? false : { opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-30px" }} transition={{ duration: 0.45, ease: OUT, delay: i * 0.06 }}>
              <motion.button type="button" aria-pressed={on} aria-label={`${on ? "Backing" : "Back"} ${p.name}`} onClick={() => onPick(on ? "" : p.uuid)} whileTap={reduce ? undefined : { scale: 0.985 }}
                animate={{ backgroundColor: on ? "color-mix(in srgb, var(--t) 10%, transparent)" : "color-mix(in srgb, var(--t) 0%, transparent)" }} transition={{ duration: 0.25, ease: OUT }}
                className={cn(groupedRowClass, "min-h-[68px] cursor-pointer gap-3 outline-none [touch-action:manipulation] focus-visible:h-focus-ring [@media(hover:hover)]:hover:bg-h-foreground/[0.04]")}>
                <Ring pct={pct}><Initials name={p.name} className="size-9 bg-[var(--t)]/12 text-[13px] text-[var(--t)]" /></Ring>
                <span className="grid min-w-0 flex-1 gap-0.5 text-left">
                  <span className="truncate text-[16px] font-semibold leading-tight tracking-[-0.01em]">{p.name}</span>
                  <span className="truncate text-[13.5px] text-foreground/65">{[p.role, p.goal ? `${usd(p.raised ?? 0)} of ${usd(p.goal)}` : null].filter(Boolean).join(" · ")}</span>
                </span>
                {/* the pill swaps with a short crossfade both ways, so choosing and un-choosing feel the same */}
                <span className="relative grid h-9 w-[92px] shrink-0 place-items-center">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={on ? "on" : "off"} initial={reduce ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.16, ease: OUT }}
                      className={cn("inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full text-[14px] font-semibold", on ? "bg-[var(--t)] text-white" : "bg-foreground/[0.07] text-foreground")}>
                      {on ? <><Check weight="bold" aria-hidden className="size-4" />Backing</> : "Back"}
                    </motion.span>
                  </AnimatePresence>
                </span>
              </motion.button>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}

function Supporters({ items, count, flat }: { items?: Campaign["recentDonors"]; count?: number; flat?: boolean }) {
  const reduce = useReducedMotion();
  if (!items?.length) return null;
  const top = Math.max(...items.map((d) => d.amount));
  return (
    <div className="grid gap-3">{!flat && <H aside={count ? `${count} in all` : "Latest gifts"}>Recent supporters</H>}
      <ul className={cn("grid", !flat && "rounded-[22px] bg-h-surface px-4")}>
        {items.map((d, i) => {
          const anon = d.name === "Anonymous";
          return (
            <motion.li key={i} initial={reduce ? false : { opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-30px" }} transition={{ duration: 0.4, ease: OUT, delay: i * 0.05 }}
              className={cn("flex items-start gap-3 py-3", i > 0 && "border-t border-border")}>
              {anon ? <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--t)]/14 text-[var(--t)]"><UserCircle weight="fill" className="size-6" /></span> : <Initials name={d.name} className="size-10 bg-[var(--t)]/14 text-[14px] text-[var(--t)]" />}
              <div className="grid min-w-0 flex-1 justify-items-start gap-0.5">
                {d.amount === top && items.length > 1 && <span className="inline-flex items-center gap-1 rounded-full bg-[var(--t)]/12 px-2 py-0.5 text-[11.5px] font-semibold leading-tight text-[var(--t)]"><Crown weight="fill" aria-hidden className="size-3" />Top gift</span>}
                <p className="max-w-full truncate text-[15.5px] font-semibold leading-tight">{d.name}</p>
                {d.message && <p className="line-clamp-2 text-[14px] leading-snug text-foreground/70">{d.message}</p>}
              </div>
              <div className="grid shrink-0 justify-items-end gap-0.5 text-right">
                <span className="text-[16px] font-semibold tabular-nums">{usd(d.amount)}</span>
                {d.when && <span className="text-[12.5px] text-foreground/55">{d.when}</span>}
              </div>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}

/* A fundraiser, as a short guided flow: who to support, how much, who is giving, pay, thank you. It is the resale flow's own build (FlowShell, the big
   amount, the terms ledger, the tracker), so giving feels like selling does, with the campaign's picture and a live pledge stub on the stage beside it.
   The campaign and the payment are the real ones (Stripe Elements); only the look is the team's. */
export default function FundraiserStudio({ team, campaignSlug, organizationUUID, organizationSlug }: { team: Team; campaignSlug: string; organizationUUID?: string; organizationSlug?: string }) {
  const dark = useSiteDark();
  const [loading, setLoading] = useState(true);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [loadError, setLoadError] = useState("");
  const [stepIx, setStepIx] = useState(0);
  const [amount, setAmount] = useState<number | null>(25);
  const [touched, setTouched] = useState(false);
  const [participantUuid, setParticipantUuid] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState(false);
  /* the sample campaign has no payment behind it: a dummy card form, nothing is charged */
  const [sample, setSample] = useState(false);
  const [clientSecret, setClientSecret] = useState("");
  const [stripe, setStripe] = useState<Stripe | null>(null);
  const [pricing, setPricing] = useState<Pricing>({ donationAmount: 0, platformFee: 0, processingFee: 0, totalCharge: 0 });
  const payRef = useRef<(() => void) | null>(null);
  const wide = useWide();
  /* under 960px the flow is a sheet, opened from the floating bar */
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (process.env.NODE_ENV !== "production" && new URLSearchParams(window.location.search).has("sample")) { /* made-up campaign: development only */ setCampaign(SAMPLE); setSample(true); setAmount(50); setLoading(false); return; }
    getPublicFundraisingCampaign(campaignSlug, { organizationUUID, organizationSlug })
      .then((res) => {
        if (cancelled) return;
        const c = res?.data?.campaign as Campaign | null;
        setCampaign(c);
        if (!c) setLoadError("This fundraiser is unavailable.");
        const p = (c?.suggestedAmounts || []).map(parseAmount).filter(Boolean);
        if (p.length) setAmount(p[Math.floor(p.length / 2)]);
      })
      .catch(() => { if (!cancelled) setLoadError("This fundraiser is unavailable or no longer active."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [campaignSlug, organizationUUID, organizationSlug]);

  const presets = useMemo(() => { const p = (campaign?.suggestedAmounts || []).map(parseAmount).filter(Boolean); return p.length ? p : [10, 25, 50, 100]; }, [campaign]);
  const people = campaign?.participants ?? [];
  const keys = useMemo(() => [...(people.length ? ["who"] : []), "gift", "you", "review", "pay", "done"] as const, [people.length]);
  const key = keys[stepIx];
  const supporting = people.find((p) => p.uuid === participantUuid)?.name;
  const amountError = amount == null || amount < 1 ? "Enter at least $1." : amount > 10000 ? "The most you can give online is $10,000." : null;
  const emailError = !anonymous && !/^\S+@\S+\.\S+$/.test(email.trim()) ? "Enter your email so we can send your receipt." : null;

  const startPayment = async () => {
    if (!campaign || amountError) return;
    setTouched(true);
    if (emailError) return;
    setError("");
    setStarting(true);
    setClientSecret("");
    setStripe(null);
    if (sample) {
      const a = amount ?? 0;
      const fee = Math.round((a * 0.029 + 0.3) * 100) / 100;
      setPricing({ donationAmount: a, platformFee: 0, processingFee: fee, totalCharge: Math.round((a + fee) * 100) / 100 });
      setStepIx(keys.indexOf("review"));
      setStarting(false);
      return;
    }
    try {
      const res = await createLandingPageDonationIntent(campaign.slug, {
        organizationUUID: organizationUUID || campaign.organizationUUID, organizationSlug: organizationSlug || undefined,
        donationAmount: amount ?? 0, participantUuid, anonymous, donorMessage: message, donorName: anonymous ? "" : name, donorEmail: anonymous ? "" : email,
      });
      const data = res?.data || {};
      if (!data.clientSecret) throw new Error("Missing payment session");
      setPricing({ donationAmount: Number(data.donationAmount || amount), platformFee: Number(data.platformFee || 0), processingFee: Number(data.processingFee || 0), totalCharge: Number(data.totalCharge || amount) });
      setClientSecret(data.clientSecret);
      const k = process.env.NEXT_PUBLIC_STRIPE_KEY;
      if (!k) throw new Error("Missing Stripe key");
      setStripe(data.connectedAccountId ? await loadStripe(k, { stripeAccount: data.connectedAccountId }) : await loadStripe(k));
      setStepIx(keys.indexOf("review"));
    } catch {
      setError("Unable to start checkout. Please try again.");
    } finally {
      setStarting(false);
    }
  };

  const back = { href: `/${team.slug}/`, label: team.name };
  const total = keys.length;
  const gift = pricing.donationAmount || amount || 0;

  const titles: Record<string, [string, string]> = {
    who: ["Who are you backing?", "Give to the whole campaign or choose one person."],
    gift: ["Choose your gift", "Every dollar goes to the campaign."],
    you: ["Who’s giving?", "We’ll email your receipt."],
    review: ["Review your gift", "Nothing is charged yet. Check the details, then add your card."],
    pay: ["Pay securely", `You’ll be charged ${formatCurrency(pricing.totalCharge || gift)} only when you tap Pay.`],
    done: ["Thank you!", `Your gift to ${campaign?.title ?? "the campaign"} is in.`],
  };

  const cta = key === "who" ? <Button size="lg" onClick={() => setStepIx(1)}>Continue</Button>
    : key === "gift" ? <Button size="lg" onClick={() => { setTouched(true); if (!amountError) setStepIx(stepIx + 1); }}>Continue</Button>
    : key === "you" ? <Button size="lg" disabled={starting} onClick={startPayment}>{starting ? "One moment…" : "Continue to payment"}</Button>
    : key === "review" ? <Button size="lg" onClick={() => setStepIx(stepIx + 1)}>Continue to card</Button>
    : key === "pay" ? <Button size="lg" disabled={paying || (!stripe && !sample)} onClick={() => { if (!sample) { payRef.current?.(); return; } setPaying(true); setTimeout(() => { setPaying(false); setDone(true); setStepIx(keys.indexOf("done")); }, 900); }}>{paying ? "Processing…" : `Pay ${formatCurrency(pricing.totalCharge || gift)}`}</Button>
    : <><Button size="lg" variant="tertiary" onClick={() => { setDone(false); setClientSecret(""); setStripe(null); setStepIx(0); }}>Give again</Button><Button size="lg" onClick={() => { if (wide) window.location.href = back.href; else setSheetOpen(false); }}>Done</Button></>;

  const on = team.onColor ?? onColor(team.color);
  const flowShell = (
                <FlowShell compact={!wide} step={stepIx + 1} total={total} title={titles[key][0]} sub={titles[key][1]} cta={cta}
                  onBack={key === "done" || stepIx === 0 ? undefined : () => setStepIx(stepIx - 1)}
                  note={key === "review" ? "Still nothing charged. You can change anything first." : key === "pay" ? "Nothing is charged until you tap Pay. You can still go back." : undefined}>
                  {key === "who" && (
                    <div className="flex flex-col gap-2" role="radiogroup" aria-label="Who are you backing">
                      {[{ uuid: "", name: "Whole campaign", role: "Shared across everyone", goal: 0, raised: 0 }, ...people].map((p) => {
                        const on = participantUuid === p.uuid;
                        return (
                          <button key={p.uuid || "all"} type="button" role="radio" aria-checked={on} onClick={() => setParticipantUuid(p.uuid)}
                            className={cn(pressable, "flex min-h-[60px] items-center gap-3 rounded-[20px] bg-secondary/70 px-3.5 py-2 text-left", on && "bg-[var(--t)]/8 shadow-[inset_0_0_0_2px_var(--t)]")}>
                            {p.uuid ? <Initials name={p.name} className="size-10 bg-[var(--t)]/12 text-[14px] text-[var(--t)]" /> : <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--t)]/12 text-[var(--t)]"><Heart weight="fill" className="size-5" /></span>}
                            <span className="grid min-w-0 flex-1 gap-0.5">
                              <span className="truncate text-[16px] font-semibold leading-tight tracking-[-0.015em]">{p.name}</span>
                              {(p.role || p.goal) && <span className="truncate text-[13.5px] leading-tight text-foreground/65">{[p.role, p.goal ? `${Math.min(100, Math.round(((p.raised ?? 0) / p.goal) * 100))}% of goal` : null].filter(Boolean).join(" · ")}</span>}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {key === "gift" && (
                    <>
                      <div className="flex flex-col gap-3 pt-1">
                        <BigAmount label="Gift amount" value={amount} onChange={setAmount} min={1} max={10000} invalid={touched && !!amountError} />
                        {touched && amountError && <p role="alert" className="text-center text-[15px] text-destructive">{amountError}</p>}
                      </div>
                      <ChipRail presets={presets} amount={amount} onPick={(q) => { setAmount(q); setTouched(false); }} />
                      <p className="rounded-2xl bg-secondary/60 px-4 py-3 text-[14px] leading-snug text-foreground/75">Your whole gift reaches the campaign. Any fees are added on top and shown on the last step, before you pay.</p>
                      <div className="grid gap-2"><Label htmlFor="donor-msg">Add a message (optional)</Label><Input id="donor-msg" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Go team!" /></div>
                    </>
                  )}

                  {key === "you" && (
                    <>
                      <Switch checked={anonymous} onCheckedChange={setAnonymous} aria-label="Give anonymously" label="Give anonymously" />
                      {!anonymous && (
                        <div className="flex flex-col gap-4">
                          <div className="grid gap-2"><Label htmlFor="donor-name">Name</Label><Input id="donor-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></div>
                          <div className="grid gap-2"><Label htmlFor="donor-email">Email</Label><Input id="donor-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={touched && !!emailError || undefined} />
                            {touched && emailError && <p role="alert" className="text-[15px] text-destructive">{emailError}</p>}</div>
                        </div>
                      )}
                      {error && <Alert variant="danger"><AlertIndicator /><AlertContent><AlertDescription>{error}</AlertDescription></AlertContent></Alert>}
                    </>
                  )}

                  {key === "review" && (
                    <>
                      <GroupedList>
                        {people.length > 0 && <GroupedListItem label="Giving to" onClick={() => setStepIx(0)}>{supporting ?? "General fund"} <Edit /><span className="sr-only"> (change)</span></GroupedListItem>}
                        <GroupedListItem label="Gift" onClick={() => setStepIx(keys.indexOf("gift"))}>{usd(pricing.donationAmount)} <Edit /><span className="sr-only"> (change)</span></GroupedListItem>
                        <GroupedListItem label="From" onClick={() => setStepIx(keys.indexOf("you"))}>{anonymous ? "Anonymous" : email.trim() || name.trim()} <Edit /><span className="sr-only"> (change)</span></GroupedListItem>
                      </GroupedList>
                      <Ledger team={team.name} receives={formatCurrency(pricing.donationAmount)} rows={[
                        { k: "Your gift", v: formatCurrency(pricing.donationAmount), hint: `Goes to ${supporting ? `${supporting} and ` : ""}${team.name}’s campaign.` },
                        ...(pricing.platformFee > 0 ? [{ k: "Platform fee", v: formatCurrency(pricing.platformFee), hint: "Paid to Blocktickets for running this page and sending your receipt." }] : []),
                        ...(pricing.processingFee > 0 ? [{ k: "Card processing", v: formatCurrency(pricing.processingFee), hint: "Charged by Stripe for handling your card payment securely." }] : []),
                        ...(pricing.platformFee + pricing.processingFee === 0 ? [{ k: "Fees", v: "None", hint: "There are no fees on this gift." }] : []),
                        { k: "Total to be charged", v: formatCurrency(pricing.totalCharge) },
                      ]} />
                      <Alert variant="info"><AlertIndicator /><AlertContent><AlertDescription>You haven’t been charged. Next you’ll enter your card, and it’s only charged when you tap Pay.</AlertDescription></AlertContent></Alert>
                    </>
                  )}

                  {key === "pay" && (
                    <>
                      {error && <Alert variant="danger"><AlertIndicator /><AlertContent><AlertDescription>{error}</AlertDescription></AlertContent></Alert>}
                      {sample && (
                        <div className="grid gap-4">
                          <div className="grid gap-2"><Label htmlFor="c-num">Card number</Label><Input id="c-num" inputMode="numeric" autoComplete="off" placeholder="4242 4242 4242 4242" /></div>
                          <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-2"><Label htmlFor="c-exp">Expiry</Label><Input id="c-exp" inputMode="numeric" autoComplete="off" placeholder="MM / YY" /></div>
                            <div className="grid gap-2"><Label htmlFor="c-cvc">CVC</Label><Input id="c-cvc" inputMode="numeric" autoComplete="off" placeholder="123" /></div>
                          </div>
                          <p className="text-[14px] text-ink2">Sample page: nothing is charged, whatever you type.</p>
                        </div>
                      )}
                      {stripe && clientSecret && (
                        <Elements key={`${clientSecret}-${dark ? "d" : "l"}`} stripe={stripe} options={{ clientSecret, appearance: appearance(dark, team.color), fonts }}>
                          <PayForm payRef={payRef} onBusy={setPaying} onDone={() => { setDone(true); setStepIx(keys.indexOf("done")); }} onError={setError} />
                        </Elements>
                      )}
                      <GroupedList>
                        <GroupedListItem label="Total to be charged">{formatCurrency(pricing.totalCharge)}</GroupedListItem>
                      </GroupedList>
                      <p className="flex items-start gap-2 px-1 text-[14px] leading-snug text-foreground/70"><Lock weight="bold" aria-hidden className="mt-0.5 size-4 shrink-0" /><span>Your card details go straight to Stripe. Blocktickets never sees or stores them.</span></p>
                    </>
                  )}

                  {key === "done" && done && (
                    <>
                      <div className="my-auto flex flex-col items-center gap-4 text-center">
                        <div className="size-24"><After ms={280}><StatusMark tone="success" size={96} label="" /></After></div>
                        <div className="flex flex-col items-center gap-1">
                          <p className="text-[15px] text-ink2">You gave</p>
                          <CountUp value={pricing.donationAmount} className="text-[48px] font-semibold leading-none tracking-[-0.04em]" />
                        </div>
                        <p className="max-w-[28ch] text-balance text-[15px] leading-snug text-ink2">{supporting ? `For ${supporting} · ` : ""}{campaign?.title}</p>
                      </div>
                      <Tracker steps={[
                        { title: "Gift received", sub: "Your payment went through.", state: "done" },
                        { title: "Receipt on its way", sub: anonymous ? "You gave anonymously, so no receipt is sent." : `We’re emailing ${email.trim()}.`, state: "now" },
                        { title: `${team.name} gets it`, sub: "Your gift goes straight to the campaign.", state: "next" },
                      ]} />
                    </>
                  )}
                </FlowShell>
  );

  /* on a computer the header sits in the stage column, so the giving card starts at the top of the page, level with it, and its button is in view without scrolling */
  const headInStage = wide && !loading && !!campaign?.enableLandingPageDonation;
  const head = (
<PageHead back={back} title={campaign?.title ?? "Fundraiser"} mark={team.crest}>
        {campaign && <p className="pg-facts"><span><Heart weight="bold" aria-hidden />Fundraiser</span>{people.length > 0 && <span><Users weight="bold" aria-hidden />{people.length} {people.length === 1 ? "supporter to back" : "people to back"}</span>}</p>}
      </PageHead>
  );

  const hero = campaign?.heroImage ? imageUrl(campaign.heroImage as never, team.crest) : team.crest;

  return (
    <div className="n-wrap pg-page pg-pass has-bar">
      {!headInStage && head}

      {loading ? (
        <section className="grid gap-6 min-[960px]:grid-cols-[minmax(0,1fr)_minmax(420px,480px)]" aria-label="Loading fundraiser" aria-busy="true">
          <Skeleton className="h-[420px] rounded-[28px]" />
          <Skeleton className="h-[560px] rounded-[28px]" />
        </section>
      ) : !campaign ? (
        <div className="rounded-[28px] bg-h-surface p-6">
          <Empty>
            <EmptyHeader><EmptyTitle>Fundraiser not found</EmptyTitle><EmptyDescription>{loadError}</EmptyDescription></EmptyHeader>
            <Button variant="secondary" onClick={() => { window.location.href = back.href; }}>Back to {team.name}</Button>
          </Empty>
        </div>
      ) : (
        <section className="grid items-start gap-6 min-[960px]:grid-cols-[minmax(0,1fr)_minmax(420px,480px)] min-[960px]:gap-10" aria-label="Fundraiser">
          {/* the stage: the campaign's picture, its story, and the pledge stub that fills in as the flow goes */}
          <div className="grid content-start gap-6 min-[960px]:gap-12">
            {/* the header and the picture are one group, so the stage's 48px section gap does not open up between them */}
            {headInStage ? <div className="grid gap-5 [&_.pg-head]:mb-0"><div>{head}</div><div className="pg-vis"><Pic src={hero} /></div></div> : wide ? <div className="pg-vis"><Pic src={hero} /></div> : campaign.heroImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={hero} alt="" className="aspect-[16/10] w-full rounded-[22px] object-cover" />
            ) : null}
            <Progress c={campaign} />
            <Story c={campaign} wide={wide} />
            {wide ? (
              <>
                <Uses items={campaign.uses} goal={campaign.goalAmount} />
                <Backing people={people} picked={participantUuid} onPick={(id) => { setParticipantUuid(id); if (key === "review" || key === "pay") { setClientSecret(""); setStripe(null); setStepIx(keys.indexOf("you")); } }} />
                <FeesExplained team={team.name} />
                <Supporters items={campaign.recentDonors} count={campaign.donorCount} />
              </>
            ) : (
              <Accordion type="single" collapsible>
                {!!campaign.uses?.length && <AccordionItem className="rounded-none data-[state=open]:bg-transparent" value="uses"><AccordionTrigger className="px-1 text-[16px]">Where your gift goes</AccordionTrigger><AccordionContent className="px-1 text-foreground"><Uses flat items={campaign.uses} goal={campaign.goalAmount} /></AccordionContent></AccordionItem>}
                <AccordionItem className="rounded-none data-[state=open]:bg-transparent" value="fees"><AccordionTrigger className="px-1 text-[16px]">How giving works</AccordionTrigger><AccordionContent className="px-1 text-foreground"><FeesExplained flat team={team.name} /></AccordionContent></AccordionItem>
                {!!campaign.recentDonors?.length && <AccordionItem className="rounded-none data-[state=open]:bg-transparent" value="people"><AccordionTrigger className="px-1 text-[16px]"><span className="flex items-baseline gap-2">Recent supporters{!!campaign.donorCount && <span className="text-[14px] font-normal tabular-nums text-foreground/60">{campaign.donorCount}</span>}</span></AccordionTrigger><AccordionContent className="px-1 text-foreground"><Supporters flat items={campaign.recentDonors.slice(0, 4)} count={campaign.donorCount} /></AccordionContent></AccordionItem>}
              </Accordion>
            )}
            <p className="flex items-start gap-2 px-1 text-[13.5px] leading-snug text-mute min-[960px]:text-[14px]"><Lock weight="bold" aria-hidden className="mt-0.5 size-4 shrink-0" /><span>Payments are processed securely by Stripe. Your receipt is emailed right away. Questions about this fundraiser go to {campaign.organizerName ?? team.name}.</span></p>
          </div>

          {/* the flow, the resale flow's own build */}
          {wide && <div id="give" className="sticky top-[96px]">
            {!campaign.enableLandingPageDonation ? (
              <div className="rounded-[28px] bg-h-surface p-6"><Description>Online donations are not enabled for this campaign.</Description></div>
            ) : (
              <div style={{ "--color-primary": team.color, "--green": team.color } as React.CSSProperties} className={cn("relative h-[min(720px,calc(100svh-136px))] min-h-[520px] overflow-hidden rounded-[28px] bg-h-overlay px-(--sheet-x) pt-6 ring-1 ring-foreground/[0.08] [--sheet-x:1.75rem]")}>
                {flowShell}
              </div>
            )}
          </div>}
        </section>
      )}
      {!wide && campaign?.enableLandingPageDonation && (
        <>
          {/* always there: the way back into the flow, whatever state it is in */}
          {done ? (
            <DockBar title="Thank you" hint="Your gift is in" action={<DockButton variant="secondary" onClick={() => { setDone(false); setClientSecret(""); setStripe(null); setStepIx(0); setSheetOpen(true); }}><Heart weight="fill" aria-hidden />Give again</DockButton>} />
          ) : (
            <DockBar title={campaign.raisedAmount ? usd(campaign.raisedAmount) : "Give"}
              hint={`${campaign.goalAmount ? `of ${usd(campaign.goalAmount)}` : "Support this fundraiser"}${daysLeft(campaign.endDate) != null ? ` · ${daysLeft(campaign.endDate)}d left` : ""}`}
              action={<DockButton onClick={() => setSheetOpen(true)}><Heart weight="fill" aria-hidden />{supporting ? `Back ${supporting.split(" ")[0]}` : "Give"}</DockButton>} />
          )}
          <ResponsiveSheet open={sheetOpen} onOpenChange={setSheetOpen} title="Give to this fundraiser" description="A short guided donation. Nothing is charged until the last step." bare>
            {/* the sheet is drawn outside the themed frame, so it brings the team theme with it */}
            <div className="flex min-h-0 flex-1 flex-col" style={{ "--t": team.color, "--on-t": on, "--color-primary": team.color, "--green": team.color, "--on-green": on, "--h-accent": team.color, "--h-accent-foreground": on, "--h-accent-hover": `color-mix(in oklab, ${team.color} 84%, ${on} 16%)`, "--h-default": `color-mix(in oklab, ${team.color} 14%, transparent)`, "--h-default-hover": `color-mix(in oklab, ${team.color} 26%, transparent)` } as React.CSSProperties}>
              <SheetPage scroll={false}>{flowShell}</SheetPage>
            </div>
          </ResponsiveSheet>
        </>
      )}
    </div>
  );
}
