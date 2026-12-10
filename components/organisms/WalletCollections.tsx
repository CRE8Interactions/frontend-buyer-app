"use client";

/**
 * Wallet collections: Packages, Flex packs and Access passes, each a list with an
 * empty state and a detail view. Demo data (lib/walletDemo). Library parts and tokens only.
 */

import { useEffect, useState } from "react";
import { useShowCode } from "@/lib/useShowCode";
import { motion, useReducedMotion } from "framer-motion";
import NumberFlow from "@number-flow/react";
import { ArrowBendUpRight, ArrowLeft, CaretRight, Check, Package, QrCode, Ticket, PaperPlaneTilt, Lightning, IdentificationCard } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HoldButton } from "@/components/ui/hold-button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from "@/components/ui/item";
import { Status } from "@/components/ui/status";
import { ResponsiveDialog } from "@/components/organisms/WalletParts";
import { FlyerSheet, SquareArt } from "@/components/organisms/WalletFlyer";
import { WalletQr } from "@/components/organisms/WalletPass";
import { deckColour } from "@/lib/flex-deck";
import { EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import {
  ACCESS_PASSES, EVENTS, FLEX_PACKS, PACKAGES, demoLog, imageFor, type WalletFlex, type WalletGame, type WalletPackage, type WalletPassCard, type WalletTone,
} from "@/lib/walletDemo";

export type CollectionKind = "packages" | "flex" | "passes";

const TONE: Record<WalletTone, string> = {
  navy: "bg-[var(--navy)] text-white",
  seat: "bg-seat text-white",
  feature: "bg-feature text-white",
  card: "bg-secondary text-foreground",
};
/* 44px targets on touch screens, the compact size with a mouse */
const TOUCH = "[@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11";
const H2 = "text-balance text-[clamp(24px,3vw,34px)] font-semibold leading-[1.1] tracking-[-0.02em]";

const GAME_STATE = {
  upcoming: { label: "Upcoming", color: "warning" },
  attended: { label: "Attended", color: "neutral" },
  transferred: { label: "Transferred", color: "info" },
} as const;

function Back({ onClick, label }: { onClick: () => void; label: string }) {
  return <Button variant="ghost" size="sm" className="self-start" onClick={onClick}><ArrowLeft weight="bold" /> {label}</Button>;
}

function EmptyList({ icon: Icon, title, text }: { icon: typeof Ticket; title: string; text: string }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon"><Icon weight="bold" /></EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{text}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/* ---------------------------------------------------------------------------------------------
   Packs and passes, one design language: a full-width hero (the pack's picture, or its colour), what is left in big numbers,
   one segmented bar, then what to do next, and the whole season as a rail you can read down. Everything arrives in one
   staggered rise, the bar fills, the number rolls up. Phone first: a single column that reads top to bottom.
   --------------------------------------------------------------------------------------------- */

/* fills the sheet between its own paddings (--sheet-x), so a pack or pass sits on the same lines as the ticket */
const SHEET = "flex w-full flex-col gap-6 pb-[calc(8px+env(safe-area-inset-bottom))]";

/** The page rises as one piece: each block a beat after the last. Still for reduced motion. */
function Rise({ children, className }: { children: React.ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={className} initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: reduce ? 0 : 0.07 } } }}>
      {children}
    </motion.div>
  );
}
function Beat({ children, className }: { children: React.ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={className} variants={reduce ? {} : { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE_OUT } } }}>
      {children}
    </motion.div>
  );
}

/** The top of every pack and pass: its picture full width under a deep gradient (a colour and a big mark when it has none), the season and state as glass chips, the name large. */
function Hero({ img, tone, bg, mark, season, state, title, sub }: { img?: string | null; tone: WalletTone; bg?: string; mark: React.ReactNode; season: string; state: React.ReactNode; title: string; sub: string }) {
  return (
    <div className={cn("relative isolate flex min-h-[280px] flex-col justify-between overflow-hidden rounded-[32px] p-5 text-white sm:min-h-[320px] sm:p-7", !img && !bg && TONE[tone])} style={!img && bg ? { background: bg } : undefined}>
      {img ? <img src={img} alt="" decoding="async" className="absolute inset-0 -z-20 size-full scale-105 object-cover" /> : <span aria-hidden className="absolute -right-6 -top-10 -z-20 text-[220px] font-semibold leading-none tracking-[-0.06em] opacity-[0.14]">{mark}</span>}
      <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/30 to-black/10" />
      <div className="flex items-center justify-between gap-3">
        <span className="rounded-full bg-black/35 px-3.5 py-1.5 text-[14px] font-medium backdrop-blur-md">{season}</span>
        <span className="rounded-full bg-black/35 px-3.5 py-1.5 text-[14px] font-medium backdrop-blur-md">{state}</span>
      </div>
      <div>
        <h2 className="text-balance text-[clamp(30px,8vw,42px)] font-semibold leading-[1.02] tracking-[-0.04em]">{title}</h2>
        <p className="mt-2 text-[16px] text-white/80">{sub}</p>
      </div>
    </div>
  );
}


/* Team art the season pages already ship (public/teams): an opponent gets its card where there is one, its initials where not. */
const TEAM_CARD: [RegExp, string][] = [
  [/liberty/i, "/teams/liberty-flames-card.png"], [/jacksonville/i, "/teams/jax-state-card.png"], [/delaware/i, "/teams/delaware-blue-hens-card.png"],
  [/mercyhurst/i, "/teams/mercyhurst-card.png"], [/new mexico\b(?! state)|lobos/i, "/teams/new-mexico-lobos-card.png"],
];
const opponentOf = (title: string) => title.replace(/^(vs\.?|at)\s+/i, "");
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/** The opponent as a square: their card, or their initials on a soft tile. */
function Opponent({ title, className }: { title: string; className?: string }) {
  const name = opponentOf(title);
  const src = TEAM_CARD.find(([re]) => re.test(name))?.[1];
  return src
    ? <img src={src} alt="" decoding="async" className={cn("shrink-0 rounded-[14px] object-cover", className)} />
    : <span aria-hidden className={cn("flex shrink-0 items-center justify-center rounded-[14px] bg-secondary text-[14px] font-semibold tracking-[0.04em] text-ink2", className)}>{initialsOf(name)}</span>;
}

/**
 * The flex pack's stage, the one the buy page uses: its deck of vouchers fanned in the pack's colour (the colour read from
 * its name, as there). A redeemed voucher drops out of the fan, so the deck is what you have left. It fans out a little
 * further when you hover or press it.
 */
function DeckHero({ name, blurb, venue, vouchers }: { name: string; blurb: string; venue: string; vouchers: { id: string; redeemed?: string }[] }) {
  const reduce = useReducedMotion();
  const tint = deckColour(blurb, name) ?? { t: "#8c1d40", t2: "#c2415f", on: "#fff" };
  const n = Math.min(Math.max(vouchers.length, 2), 8);
  return (
    <div className="overflow-hidden rounded-[32px] bg-card md:flex md:h-full">
      <motion.div className="relative grid h-[230px] items-end justify-items-center overflow-hidden sm:h-[270px] md:h-auto md:min-h-[230px] md:w-[42%] md:shrink-0" initial="rest" animate="rest" whileHover="hover" whileTap="hover"
        style={{ background: `radial-gradient(70% 90% at 50% 105%, ${tint.t}66, transparent 70%), linear-gradient(180deg, ${tint.t}22, transparent)` }}>
        <div className="relative mb-10 h-[150px] w-[104px] sm:mb-12 sm:h-[172px] sm:w-[120px]" aria-hidden>
          {Array.from({ length: n }, (_, k) => {
            const a = (k - (n - 1) / 2) * (n > 5 ? 5.5 : 8);
            const spent = !!vouchers[k]?.redeemed;
            return (
              <motion.i key={k} className="absolute inset-0 rounded-[18px]"
                style={{ transformOrigin: "50% 135%", background: `linear-gradient(170deg, ${tint.t2}, ${tint.t})`, boxShadow: "0 0 0 1px rgba(0,0,0,.22), 0 10px 24px rgba(0,0,0,.28)" }}
                variants={{ rest: { rotate: a, y: spent ? 30 : 0, opacity: spent ? 0.35 : 1 }, hover: { rotate: a * 1.5, y: spent ? 34 : -6, opacity: spent ? 0.35 : 1 } }}
                initial={reduce ? false : { rotate: 0, y: 18, opacity: 0 }} animate={{ rotate: a, y: spent ? 30 : 0, opacity: spent ? 0.35 : 1 }}
                transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 26, delay: k * 0.03 }}>
                <span className="absolute inset-[9px] rounded-[11px] border-[1.5px] border-dashed" style={{ borderColor: `${tint.on}66` }} />
                <span className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ boxShadow: `inset 0 0 0 2px ${tint.on}99, inset 0 0 0 11px transparent, inset 0 0 0 17px ${tint.on}99` }} />
              </motion.i>
            );
          })}
        </div>
      </motion.div>
      <div className="p-5 sm:p-7 md:flex md:flex-1 md:flex-col md:justify-center">
        <p className="text-[15px] font-medium text-ink2">Flex pack</p>
        <h2 className="mt-1 text-balance text-[clamp(28px,7vw,38px)] font-semibold leading-[1.04] tracking-[-0.035em]">{name.replace(/-/g, "\u2011")}</h2>
        <p className="mt-2 text-[16px] text-ink2">{blurb} · {venue}</p>
        <div className="mt-5 flex flex-col gap-2.5">
          <p className="flex items-baseline gap-2"><span className="text-[44px] font-semibold leading-none tracking-[-0.05em] tabular-nums">{vouchers.filter((v) => !v.redeemed).length}</span><span className="text-[17px] font-medium">of {vouchers.length} credits left</span></p>
          <div aria-hidden className="flex gap-1.5">{vouchers.map((v) => <span key={v.id} className={cn("h-2.5 min-w-6 flex-1 rounded-full", v.redeemed ? "bg-foreground/12" : v.id === vouchers.find((x) => !x.redeemed)?.id ? "" : "bg-foreground/30")} style={!v.redeemed && v.id === vouchers.find((x) => !x.redeemed)?.id ? { background: tint.t } : undefined} />)}</div>
        </div>
      </div>
    </div>
  );
}

const dayParts = (date: string): [string, string] => {
  const m = date.match(/([A-Za-z]{3})\s+(\d{1,2})$/);
  return m ? [m[1], String(Number(m[2]))] : ["", ""];
};



function CodeDialog({ game, sub, code, onClose }: { game: WalletGame | null; sub: string; code: string; onClose: () => void }) {
  return (
    <ResponsiveDialog open={!!game} onOpenChange={(o) => !o && onClose()} align="center" title={game?.title} description={`${game?.date} · ${sub}`}
      footer={<Button variant="secondary" fullWidth onClick={onClose}>Close</Button>}>
      <WalletQr code={code} className="aspect-square w-[min(72vw,260px)]" />
      <span className="text-[14px] tracking-[0.06em] text-ink2">{game?.codeSeat ?? game?.seat}</span>
    </ResponsiveDialog>
  );
}

/* ---------- Packages ---------- */
/** `onOpenGame` opens the game's own ticket (a code for each seat); it says whether it could, else a single code is shown here */
export function PackageDetail({ pkg, onBack, onTransfer, onOpenGame, onSendGame }: { pkg: WalletPackage; onBack?: () => void; onTransfer?: (name: string) => void; onOpenGame?: (g: WalletGame) => boolean; /** send one game of the package to someone */ onSendGame?: (g: WalletGame) => void }) {
  const left = pkg.games.filter((g) => g.state === "upcoming").length;
  const next = pkg.games.find((g) => g.state === "upcoming");
  const [code, setCode] = useState<WalletGame | null>(null);
  const img = pkg.image ?? imageFor(pkg.name) ?? imageFor(pkg.venue);
  return (
    <Rise className={SHEET}>
      {onBack && <Beat><Back onClick={onBack} label="All packages" /></Beat>}
      <Beat>
        <Hero img={img} tone={pkg.tone} mark={pkg.initials} season={pkg.season} state={pkg.transferred ? "Transferred" : `${left} left`} title={pkg.name} sub={`${pkg.venue} · ${pkg.games.length} home games`} />
      </Beat>
      <Beat><SeasonOverview games={pkg.games} action={<Button size="md" variant="secondary" disabled={!!pkg.transferred} onClick={() => onTransfer?.(pkg.name)}><PaperPlaneTilt weight="bold" /> Transfer all</Button>} onSend={pkg.transferred ? undefined : onSendGame} onOpen={pkg.transferred ? undefined : (g) => { if (!onOpenGame?.(g)) setCode(g); }} /></Beat>
      <CodeDialog game={code} sub={pkg.name} code={code?.code ?? `BT-PKG-${pkg.id}-${code?.id}`} onClose={() => setCode(null)} />
    </Rise>
  );
}

/* ---------- Flex packs ---------- */

/** A voucher as one row of a list: its number, what it is good for, and the one thing to do with it. Redeemed ones are quiet. Only the next voucher's
    button is green; the others are plain, so the list reads as one thing to do, not four. */
/** The season, said plainly: how many are left, three small counts (yours to use, sent on, attended), and then the games in order on one line down the page.
    The next game is filled, games ahead are numbered outlines, attended ones fade, and a game you sent on steps off to the side with who has it.
    Each game still yours has its own "Show code". A long season shows eight from the next one on, the rest behind a button. */
function SeasonOverview({ games: all, unit = "games", action, onOpen, onSend }: { games: WalletGame[]; unit?: string; action?: React.ReactNode; /** open a game's own ticket; without it a game has no button */ onOpen?: (g: WalletGame) => void; /** send one game on; without it a game has no Send */ onSend?: (g: WalletGame) => void }) {
  const showCode = useShowCode();
  const ahead = all.filter((g) => g.state === "upcoming");
  const sentN = all.filter((g) => g.state === "transferred").length;
  const doneN = all.filter((g) => g.state === "attended").length;
  const nextId = ahead[0]?.id;
  const [v, setV] = useState(0);
  useEffect(() => { const t = setTimeout(() => setV(ahead.length), 250); return () => clearTimeout(t); }, [ahead.length]);
  const [open, setOpen] = useState(false);
  const LIMIT = 8;
  const start = Math.max(0, all.findIndex((g) => g.id === nextId));
  const games = all.length > LIMIT && !open ? all.slice(start, start + LIMIT) : all;
  const reached = Math.max(0, games.findIndex((g) => g.id === nextId));
  const stat = (icon: React.ReactNode, n: number, label: string, tone: string) => (
    <div className="flex items-center gap-3 rounded-[20px] bg-card px-3.5 py-3">
      <span aria-hidden className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", tone)}>{icon}</span>
      <div className="min-w-0">
        <p className="text-[22px] font-semibold leading-none tracking-[-0.02em] tabular-nums">{n}</p>
        <p className="mt-1 truncate text-[13.5px] leading-none text-foreground/70">{label}</p>
      </div>
    </div>
  );
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <p className="flex items-baseline gap-2">
          <NumberFlow value={v} className="text-[clamp(36px,5vw,44px)] font-semibold leading-none tracking-[-0.04em] tabular-nums" />
          <span className="text-[17px] font-semibold tracking-[-0.015em]">{ahead.length === 0 ? `of ${all.length} ${unit}, none left` : `of ${all.length} ${unit} left`}</span>
        </p>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-3">
        {stat(<Ticket weight="bold" className="size-4" />, ahead.length, "Yours to use", "bg-primary text-white")}
        {stat(<ArrowBendUpRight weight="bold" className="size-4" />, sentN, "Sent to others", "bg-foreground text-background")}
        {stat(<Check weight="bold" className="size-4" />, doneN, "Attended", "bg-foreground/12 text-foreground/70")}
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="text-[19px] font-semibold tracking-[-0.02em]">The season</h3>
        <ol className="flex flex-col">
          {games.map((g, i) => {
            const [mon, day] = dayParts(g.date);
            const next = g.id === nextId;
            const done = g.state === "attended";
            const sent = g.state === "transferred";
            return (
              <li key={g.id} className={cn("relative flex flex-wrap gap-x-4 gap-y-3 pb-6 last:pb-0", sent && "pl-8")}>
                {/* the season runs straight down; a game you sent on steps off to the side and the line carries on past it */}
                {i < games.length - 1 && <span aria-hidden className={cn("absolute left-[15px] w-0.5", sent ? "top-0 h-full" : "top-9 h-[calc(100%-2.25rem)]", i < reached && nextId ? "rounded-full bg-primary/30" : "border-l-2 border-dashed border-foreground/15")} />}
                {sent && <span aria-hidden className="absolute left-[15px] top-0 h-[18px] w-[17px] rounded-bl-[12px] border-b-2 border-l-2 border-foreground/25" />}
                <span aria-hidden className={cn("relative z-10 mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full text-[14px] font-semibold tabular-nums",
                  next ? "bg-primary text-white shadow-[0_0_0_5px_color-mix(in_srgb,var(--color-primary)_20%,transparent)]" : done ? "bg-foreground/10 text-foreground/70" : sent ? "bg-foreground text-background" : "bg-card text-foreground/80 shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--color-foreground)_18%,transparent)]")}>
                  {done ? <Check weight="bold" className="size-4" /> : sent ? <ArrowBendUpRight weight="bold" className="size-4" /> : all.indexOf(g) + 1}
                </span>
                <Opponent title={g.title} className="size-11" />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="break-words text-[14px] text-foreground/70">{mon} {day}{next ? <span className="font-medium text-foreground"> · Next up</span> : done ? " · Attended" : sent ? ` · Sent to ${g.to ?? "someone"}` : ""}</p>
                  <p className="text-[18px] font-medium leading-snug tracking-[-0.01em]">{g.title}</p>
                  <p className="text-[15px] text-foreground/70">{g.seat}</p>
                </div>
                {(onOpen || onSend) && g.state === "upcoming" && (
                  <div className="flex shrink-0 items-center gap-2 self-center max-sm:basis-full max-sm:pl-12">
                    {onSend && <Button size="md" variant="tertiary" onClick={() => onSend(g)}><PaperPlaneTilt weight="bold" />Transfer</Button>}
                    {onOpen && <Button size="md" variant={next ? "primary" : "secondary"} onClick={() => onOpen(g)}><QrCode weight="bold" />{showCode ? "Show code" : "View ticket"}</Button>}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {all.length > LIMIT && <Button variant="tertiary" className="self-start" onClick={() => setOpen((o) => !o)}>{open ? "Show fewer games" : `Show all ${all.length} games`}</Button>}
      </div>
    </div>
  );
}

/** a voucher's 6-digit code: the one the account sends, else a steady stand-in made from the pack and voucher ids */
const voucherCode = (packId: string, v: { id: string; code?: string }) => v.code ?? String(100000 + ((packId + v.id).split("").reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 900000));

/** One voucher, as a row: its number, its code, and the two things to do with it. A used one says where it went. */
function Voucher({ n, code, redeemed, first, onCode }: { n: number; code: string; redeemed?: string; first?: boolean; onCode: () => void }) {
  const showCode = useShowCode();
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
      <span aria-hidden className={cn("flex size-11 shrink-0 items-center justify-center rounded-full text-[18px] font-semibold tabular-nums", redeemed ? "bg-foreground/8 text-ink2" : "bg-secondary")}>{n}</span>
      <div className="min-w-0 flex-1 basis-48">
        <p className={cn("text-[20px] font-semibold leading-tight tracking-[0.06em] tabular-nums", redeemed && "text-ink2 line-through decoration-1")}>{code.slice(0, 3)} {code.slice(3)}</p>
        <p className={cn("mt-0.5 text-[15px] leading-snug", redeemed ? "text-ink2" : "text-foreground/70")}>{redeemed ? `Redeemed · ${redeemed}` : `Voucher ${n} · redeemed at the box office`}</p>
      </div>
      {redeemed ? <Check weight="bold" aria-label="Redeemed" className="size-5 shrink-0 text-ink2" /> : (
        <Button size="md" variant={first ? "primary" : "secondary"} onClick={onCode}><QrCode weight="bold" />{showCode ? "Show code" : "View ticket"}</Button>
      )}
    </li>
  );
}

export function FlexDetail({ pack, onBack }: { pack: WalletFlex; onBack?: () => void }) {
  const [show, setShow] = useState<string | null>(null);
  const vouchers = pack.vouchers;
  return (
    <Rise className={SHEET}>
      {onBack && <Beat><Back onClick={onBack} label="All flex packs" /></Beat>}
      <Beat><DeckHero name={pack.name} blurb={pack.blurb} venue={pack.venue} vouchers={vouchers} /></Beat>
      <Beat>
        <ul className="divide-y divide-border overflow-hidden rounded-[28px] bg-card">
          {vouchers.map((v, i) => <Voucher key={v.id} n={i + 1} code={voucherCode(pack.id, v)} redeemed={v.redeemed} first={i === vouchers.findIndex((x) => !x.redeemed)} onCode={() => setShow(v.id)} />)}
        </ul>
      </Beat>
      {/* the voucher's own code, for the box office to scan or read out */}
      {(() => {
        const v = vouchers.find((x) => x.id === show);
        const code = v ? voucherCode(pack.id, v) : "";
        return (
          <ResponsiveDialog open={!!v} onOpenChange={(o) => !o && setShow(null)} align="center" title={v?.label} description={`${pack.name} · good for any home game`}
            footer={<Button variant="secondary" fullWidth onClick={() => setShow(null)}>Close</Button>}>
            <WalletQr code={`BT-FLEX-${pack.id}-${code}`} className="aspect-square w-[min(72vw,240px)]" />
            <span className="text-[28px] font-semibold tabular-nums tracking-[0.12em]">{code.slice(0, 3)} {code.slice(3)}</span>
            <span className="max-w-[30ch] text-balance text-center text-[14px] text-ink2">Show this at the box office to trade it for a ticket to any available home game. It is marked redeemed once it is scanned.</span>
          </ResponsiveDialog>
        );
      })()}
    </Rise>
  );
}

/* ---------- Access passes ---------- */

/** The pass as a credential: its own colour and picture, the name, the code on a white plate (a scanner needs the light ground), tap to enlarge. A sheen crosses it once. */
function PassCredential({ pass, onEnlarge, live }: { pass: WalletPassCard; onEnlarge: () => void; live: boolean }) {
  const reduce = useReducedMotion();
  return (
    <div className="relative isolate overflow-hidden rounded-[32px] p-5 sm:p-7" style={{ background: pass.bg, color: pass.fg }}>
      {pass.cover && <img src={pass.cover} alt="" decoding="async" className="absolute inset-0 -z-10 size-full object-cover opacity-35" />}
      <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-black/45 via-black/15 to-black/60" />
      {!reduce && <motion.span aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/3 z-10 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent" initial={{ x: "-120%" }} animate={{ x: "520%" }} transition={{ duration: 1.4, ease: EASE_OUT, delay: 0.5 }} />}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[15px] font-medium opacity-80">{pass.season}</p>
          <h2 className="mt-1 text-balance text-[clamp(26px,7vw,34px)] font-semibold leading-[1.05] tracking-[-0.035em]">{pass.name}</h2>
        </div>
        <IdentificationCard weight="bold" className="size-7 shrink-0 opacity-80" />
      </div>
      <button type="button" disabled={!live} onClick={onEnlarge} aria-label="Enlarge the pass code"
        className={cn("mx-auto mt-6 block rounded-[22px] outline-none transition-transform duration-200 ease-[var(--e-out)] focus-visible:ring-2 focus-visible:ring-white", live ? "active:scale-[0.97]" : "opacity-40")}>
        <WalletQr code={pass.code} sweep={live} className="aspect-square w-[min(58vw,220px)] rounded-[22px] p-3" />
      </button>
      <p className="mt-4 text-center font-mono text-[14px] tracking-[0.12em] opacity-80">{pass.code}</p>
    </div>
  );
}

export function PassDetail({ pass, onBack, onTransfer }: { pass: WalletPassCard; onBack?: () => void; onTransfer?: (name: string) => void }) {
  const left = pass.games.filter((g) => g.state === "upcoming").length;
  const active = pass.status === "active";
  const next = pass.games.find((g) => g.state === "upcoming");
  const [code, setCode] = useState(false);
  return (
    <Rise className={SHEET}>
      {onBack && <Beat><Back onClick={onBack} label="All access passes" /></Beat>}
      <Beat><PassCredential pass={pass} live={active} onEnlarge={() => setCode(true)} /></Beat>
      <Beat><SeasonOverview games={pass.games} action={active ? <Button size="md" variant="secondary" onClick={() => onTransfer?.(pass.name)}><PaperPlaneTilt weight="bold" /> Transfer</Button> : undefined} /></Beat>
      <ResponsiveDialog open={code} onOpenChange={setCode} align="center" title={pass.name} description={pass.season}
        footer={<Button variant="secondary" fullWidth onClick={() => setCode(false)}>Close</Button>}>
        <WalletQr code={pass.code} className="aspect-square w-[min(72vw,260px)]" />
        <span className="text-[14px] tracking-[0.06em] text-ink2">{pass.code}</span>
      </ResponsiveDialog>
    </Rise>
  );
}

function PassFace({ pass, className }: { pass: WalletPassCard; className?: string }) {
  return (
    <div className={cn("relative flex flex-col justify-between gap-8 overflow-hidden rounded-[24px] p-6", className)} style={{ background: pass.bg, color: pass.fg }}>
      {pass.cover && <img src={pass.cover} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover opacity-60" />}
      <div className="relative flex items-start justify-between gap-3">
        <span className="text-[13px] font-medium uppercase tracking-[0.08em] opacity-80">{pass.season}</span>
        <IdentificationCard weight="bold" className="size-6 opacity-80" />
      </div>
      <div className="relative">
        <div className="text-[24px] font-semibold leading-tight tracking-[-0.02em]">{pass.name}</div>
        <div className="mt-1 text-[13px] opacity-80">{pass.games.length} games included</div>
      </div>
    </div>
  );
}

/* ---------- Lists ---------- */
export default function WalletCollections({ kind }: { kind: CollectionKind }) {
  const [open, setOpen] = useState<string | null>(null);
  const close = () => setOpen(null);

  if (kind === "packages") {
    if (!PACKAGES.length) return <EmptyList icon={Package} title="No packages yet" text="Season packages you buy will show up here." />;
    const pkg = PACKAGES.find((p) => p.id === open);
    if (pkg) return <PackageDetail pkg={pkg} onBack={close} />;
    return (
      <ItemGroup className="max-w-[720px] gap-3">
        {PACKAGES.map((p) => (
          <Item key={p.id} asChild variant="muted" className="rounded-[20px] p-4">
            <button type="button" onClick={() => setOpen(p.id)} className="text-left">
              <ItemMedia><span aria-hidden className={cn("flex size-12 items-center justify-center rounded-[12px] text-[15px] font-semibold", TONE[p.tone])}>{p.initials}</span></ItemMedia>
              <ItemContent>
                <ItemTitle className="text-[17px]">{p.name}</ItemTitle>
                <ItemDescription>{p.games.length} games · {p.venue}</ItemDescription>
              </ItemContent>
              <ItemActions>
                {p.transferred ? <Status color="info">Transferred</Status> : null}
                <CaretRight weight="bold" className="size-4 text-mute" />
              </ItemActions>
            </button>
          </Item>
        ))}
      </ItemGroup>
    );
  }

  if (kind === "flex") {
    if (!FLEX_PACKS.length) return <EmptyList icon={Lightning} title="No flex packs yet" text="Flex packs you buy will show up here." />;
    const pack = FLEX_PACKS.find((p) => p.id === open);
    if (pack) return <FlexDetail pack={pack} onBack={close} />;
    return (
      <ItemGroup className="max-w-[720px] gap-3">
        {FLEX_PACKS.map((p) => {
          const left = p.vouchers.filter((v) => !v.redeemed).length;
          return (
            <Item key={p.id} asChild variant="muted" className="rounded-[20px] p-4">
              <button type="button" onClick={() => setOpen(p.id)} className="text-left">
                <ItemMedia><span aria-hidden className="flex size-12 items-center justify-center rounded-[12px] bg-secondary"><Lightning weight="bold" className="size-5" /></span></ItemMedia>
                <ItemContent>
                  <ItemTitle className="text-[17px]">{p.name}</ItemTitle>
                  <ItemDescription>{p.blurb}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Status color={left ? "success" : "neutral"}>{left ? `${left} left` : "Used up"}</Status>
                  <CaretRight weight="bold" className="size-4 text-mute" />
                </ItemActions>
              </button>
            </Item>
          );
        })}
      </ItemGroup>
    );
  }

  if (!ACCESS_PASSES.length) return <EmptyList icon={IdentificationCard} title="No access passes yet" text="Access passes you buy will show up here." />;
  const pass = ACCESS_PASSES.find((p) => p.id === open);
  if (pass) return <PassDetail pass={pass} onBack={close} />;
  return (
    <div className="grid max-w-[720px] gap-4 sm:grid-cols-2">
      {ACCESS_PASSES.map((p) => (
        <button key={p.id} type="button" onClick={() => setOpen(p.id)} className="flex flex-col gap-3 text-left">
          <PassFace pass={p} className="min-h-[160px] w-full" />
          <div className="flex items-center justify-between px-1">
            <Status color={p.status === "active" ? "success" : "info"}>{p.status === "active" ? "Active" : "Transferred"}</Status>
            <CaretRight weight="bold" className="size-4 text-mute" />
          </div>
        </button>
      ))}
    </div>
  );
}
