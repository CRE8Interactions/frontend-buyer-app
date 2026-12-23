"use client";

import { useRef, useState } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { ArrowUpRight, CalendarBlank, Clock, DeviceMobile, DoorOpen, IdentificationBadge, MapPin, NavigationArrow, Tag, UsersThree } from "@phosphor-icons/react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ScrollShadow } from "@/components/ui/scroll-shadow";
import type { EventInfo } from "@/app/e/[slug]/[shortcode]/tickets/event";
import { useNow } from "./useNow";

/* The seat page's Details window (2026-11-28), in the calm grouped-list style of iOS Settings: the game and its date as a plain header with one status line, then
   short groups under small labels: when (the two times large, with a track from doors to the start), the venue (a small photo, the address, directions) and the things worth knowing (icon, title, one line).
   Above them one picture, the game page's poster in small (Matchup below). Opening the window the groups rise in one after another (critically damped springs;
   none with reduced motion).
   Library parts only (GroupedList, Item), at their shipped sizes, never restyled. No stage, no ticket shapes: the window is a quick reference next to the map, not a second front page. */

const CARD = "overflow-hidden rounded-[18px] bg-h-foreground/[0.05]";
const LABEL = "px-1 pb-3.5 text-[17px] font-semibold leading-none tracking-[-0.015em] text-h-foreground";

const until = (ms: number) => { const m = Math.max(1, Math.round(ms / 6e4)); const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60; return d ? `${d}d ${h}h` : h ? `${h}h ${mm}m` : `${mm}m`; };

export default function GameDetails({ info }: { info: EventInfo }) {
  const maps = `https://maps.google.com/?q=${encodeURIComponent(info.venue.maps)}`;
  const facts = [
    { Icon: DeviceMobile, title: "Mobile tickets", text: "In your wallet, scanned at the gate." },
    { Icon: Tag, title: info.fees ? "All-in prices" : "Fees at checkout", text: info.fees ? "Taxes and fees are in the price." : "You see the total before you pay." },
    ...(info.limit != null
      ? [
          {
            Icon: UsersThree,
            title: `Up to ${info.limit} an order`,
            text: "Seats you pick together stay together.",
          },
        ]
      : []),
    ...(info.age ? [{ Icon: IdentificationBadge, title: info.age, text: "Who can come to this one." }] : []),
  ];
  /* the lineup is the event's attractions from the API (in admin order); with none, the two sides. Home and Away are said only for the two sides. */
  const roleOf = (n: string) => (n === info.home.name ? "Home" : n === info.away.name ? "Away" : "");
  const acts = (info.lineup?.length ? info.lineup : [{ name: info.home.name, art: info.home.art }, { name: info.away.name, art: info.away.art }]).filter((a) => a.name).map((a) => ({ ...a, role: roleOf(a.name) }));

  const still = useReducedMotion() ?? false;
  const rise = (i: number) => (still ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { type: "spring" as const, bounce: 0, duration: 0.5, delay: 0.04 + i * 0.05 } });
  return (
    <div className="grid gap-11 pb-10 pt-3 text-h-foreground">{/* the body's own 8px plus 12px: the same 20px above the picture as at its sides */}
      <motion.div {...rise(0)}><Matchup info={info} still={still} /></motion.div>

      {/* the game and, right under it, where the evening stands (doors in 3h 47m): the one live line */}
      <motion.header className="-mt-6 grid gap-3 px-1" {...rise(1)}>
        <h2 className="m-0 text-balance text-[30px] font-semibold leading-[1.06] tracking-[-0.035em] [overflow-wrap:anywhere]">{info.name}</h2>
        {/* the date and the two times as quiet pills right under the name, then the countdown below them */}
        <ul className="m-0 mt-1 flex list-none flex-wrap gap-2 p-0">
          {[{ Icon: CalendarBlank, text: `${info.day}, ${info.date}` }, ...(info.doors ? [{ Icon: DoorOpen, text: `Doors ${info.doors}` }] : []), { Icon: Clock, text: `${info.verb} ${info.time}` }].map(({ Icon, text }) => (
            <li key={text} className="inline-flex items-center gap-1.5 rounded-full bg-h-foreground/[0.06] py-2 pe-3.5 ps-3 text-[15px] font-semibold leading-none tracking-[-0.005em]"><Icon weight="bold" className="size-[17px] text-[var(--t-ui,var(--t,var(--green)))]" aria-hidden />{text}</li>
          ))}
        </ul>
        <div className="mt-2"><Live info={info} /></div>
      </motion.header>

      {/* who is playing: the lineup as a row of cards you can swipe: a rounded-square logo, the name and the role beside it */}
      {acts.length ? (
        <motion.section aria-label="Lineup" {...rise(3)}>
          <h3 className={LABEL}>{acts.length > 2 || !acts.some((a) => a.role) ? "Lineup" : "Who's playing"}</h3>
          <ScrollShadow orientation="horizontal" size={28} hideScrollBar className="-mx-1">
            <ul className="m-0 flex list-none gap-2.5 p-1 pe-5">
              {acts.map((a, i) => (
                <li key={`${a.name}-${i}`} className="flex w-[236px] shrink-0 items-center gap-3.5 rounded-[22px] bg-h-foreground/[0.05] p-2.5 pe-4">
                  <span className="grid size-[60px] shrink-0 place-items-center overflow-hidden rounded-[16px] bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.06)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {a.art ? <img src={a.art} alt="" className="size-full object-cover" /> : <b className="text-[20px] font-semibold tracking-[-0.04em] text-neutral-700">{initials(a.name)}</b>}
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="line-clamp-2 text-[15px] font-semibold leading-tight tracking-[-0.01em] [overflow-wrap:anywhere]">{a.name}</span>
                    {a.role ? <span className="text-[14px] font-medium text-h-muted">{a.role}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </ScrollShadow>
        </motion.section>
      ) : null}

      {info.summary ? (
        <motion.section aria-label="About this game" {...rise(4)}>
          <h3 className={LABEL}>About this game</h3>
          <About text={info.summary} />
        </motion.section>
      ) : null}

      {/* the venue: a big square photo, the name and the address, and a Directions button (no seat count) */}
      <motion.section aria-label="Venue" {...rise(5)}>
        <h3 className={LABEL}>Venue</h3>
        <div className="flex items-stretch gap-4 rounded-[22px] bg-h-foreground/[0.05] p-3">
          {info.venue.photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={info.venue.photo} alt="" className="aspect-square size-[116px] shrink-0 rounded-[16px] object-cover max-[420px]:size-[96px]" />
            : <span className="grid aspect-square size-[116px] shrink-0 place-items-center rounded-[16px] bg-h-foreground/[0.06] max-[420px]:size-[96px]"><MapPin weight="bold" className="size-7 text-h-muted" aria-hidden /></span>}
          <div className="grid min-w-0 flex-1 content-between gap-3 py-0.5">
            <div className="grid gap-1">
              <b className="text-[18px] font-semibold leading-tight tracking-[-0.02em] [overflow-wrap:anywhere]">{info.venue.name}</b>
              <span className="text-[15px] leading-snug text-h-muted [overflow-wrap:anywhere]">{info.venue.address || info.venue.line}</span>
            </div>
            <Button asChild variant="secondary" size="sm" className="w-fit">
              <a href={maps} target="_blank" rel="noopener noreferrer"><NavigationArrow weight="bold" className="-scale-x-100" aria-hidden />Directions</a>
            </Button>
          </div>
        </div>
      </motion.section>

      {/* good to know: four small tiles, two across (an odd one out takes the whole row) */}
      <motion.section aria-label="Good to know" {...rise(6)}>
        <h3 className={LABEL}>Good to know</h3>
        <ul className="m-0 grid list-none grid-cols-2 gap-2.5 p-0 [&>:last-child:nth-child(odd)]:col-span-2">
          {facts.map(({ Icon, title, text }) => (
            <li key={title} className="grid content-start gap-3 rounded-[20px] bg-h-foreground/[0.05] p-4">
              <span className="grid size-9 place-items-center rounded-full bg-h-surface text-[var(--t-ui,var(--t,var(--green)))] shadow-[0_0_0_1px_color-mix(in_srgb,var(--h-foreground)_8%,transparent)]"><Icon weight="bold" className="size-[18px]" aria-hidden /></span>
              <span className="grid gap-0.5">
                <b className="text-[16px] font-semibold leading-tight tracking-[-0.01em]">{title}</b>
                <span className="text-[15px] leading-snug text-h-muted">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </motion.section>

      {info.org.slug ? (
        <motion.div {...rise(7)}>
          <Link href={`/${info.org.slug}/`} className="flex items-center gap-3 rounded-[20px] p-3 text-h-foreground no-underline shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--h-foreground)_12%,transparent)] hover:bg-h-foreground/[0.04]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={info.org.logo} alt="" className="size-10 rounded-[12px] bg-white object-contain p-1 shadow-[0_0_0_1px_rgb(0_0_0/0.06)]" />
            <span className="min-w-0 flex-1 text-[16px] font-semibold">More from {info.org.name}</span>
            <ArrowUpRight weight="bold" className="size-4 text-h-muted" aria-hidden />
          </Link>
        </motion.div>
      ) : null}
    </div>
  );
}

/* a live countdown under the title, ticking each second, in figures a little smaller than the headline: to the doors, then to the start; "Underway" once it has begun */
function Live({ info }: { info: EventInfo }) {
  const now = useNow(true);
  const start = +new Date(info.startISO), doors = info.doorsISO ? +new Date(info.doorsISO) : null;
  if (now === null) return <div aria-hidden className="h-[58px]" />; // the room it takes, so the page does not jump when the clock starts
  if (now >= start) return <p className="m-0 flex items-center gap-2 text-[18px] font-semibold" aria-live="polite"><span aria-hidden className="size-2 rounded-full bg-[var(--t,var(--green))] motion-safe:animate-pulse" />Underway</p>;
  const toDoors = doors !== null && now < doors, target = toDoors ? doors! : start, open = doors !== null && now >= doors;
  const t = Math.max(0, Math.floor((target - now) / 1000)), d = Math.floor(t / 86400), h = Math.floor((t % 86400) / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  const parts: [string, string][] = [...(d ? [[String(d), "d"] as [string, string]] : []), [String(h).padStart(d ? 2 : 1, "0"), "h"], [String(m).padStart(2, "0"), "m"], [String(sec).padStart(2, "0"), "s"]];
  return (
    <div className="grid gap-1.5">
      <p className="m-0 flex items-center gap-2 text-[15px] font-medium text-h-muted"><span aria-hidden className={`size-2 rounded-full ${open ? "bg-[var(--t,var(--green))] motion-safe:animate-pulse" : "bg-h-foreground/30"}`} />{open ? "Doors are open" : null}{open ? " · " : null}{toDoors ? "Doors open in" : `${info.verb} in`}</p>
      <p role="timer" aria-label={`${toDoors ? "Doors open" : info.verb} in ${parts.map(([n, u]) => n + u).join(" ")}`} className="m-0 flex items-baseline gap-4 tabular-nums text-h-foreground">
        {parts.map(([n, u]) => <span key={u} aria-hidden className="flex items-baseline gap-1"><b className="text-[28px] font-semibold leading-none tracking-[-0.03em]">{n}</b><span className="text-[20px] font-semibold text-h-foreground/55">{u}</span></span>)}
      </p>
    </div>
  );
}
/* The times as the When card shows them: doors on the left, the start on the right, a thin track between that fills in the team colour as the evening goes, a dot for now and the status over it. */
export function WhenTrack({ info, still, className = "" }: { info: EventInfo; still: boolean; className?: string }) {
  const now = useNow(true);
  const start = +new Date(info.startISO);
  const doors = info.doorsISO ? +new Date(info.doorsISO) : null;
  const status = now === null ? "" : now >= start ? "Underway" : doors !== null && now >= doors ? "Doors are open" : doors !== null ? `Doors open in ${until(doors - now)}` : `${info.verb} in ${until(start - now)}`;
  const live = now !== null && (now >= start || (doors !== null && now >= doors));
  /* where now sits between doors and the start, 0 to 1 (the track in the When card) */
  const p = now === null || doors === null ? (now !== null && now >= start ? 1 : 0) : Math.max(0, Math.min(1, (now - doors) / (start - doors || 1)));
  return (
    <div className={`${CARD} px-4 pb-4 pt-3.5 ${className}`}>
      {status ? <p className="m-0 mb-3 flex items-center gap-1.5 text-[14px] font-medium" aria-live="polite"><span aria-hidden className={`size-1.5 rounded-full ${live ? "bg-[var(--t,var(--green))] motion-safe:animate-pulse" : "bg-h-foreground/30"}`} />{status}</p> : null}
      <div className="grid grid-cols-[auto_minmax(40px,1fr)_auto] items-start gap-x-4">
        {info.doors ? (
          <p className="m-0 grid gap-1"><b className="text-[22px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{info.doors}</b><span className="text-[14px] font-medium text-h-foreground/75">Doors open</span></p>
        ) : <span />}
        <div className="relative grid self-start pt-3">
          <span className="relative h-[3px] rounded-full bg-h-foreground/12">
            <motion.span className="absolute inset-y-0 left-0 rounded-full bg-[var(--t,var(--green))]" initial={still ? false : { width: 0 }} animate={{ width: `${p * 100}%` }} transition={{ type: "spring", bounce: 0, duration: 0.9, delay: 0.25 }} />
            <motion.span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--t,var(--green))]" initial={still ? false : { left: "0%" }} animate={{ left: `${p * 100}%` }} transition={{ type: "spring", bounce: 0, duration: 0.9, delay: 0.25 }} />
          </span>
        </div>
        <p className="m-0 grid justify-items-end gap-1 text-right"><b className="text-[22px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{info.time}</b><span className="text-[14px] font-medium text-h-foreground/75">{info.verb}</span></p>
      </div>
    </div>
  );
}

const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.6'/%3E%3C/svg%3E")`;
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/* The game page's poster, in small: the venue photo with the home colour over its left side and the opponent's over the right, split by a dark slash, with film
   grain; both crests set down on it like trading cards (a white rim, a deep shadow), tilted toward each other, "vs" between. An event with no opponent is one crest
   on the team colour. The cards land when the window opens (a little overshoot, as a card dropped on a table); with a mouse they lean toward the pointer and the
   side it is nearer grows a touch, as on the game page. Nothing moves with reduced motion. */
export function Matchup({ info, still, className, children }: { info: EventInfo; still: boolean; className?: string; /** drawn over the colours, under the crests */ children?: React.ReactNode }) {
  const solo = !info.away.name;
  const home = `var(--t, ${info.org.color || "#c8102e"})`, away = info.away.color ?? "#2a3040";
  const box = useRef<HTMLDivElement>(null);
  const c = useMotionValue(0), cs = useSpring(c, { stiffness: 220, damping: 26 });
  const homeRot = useTransform(cs, (v) => -6 + v * 4), awayRot = useTransform(cs, (v) => 6 + v * 4), drift = useTransform(cs, (v) => v * 8);
  const homeScale = useTransform(cs, (v) => 1 + Math.max(0, -v) * 0.06), awayScale = useTransform(cs, (v) => 1 + Math.max(0, v) * 0.06);
  const lean = (e: React.PointerEvent) => { if (still || e.pointerType !== "mouse" || !box.current) return; const r = box.current.getBoundingClientRect(); c.set(Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1))); };
  const card = (art: string | undefined, fallback: string, color: string) => (
    <span className="grid size-[var(--crest,88px)] place-items-center overflow-hidden rounded-[22px] bg-white shadow-[0_0_0_3px_#fff,0_22px_40px_-12px_rgb(0_0_0/0.7)] max-[380px]:size-[calc(var(--crest,88px)*0.82)]">
      {/* a slim white frame (4px inside the 3px rim) and the picture's own corners rounded to follow the card's (22 - 4 = 18) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {art ? <img src={art} alt="" className="size-[calc(100%-8px)] rounded-[18px] object-cover" /> : <b className="grid size-full place-items-center text-[28px] font-semibold tracking-[-0.05em] text-white" style={{ background: `linear-gradient(160deg, ${color}, color-mix(in srgb, ${color} 55%, #000))` }}>{fallback}</b>}
    </span>
  );
  const land = (side: -1 | 1, i: number) => (still ? {} : { initial: { opacity: 0, x: side * 44, rotate: side * 16, scale: 0.9 }, animate: { opacity: 1, x: 0, rotate: 0, scale: 1 }, transition: { type: "spring" as const, bounce: 0.28, duration: 0.7, delay: 0.1 + i * 0.07 } });
  return (
    <div ref={box} aria-hidden onPointerMove={lean} onPointerLeave={() => c.set(0)} className={cn("relative isolate grid aspect-[16/9] place-items-center overflow-hidden rounded-[20px] bg-[#0a0508]", className)}>
      {info.venue.photo ? (
        <motion.img src={info.venue.photo} alt="" className="absolute inset-0 -z-10 size-full object-cover [filter:saturate(.7)_contrast(1.05)]" initial={still ? false : { scale: 1.1 }} animate={{ scale: 1.02 }} transition={{ type: "spring", bounce: 0, duration: 1.2 }} />
      ) : null}
      {/* the poster split: the two colours over the photo, a dark slash between them */}
      <span className={cn("absolute inset-0 -z-10", info.venue.photo && "mix-blend-hard-light")} style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${home} 88%, transparent), color-mix(in srgb, ${home} 62%, #000 20%))`, clipPath: solo ? undefined : "polygon(0 0, 58% 0, 42% 100%, 0 100%)" }} />
      {solo ? null : (
        <>
          <span className="absolute inset-0 -z-10 bg-[#0a0508]" style={{ clipPath: "polygon(57.4% 0, 58.6% 0, 42.6% 100%, 41.4% 100%)" }} />
        </>
      )}
      <span className="absolute inset-0 -z-10 opacity-[0.1] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />

      {children}

      <span className="relative flex items-center gap-5 max-[380px]:gap-3">
        <motion.span {...land(-1, 0)}><motion.span className="block" style={{ rotate: solo ? 0 : homeRot, x: solo ? 0 : drift, scale: solo ? 1 : homeScale }}>{card(info.home.art, initials(info.home.name), home)}</motion.span></motion.span>
        {solo ? null : (
          <>
            <motion.span className="grid size-9 place-items-center rounded-full bg-[#0a0508] text-[13px] font-semibold text-white shadow-[0_0_0_2px_rgb(255_255_255/0.9),0_10px_30px_-8px_rgb(0_0_0/0.5)]" {...(still ? {} : { initial: { opacity: 0, scale: 0.6 }, animate: { opacity: 1, scale: 1 }, transition: { type: "spring" as const, bounce: 0.3, duration: 0.5, delay: 0.32 } })}>vs</motion.span>
            <motion.span {...land(1, 1)}><motion.span className="block" style={{ rotate: awayRot, x: drift, scale: awayScale }}>{card(info.away.art, info.away.mono, away)}</motion.span></motion.span>
          </>
        )}
      </span>
    </div>
  );
}

/* the event's own words: open text, three lines, the rest behind "More" (a long promo ran to five lines and pushed the venue off the screen) */
function About({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 150;
  return (
    <div className="px-1">
      <p className={cn("m-0 text-[16px] leading-[1.6] text-h-foreground/80 [overflow-wrap:anywhere]", long && !open && "line-clamp-3")}>{text}</p>
      {long ? <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-1 cursor-pointer border-0 bg-transparent p-0 text-[16px] font-semibold text-[var(--t-ui,var(--t,var(--green)))]">{open ? "Less" : "More"}</button> : null}
    </div>
  );
}
