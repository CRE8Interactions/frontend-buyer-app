"use client";

/**
 * Giving, the team account's own screen. A hero in the team's colour (what was given this year, counting up, and the giving ladder as a
 * track the buyer is climbing), where the gifts went, and the gifts so far with a receipt each. "Make a gift" opens the same guided
 * flow the fundraiser pages use (fund, a big amount, review, thank you), in a sheet that brings the team theme with it.
 * Demo data until the backend sends gifts (GET /buyer/gifts); the empty state is what a buyer with no gifts sees.
 */

import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { DownloadSimple, Check, Crown, Diamond, HandHeart, Lock, Medal, Receipt, type Icon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { pressable } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusMark } from "@/components/ui/status-mark";
import { After, BigAmount, CountUp, FlowShell, Tracker } from "@/components/organisms/WalletFlow";
import { PageHead, ResponsiveSheet, SheetPage } from "@/components/organisms/WalletParts";
import { TEAMS } from "@/app/[slug]/teams";
import { copyFor, teamVars } from "@/lib/teamProfile";
import { EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type Gift = { id: string; fund: string; on: string; who: string; amount: number };

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const PRESETS = [50, 100, 250, 500, 1000];

/** sample gifts for the demo buyer; a real account sends its own */
export const DEMO_GIFTS: Gift[] = [
  { id: "g1", fund: "Aggie Club Annual Fund", on: "Jun 12, 2026", who: "Myself", amount: 2500 },
  { id: "g2", fund: "Football Excellence Fund", on: "Mar 04, 2026", who: "Myself", amount: 750 },
  { id: "g3", fund: "Aggie Club Annual Fund", on: "Jan 09, 2026", who: "On behalf of D. Cogan", amount: 350 },
];

/* The giving ladder, drawn like the Rewards one (a badge per level, a line between, "You" where you stand, "to go" under the next) so the two
   read as one family. The unit is the difference: dollars given, and the team's own level names. Wide: a row. Phone: a column. */
const LEVEL_ICON: Icon[] = [HandHeart, Medal, Crown, Diamond];
function GivingLadder({ ladder, total, reduce }: { ladder: { name: string; at: number }[]; total: number; reduce: boolean }) {
  const next = ladder.find((l) => l.at > total);
  const share = (i: number) => { const to = ladder[i + 1]; return to ? Math.min(1, Math.max(0, (total - ladder[i].at) / (to.at - ladder[i].at))) : 0; };
  const badge = (i: number) => {
    const l = ladder[i], reached = total >= l.at, isNext = next?.name === l.name, Ic = LEVEL_ICON[Math.min(i, LEVEL_ICON.length - 1)];
    return (
      <span className={"relative flex size-11 shrink-0 items-center justify-center rounded-full"}
        style={{ background: reached ? "var(--on-t)" : "color-mix(in srgb,var(--on-t) 16%,transparent)", color: reached ? "var(--t)" : "color-mix(in srgb,var(--on-t) 70%,transparent)", boxShadow: isNext ? "inset 0 0 0 2px var(--t), inset 0 0 0 4px var(--on-t)" : undefined }}>
        <Ic weight="bold" className="size-5" />
        {!reached && <Lock weight="fill" className="absolute -bottom-0.5 -right-0.5 size-4 rounded-full p-[3px]" style={{ background: "var(--t)", color: "color-mix(in srgb,var(--on-t) 70%,transparent)" }} />}
      </span>
    );
  };
  const pip = (on: boolean) => ({ background: on ? "var(--on-t)" : "color-mix(in srgb,var(--on-t) 22%,transparent)" });
  const you = "rounded-full px-2 py-0.5 text-[11px] font-semibold";
  const label = `${usd(total)} given${next ? `, ${usd(next.at - total)} to ${next.name}` : ""}`;
  const toGo = (l: { name: string; at: number }) => next?.name === l.name && <span className="whitespace-nowrap text-[13px] font-semibold">{usd(l.at - total)} to go</span>;
  return (
    <div className="mt-6">
      {/* wide */}
      <ol aria-label={label} className="hidden items-center gap-x-3 pb-[76px] sm:grid" style={{ gridTemplateColumns: ladder.flatMap((_, i) => (i < ladder.length - 1 ? ["auto", "minmax(0,1fr)"] : ["auto"])).join(" ") }}>
        {ladder.flatMap((l, i) => {
          const sh = share(i);
          const cells = [
            <li key={l.name} className="relative h-11 w-11">
              {badge(i)}
              <div className={cn("absolute top-full mt-2 flex flex-col gap-1 whitespace-nowrap text-[13px] leading-tight", i === 0 ? "left-0 items-start text-left" : i === ladder.length - 1 ? "right-0 items-end text-right" : "left-1/2 -translate-x-1/2 items-center text-center", total < l.at && "opacity-75")}>
                <b className="font-semibold">{l.name}</b><span className="tabular-nums opacity-80">{l.at ? usd(l.at) : "Start"}</span>{toGo(l)}
              </div>
            </li>,
          ];
          if (ladder[i + 1]) cells.push(
            <li key={`${l.name}-pips`} aria-hidden className="relative h-[3px] min-w-0 rounded-full" style={pip(false)}>
              <span className="absolute inset-y-0 left-0 rounded-full" style={{ ...pip(true), width: `${sh * 100}%` }} />
              {sh > 0 && sh < 1 && <span className={cn(you, "absolute top-full mt-3 -translate-x-1/2")} style={{ left: `${sh * 100}%`, background: "var(--on-t)", color: "var(--t)" }}>You</span>}
            </li>,
          );
          return cells;
        })}
      </ol>
      {/* phone */}
      <ol aria-label={label} className="flex flex-col sm:hidden">
        {ladder.map((l, i) => {
          const sh = share(i), reached = total >= l.at;
          return (
            <li key={l.name} className="grid grid-cols-[44px_minmax(0,1fr)] gap-x-4">
              <div className="flex flex-col items-center">
                {badge(i)}
                {ladder[i + 1] && (
                  <div aria-hidden className="relative my-2 h-20 w-[3px] rounded-full" style={pip(false)}>
                    <span className="absolute inset-x-0 top-0 rounded-full" style={{ ...pip(true), height: `${sh * 100}%` }} />
                    {sh > 0 && sh < 1 && <span className={cn(you, "absolute left-full ml-3 -translate-y-1/2 whitespace-nowrap")} style={{ top: `${sh * 100}%`, background: "var(--on-t)", color: "var(--t)" }}>You</span>}
                  </div>
                )}
              </div>
              <div className={cn("flex min-w-0 flex-col pb-5 pt-0.5", !reached && "opacity-75")}>
                <div className="flex items-baseline justify-between gap-3"><b className="text-[16px] font-semibold">{l.name}</b><span className="text-[13px] tabular-nums opacity-80">{l.at ? usd(l.at) : "Start"}</span></div>
                {toGo(l)}
              </div>
            </li>
          );
        })}
      </ol>
      {!next && <p className="text-[14px] opacity-90">You are at the top level. Thank you.</p>}
    </div>
  );
}

export default function WalletGiving({ team, empty }: { team: string; empty?: boolean }) {
  const copy = copyFor(team);
  const reduce = useReducedMotion();
  const t = TEAMS[team];
  const [gifts, setGifts] = useState<Gift[]>(empty ? [] : DEMO_GIFTS);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [fund, setFund] = useState(copy.funds[0]);
  const [amount, setAmount] = useState<number | null>(250);
  const [onBehalf, setOnBehalf] = useState("");
  const [given, setGiven] = useState(0);

  const total = gifts.reduce((s, g) => s + g.amount, 0);
  const ladder = useMemo(() => [...copy.ladder].sort((a, b) => a.at - b.at), [copy.ladder]);
  const level = useMemo(() => {
    const ci = Math.max(0, ladder.map((l) => total >= l.at).lastIndexOf(true));
    const current = ladder[ci], next = ladder[ci + 1];
    return { ci, current, next, share: next ? Math.max(0, Math.min(1, (total - current.at) / (next.at - current.at))) : 1 };
  }, [ladder, total]);
  const byFund = useMemo(() => {
    const m = new Map<string, number>();
    gifts.forEach((g) => m.set(g.fund, (m.get(g.fund) ?? 0) + g.amount));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [gifts]);

  const begin = () => { setStep(0); setFund(copy.funds[0]); setAmount(250); setOnBehalf(""); setOpen(true); };
  const give = () => {
    if (!amount || amount <= 0) return;
    setGifts((p) => [{ id: `g${Date.now()}`, fund, on: "Today", who: onBehalf.trim() ? `On behalf of ${onBehalf.trim()}` : "Myself", amount }, ...p]);
    setGiven(amount);
    setStep(3);
  };

  const titles: [string, string][] = [
    ["Where should it go?", `Choose a fund. Every gift goes through ${copy.club}.`],
    ["Choose your gift", "Type an amount or pick one."],
    ["Review your gift", "Nothing is charged yet. Check the details, then give."],
    ["Thank you!", `Your gift to ${copy.club} is in.`],
  ];
  const cta = step === 0 ? <Button size="lg" onClick={() => setStep(1)}>Continue</Button>
    : step === 1 ? <Button size="lg" disabled={!amount || amount < 1} onClick={() => setStep(2)}>Continue</Button>
    : step === 2 ? <Button size="lg" onClick={give}>Give {amount ? usd(amount) : ""}</Button>
    : <><Button size="lg" variant="tertiary" onClick={begin}>Give again</Button><Button size="lg" onClick={() => setOpen(false)}>Done</Button></>;

  const flow = (
    <FlowShell compact step={step + 1} total={4} title={titles[step][0]} sub={titles[step][1]} cta={cta} onBack={step === 0 || step === 3 ? undefined : () => setStep(step - 1)}
      note={step === 2 ? "Demo gift: no card is charged." : undefined}>
      {step === 0 && (
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="Fund">
          {copy.funds.map((f) => {
            const on = fund === f;
            return (
              <button key={f} type="button" role="radio" aria-checked={on} onClick={() => setFund(f)}
                className={cn(pressable, "flex min-h-[60px] items-center gap-3 rounded-[20px] bg-secondary/70 px-3.5 py-2 text-left", on && "bg-[var(--t)]/10 shadow-[inset_0_0_0_2px_var(--t)]")}>
                <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--t)]/14 text-[var(--t-ui)]"><HandHeart weight="bold" className="size-5" /></span>
                <span className="min-w-0 flex-1 truncate text-[16px] font-semibold tracking-[-0.015em]">{f}</span>
                {on && <Check weight="bold" aria-hidden className="size-5 text-[var(--t-ui)]" />}
              </button>
            );
          })}
        </div>
      )}
      {step === 1 && (
        <>
          <div className="pt-1"><BigAmount label="Gift amount" value={amount} onChange={setAmount} min={1} max={100000} /></div>
          <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Suggested gifts">
            {PRESETS.map((q) => <Button key={q} size="md" variant={amount === q ? "primary" : "secondary"} onClick={() => setAmount(q)}>{usd(q)}</Button>)}
          </div>
          <div className="grid gap-2"><Label htmlFor="gift-for">On behalf of (optional)</Label><Input id="gift-for" value={onBehalf} onChange={(e) => setOnBehalf(e.target.value)} placeholder="A name for the receipt" /></div>
        </>
      )}
      {step === 2 && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col items-center gap-1 rounded-[24px] bg-secondary/70 py-6 text-center">
            <p className="text-[14px] text-ink2">Your gift</p>
            <p className="text-[48px] font-semibold leading-none tracking-[-0.04em] tabular-nums">{amount ? usd(amount) : "$0"}</p>
          </div>
          <dl className="flex flex-col divide-y divide-border rounded-[20px] bg-secondary/50 px-4 text-[15px]">
            {[["Fund", fund], ["Given by", onBehalf.trim() ? `${onBehalf.trim()} (through you)` : "You"], ["Receipt", "Emailed right away"]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-3"><dt className="text-ink2">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
            ))}
          </dl>
        </div>
      )}
      {step === 3 && (
        <>
          <div className="my-auto flex flex-col items-center gap-4 text-center">
            <div className="size-24"><After ms={280}><StatusMark tone="success" size={96} label="" /></After></div>
            <div className="flex flex-col items-center gap-1">
              <p className="text-[15px] text-ink2">You gave</p>
              <CountUp value={given} className="text-[48px] font-semibold leading-none tracking-[-0.04em]" />
            </div>
            <p className="max-w-[28ch] text-balance text-[15px] leading-snug text-ink2">{fund}</p>
          </div>
          <Tracker steps={[
            { title: "Gift received", sub: "Your gift is recorded.", state: "done" },
            { title: "Receipt on its way", sub: "We’re emailing your tax receipt.", state: "now" },
            { title: `${copy.short} gets it`, sub: `It goes straight to ${copy.club}.`, state: "next" },
          ]} />
        </>
      )}
    </FlowShell>
  );

  return (
    <div className="flex flex-col gap-8 sm:gap-10">
      <PageHead title="Giving">Gifts to {copy.club} and the funds behind {copy.short} athletics, with the tax receipt for each. Giving levels count dollars given, and are separate from the points you earn on tickets.</PageHead>

      {/* the hero: the year so far, and the ladder */}
      <motion.section aria-label="Your giving" initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE_OUT }}
        className="relative isolate overflow-hidden rounded-[28px] p-5 sm:p-7" style={{ background: "var(--t)", color: "var(--on-t)" }}>
        <span aria-hidden className="absolute inset-0 -z-10 opacity-[.08]" style={{ backgroundImage: "repeating-linear-gradient(115deg,currentColor 0 2px,transparent 2px 22px)" }} />
        <span aria-hidden className="absolute -right-24 -top-28 -z-10 size-72 rounded-full opacity-15 blur-3xl" style={{ background: "var(--on-t)" }} />
        {t && <img aria-hidden src={t.logo} alt="" className="absolute -bottom-10 -right-8 -z-10 size-48 rotate-[-12deg] rounded-full object-contain opacity-[.10] grayscale" />}

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[15px] opacity-80">Given this year</p>
            <p className="mt-1 text-[clamp(36px,5vw,52px)] font-semibold leading-none tracking-[-0.04em]"><CountUp whole value={total} /></p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-4 text-[15px] font-semibold" style={{ background: "color-mix(in srgb,var(--on-t) 16%,transparent)" }}>
            <span className="inline-grid size-7 place-items-center rounded-full" style={{ background: "var(--on-t)", color: "var(--t)" }}><HandHeart weight="fill" className="size-4" /></span>
            {total > 0 ? level.current.name : "Not yet"}
          </span>
        </div>

        {total > 0 ? <GivingLadder ladder={ladder} total={total} reduce={!!reduce} /> : <p className="mt-6 max-w-[46ch] text-[15px] opacity-90">Support {copy.club}. Your first gift starts your giving level, and every gift comes with a tax receipt.</p>}

        <div className="mt-5 flex flex-wrap gap-2">
          <Button className="max-sm:w-full" style={{ "--button-bg": "var(--on-t)", "--button-bg-hover": "var(--on-t)", "--button-bg-pressed": "var(--on-t)", "--button-fg": "var(--t)" } as React.CSSProperties} onClick={begin}><HandHeart weight="bold" />Make a gift</Button>
          <Button className="max-sm:w-full" style={{ "--button-bg": "color-mix(in srgb,var(--on-t) 16%,transparent)", "--button-bg-hover": "color-mix(in srgb,var(--on-t) 24%,transparent)", "--button-bg-pressed": "color-mix(in srgb,var(--on-t) 28%,transparent)", "--button-fg": "var(--on-t)" } as React.CSSProperties} disabled={gifts.length === 0} onClick={() => toast("Your tax receipts are on their way to your email")}><DownloadSimple weight="bold" />Export tax receipts</Button>
        </div>
      </motion.section>

      {byFund.length > 0 && (
        <section aria-label="Where your gifts went" className="flex flex-col gap-3">
          <h2 className="px-1 text-[clamp(20px,2.2vw,24px)] font-semibold tracking-[-0.02em]">Where it went</h2>
          <ul className="flex flex-col gap-4 rounded-[28px] bg-secondary/60 p-5 sm:p-6">
            {byFund.map(([name, sum], i) => (
              <li key={name} className="md:grid md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_5rem] md:items-center md:gap-5">
                <div className="flex items-baseline justify-between gap-3 text-[15px] md:contents"><span className="font-medium">{name}</span><span className="font-semibold tabular-nums md:order-3 md:text-right">{usd(sum)}</span></div>
                <div className="mt-2 h-2 overflow-hidden md:mt-0 md:order-2 rounded-full bg-foreground/10">
                  <motion.span className="block h-full origin-left rounded-full" style={{ background: "var(--t-ui)", width: `${(sum / total) * 100}%` }} initial={reduce ? false : { scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.1 * i }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Gifts" className="flex flex-col gap-3">
        <h2 className="px-1 text-[clamp(20px,2.2vw,24px)] font-semibold tracking-[-0.02em]">Your gifts</h2>
        {gifts.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon"><HandHeart weight="bold" /></EmptyMedia>
              <EmptyTitle>No gifts yet</EmptyTitle>
              <EmptyDescription>{copy.club} gifts you make will show up here.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="flex flex-col gap-2">
            {gifts.map((g) => (
              <li key={g.id} className="flex items-center gap-3 rounded-[24px] bg-secondary/60 p-3.5 pr-4">
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-[14px]" style={{ background: "var(--t)", color: "var(--on-t)" }}><HandHeart weight="fill" className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-[16px] font-semibold leading-snug tracking-[-0.01em]">{g.fund}</p>
                  <p className="text-[13.5px] leading-snug text-foreground/70">{g.on} · {g.who}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-[17px] font-semibold tabular-nums">{usd(g.amount)}</span>
                  <button type="button" onClick={() => toast("Your receipt is on its way to your email")} className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--t-ui)] underline-offset-2 hover:underline"><Receipt weight="bold" className="size-3.5" />Receipt</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ResponsiveSheet open={open} onOpenChange={setOpen} title="Make a gift" description="A short guided gift. Nothing is charged until the last step." bare narrow>
        {/* the sheet is drawn outside the team frame, so it brings the team theme with it */}
        <div className="flex min-h-0 flex-1 flex-col" data-team-vars style={teamVars(team)}>
          <SheetPage scroll={false} className="md:[--sheet-x:1.5rem] md:[--sheet-top:1.5rem]">{flow}</SheetPage>
        </div>
      </ResponsiveSheet>
    </div>
  );
}
