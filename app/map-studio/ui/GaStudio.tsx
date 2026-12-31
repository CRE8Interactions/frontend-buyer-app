"use client";

import { recordDemoOrder } from "@/lib/walletDemo";
import { cacheBrandingFromEventInfo } from "@/lib/cacheBrandingFromEventInfo";
import { checkoutHoldError } from "@/lib/mapSelection";
import {
  rememberCheckoutEventRoute,
  rememberCheckoutOrgSlug,
} from "@/lib/orgBrandingCache";
import { useAuth } from "@/lib/auth";
import { liveCheckoutEnabled, placeGaEventCart, placeSeatedEventCart } from "@/lib/eventCart";
import { CHECKOUT_HOLD_SECONDS } from "@/lib/checkoutHold";
import {
  routeAfterPlacingCart,
  selectionIsComplimentaryWebsiteCart,
} from "@/lib/complimentaryCheckout";
import { useRouter } from "next/navigation";
import { FIELD_COPY } from "@/lib/fieldValidation";
import { DEFAULT_GA_TICKET_LIMIT } from "@/lib/ticketQuantityLimits";
import { verifyOfferAccessCode } from "@/lib/offerUnlock";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, CaretUp, SoccerBall, BellRinging, CheckCircle, DeviceMobile, IdentificationBadge, LockSimple, Minus, Plus, Receipt, ShieldCheck, Ticket, Ticket as TicketIcon } from "@phosphor-icons/react";
import { ActionBar } from "@/components/ui/action-bar";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import StoreButton from "@/components/atoms/Button";
import { Status } from "@/components/ui/status";
import TicketStrip from "@/components/organisms/TicketStrip";
import Link from "next/link";
import { LinkIcon, linkVariants } from "@/components/ui/link";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogIcon, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from "@/components/ui/item";
import { cn } from "@/lib/utils";
import { money } from "@/lib/money";
import useSeatmapStore from "@/stores/seatmapStore";
import type { TicketGroup } from "@/stores/filtersStore";
import type { Team } from "@/app/[slug]/teams";
import type { EventInfo } from "@/app/e/[slug]/[shortcode]/tickets/event";
import { WhenTrack } from "./GameDetails";

/* The page for an event with no seat map (general admission), 2026-12-04, fourth version: built on the storefront's own page parts, like the access pass and package pages.
   - the head is PageHead (back, the crest, the name, facts under it), and the body is pg-two: the sections on the left under pg-h2 headings, the order on the right and sticky;
   - the ticket types are tickets: a body, a perforated stub, the price on the stub. The whole ticket is one pressable card (the library Card, `interactive`): press it to add one,
     and once it is in your order the stub turns into the stepper. Locked and sold-out types are pressable too: they open the code and waitlist dialogs; not-yet-on-sale types are static (status only);
   - the order is the storefront's printed ticket (pg-ticket): a line prints in for each type you add, the stub holds the total and the button. On a phone it is the action bar;
   - when, venue and what-to-know are the Details window's own parts (WhenTrack, grouped lists), and the lineup is two team-colour pennants.
   Text is three sizes with no pills; status is words with an icon, never colour alone. Library parts and tokens only; the page's colour is the team's (--t, --on-t). */

/* The page's own wash and order panel (2026-12-04, seventh design). Everything reads the team's tokens: --t (team colour), --t2, --o (the away colour), --paper, --ink.
   - no colour wash behind the page (a frosted aurora was tried and dropped, 2026-12-04);
   - inside .ga the card fill (--paper2) stays the plain card colour, so every card (the ticket rows, the order, the sections) is solid, so only the top of the page carries the colour wash;
   - .ga-in: things rise in one after the other when the page opens (off for reduced motion);
   - the order has no box: type on the page, with a meter of bars toward the limit. */
const GA_CSS = `
.ga{position:relative;overflow-x:clip}/* no isolation here: the dialog and the order sheet open inside this element, and a stacking context would keep them under the fixed top bar (z 50) */
.ga .ga-glass{border-radius:22px;background:var(--paper2)}
.ga-in{animation:ga-in .8s var(--e-out,cubic-bezier(.23,1,.32,1)) both;animation-delay:calc(var(--i,0)*70ms)}
@keyframes ga-in{from{opacity:0;transform:translateY(16px)}}
.ga .tk[data-on="1"]{background:color-mix(in srgb,var(--t) 9%,var(--paper2));transition:transform .35s var(--land),background-color .45s var(--out)}
.ga .tk:hover .tk-pr b{transform:none}
.ga-line{display:flex;align-items:baseline;gap:16px;padding:12px 0;border-top:1px solid rgb(var(--ink-rgb)/.09)}
.ga-line:first-child{border-top:0}
.ga .tk[data-lit]::before,.ga .tk[data-lit]::after{opacity:1}
.ga .tk{touch-action:manipulation;-webkit-tap-highlight-color:transparent}/* no grey tap flash, no tap delay */
.ga .tk[data-lit]:not(:active){transform:translateY(-2px)}/* lifts as under the pointer, and dips while pressed, as it does on desktop (hover then press) */
.ga .tk[data-lit] .tk-s{animation:tk-march .9s linear infinite}/* a tap lights a row the way the pointer does */
.ga-prov{container-type:inline-size}
.ga-prov-t{white-space:nowrap}
@media(max-width:959px){.ga-prov-t{font-size:clamp(9px,calc((100cqw - 46px) / (var(--n) * .53)),12px);line-height:1.2;overflow:hidden;text-overflow:ellipsis}}/* the label shrinks to the column (never below 9px) instead of breaking into lines */
.ga-peek{touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.ga-peek:active{background:rgb(var(--ink-rgb)/.08)}
/* the offer rows are the venue pages' own, with room between them: a status only when it matters, one line under the name at most */
.ga .tk{--sw:260px}
.ga .tk-m strong{font-size:19px;line-height:1.18}
.ga .tk-v{font-size:15px}
.ga .tk-c:empty{display:none}
.ga .tk-m{gap:6px}
.ga .tk-v:empty{display:none}
.ga .tk-pr small{font-size:14px}
.ga .tk-pr b{font-size:24px}
@media(max-width:959px){.ga .tk-pr b{font-size:19px}}/* on a phone the price is the same size as the offer name */
.ga .pg-sec{margin-top:64px}
/* the whole width, with side room that grows with the screen, and a wide gap between the tickets and the order */
.ga-wrap{width:100%;max-width:1760px;margin-inline:auto;padding-inline:clamp(20px,4.5vw,80px)}
@media(min-width:960px){.ga-wrap{padding-bottom:72px}}
@media(min-width:960px){.ga .pg-two{grid-template-columns:minmax(0,1fr) clamp(360px,28vw,460px);gap:clamp(48px,7vw,140px)}}
.ga ul.ga-rows{gap:14px}
/* the storefront hero (TM_CSS) as it is, only shorter: crests a little smaller, no full-height stage, and its edges lined up with the page content below.
   A logo on a transparent background is set in a square white tile (contain, with room round it) like the storefront's own square crest cards. */
.ga-stage-wrap{height:auto;min-height:0}
.ga-stage{height:auto;--pad:calc(clamp(20px,4.5vw,80px) - 8px)}
.ga-stage .tm-cr{--cw:clamp(102px,min(12vw,18svh),160px);top:max(30%,calc(108px + var(--cw) / 2))}
.ga-stage .tm-cr img,.ga-stage .tm-cr .tm-mono{border-radius:calc(var(--cw) * .2)}
.ga-stage .tm-cr img{aspect-ratio:1;object-fit:contain;box-sizing:border-box;border:calc(var(--cw) * .045) solid var(--on-photo)}/* a slim white frame with the whole picture inside it, never cropped (the border leaves the inner corners the tile's radius less the frame), as the details sheet's crests */
/* the chip that says what kind of event this is: the storefront's outlined number chip, a little larger and filled so it reads at a glance */
.ga-stage .tm-num{font-family:inherit;font-size:14px;font-weight:600;padding:5px 14px;background:color-mix(in srgb,var(--on-photo) 16%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--on-photo) 45%,transparent)}
/* the crests are smaller than the storefront's, so they sit close to the "vs" disc (a fixed share of their own width from the centre, .98 so there is air between them and the disc, and the hover drift and lunge are small enough that a tile never reaches it) instead of at the storefront's wide-stage 36% / 69% */
.ga-stage .tm-home{left:calc(52.5% - var(--cw) * .98)}
.ga-stage .tm-away{left:calc(52.5% + var(--cw) * .98)}
/* the storefront's motion, scaled with the tile instead of the screen: at its 240px crests the gap to the disc is 8% of a tile, the cards lunge 15% of a tile at the middle and drift 12% / 7% with the pointer */
.ga-stage .tm-home{transform:translate(calc(var(--mx) * var(--cw) * .08 + var(--c) * var(--cw) * .04),calc(var(--my) * var(--cw) * .067)) rotate(calc(-7deg + var(--c) * 10deg)) scale(calc(1 - var(--mx) * .09))}
.ga-stage .tm-away{transform:translate(calc(var(--mx) * var(--cw) * .08 - var(--c) * var(--cw) * .04),calc(var(--my) * var(--cw) * -.067)) rotate(calc(7deg - var(--c) * 10deg)) scale(calc(1 + var(--mx) * .09))}
.ga-stage .tm-vs{left:calc(52.5% + var(--s))}
.ga-stage .tm-vs{top:max(30%,calc(108px + clamp(102px,min(12vw,18svh),160px) / 2))}
.ga-stage .tm-id{left:var(--pad);z-index:3}/* above .tm-hero-in, which spans the whole stage and would otherwise take the click */
.ga-stage .tm-hero-in{height:auto;min-height:clamp(490px,54svh,520px);padding-inline:var(--pad);padding-bottom:clamp(24px,3vw,36px)}
.ga-stage .tm-hl{font-size:clamp(32px,3.8vw,56px);--mw:22ch;line-height:.98}
@media(max-width:599px){.ga-stage .tm-cr{top:max(30%,calc(166px + var(--cw) / 2))}.ga-stage .tm-vs{top:max(30%,calc(166px + clamp(102px,min(12vw,18svh),160px) / 2))}.ga-stage .tm-hero-in{min-height:540px}}
.ga-in[data-not-on-sale]{animation:none}
@media(prefers-reduced-motion:reduce){.ga-in{animation:none}}
`;

const DemoDone = dynamic(() => import("@/app/[slug]/DemoDone"));
const CheckoutView = dynamic(() => import("@/app/[slug]/CheckoutSwitch").then((m) => m.CheckoutView));

export type GaTier = {
  id: string; name: string; /** a line from the offer itself, when it has one; nothing is made up when it does not */ sub?: string; price: number;
  /** live: on sale now; locked: on sale, needs an access code; scheduled: not on sale yet (`opens` says when); soldout: nothing left (`note` can say why) */
  state: "live" | "locked" | "scheduled" | "soldout"; code?: string; opens?: string; note?: string;
  /** live inventory row for cart API */
  group?: TicketGroup;
};
export type GaContent = { about: string; providerLabel: string; trust: { title: string; text: string }[] };

const CARD = "ga-glass overflow-hidden";
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const price = (n: number) => (n === 0 ? "Free" : money(n));
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export default function GaStudio({ info, team, tiers, content }: { info: EventInfo; team: Team; tiers: GaTier[]; content: GaContent }) {
  const still = useReducedMotion() ?? false;
  const [screen, setScreen] = useState<"tickets" | "checkout" | "done">("tickets");
  const [paidWith, setPaidWith] = useState<string | undefined>();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [unlocked, setUnlocked] = useState<string[]>([]);
  const [dialog, setDialog] = useState<GaTier | null>(null);
  const [notified, setNotified] = useState<string[]>([]);
  const [sheet, setSheet] = useState(false);
  const [root, setRoot] = useState<HTMLElement | null>(null); // the team-themed area: dialogs open inside it, so they wear the team colour too
  const [footerOn, setFooterOn] = useState(false); // the floating provider pill steps aside while the site footer is on screen
  const [checkingOut, setCheckingOut] = useState(false);
  const router = useRouter();
  const { ready: authReady, isAuthenticated } = useAuth();
  useEffect(() => {
    // the footer may mount after this page, so it is looked up on every check (a scroll listener, not an observer on a node that may not exist yet)
    const check = () => {
      const f = document.querySelector("footer"); setFooterOn(!!f && f.getBoundingClientRect().top < window.innerHeight);
    };
    check(); window.addEventListener("scroll", check, { passive: true }); window.addEventListener("resize", check);
    const ro = new ResizeObserver(check); ro.observe(document.body); // the page grows as it loads (images, the footer), which moves the footer without a scroll
    return () => { window.removeEventListener("scroll", check); window.removeEventListener("resize", check); ro.disconnect(); };
  }, []);
  useEffect(() => {
    cacheBrandingFromEventInfo(info);
  }, [info]);

  const total = useSeatmapStore((s) => s.totalPrice);
  const max = Math.max(1, info.limit ?? DEFAULT_GA_TICKET_LIMIT);

  const picked = tiers.map((t) => ({ t, q: qty[t.id] ?? 0 })).filter((x) => x.q > 0);
  const count = picked.reduce((n, x) => n + x.q, 0);
  const sum = picked.reduce((n, x) => n + x.q * x.t.price, 0);
  const from = Math.min(...tiers.filter((t) => t.state === "live" || t.state === "locked").map((t) => t.price), Infinity);

  const set = useCallback((id: string, q: number) => setQty((s) => ({ ...s, [id]: Math.max(0, q) })), []);
  /* the venue pages' own hover: the team colour follows the pointer across a ticket row */
  const glow = (e: React.PointerEvent<HTMLUListElement>) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".tk");
    if (!row) return;
    const r = row.getBoundingClientRect();
    row.style.setProperty("--px", `${e.clientX - r.left}px`);
    row.style.setProperty("--py", `${e.clientY - r.top}px`);
  };
  /* touch has no hover: a tap lights the row at the finger for a moment, the same light and moving stub edge the pointer gives */
  const tap = (e: React.PointerEvent<HTMLUListElement>) => {
    if (e.pointerType === "mouse") return;
    glow(e);
    const row = (e.target as HTMLElement).closest<HTMLElement>(".tk");
    if (!row) return;
    row.setAttribute("data-lit", "");
    window.clearTimeout(Number(row.dataset.litT));
  };
  /* the light stays while the finger is down and a moment after, then clears (a phone never "un-hovers" by itself) */
  const untap = (e: React.PointerEvent<HTMLUListElement>) => {
    if (e.pointerType === "mouse") return;
    const row = (e.target as HTMLElement).closest<HTMLElement>(".tk");
    if (!row) return;
    window.clearTimeout(Number(row.dataset.litT));
    row.dataset.litT = String(window.setTimeout(() => { row.removeAttribute("data-lit"); }, 700));
  };
  /* the stage moves the way the storefront hero does: the pointer (or a finger) is followed through --mx/--my, and --c is how near it is to the line between the two sides;
     all three are eased every frame, so the cards glide in and out instead of jumping to a pointer that enters from afar */
  const stageRef = useRef<HTMLElement>(null);
  const aim = useRef({ mx: 0, my: 0, c: 0 });
  const now = useRef({ mx: 0, my: 0, c: 0 });
  const raf = useRef(0);
  const glide = () => {
    const el = stageRef.current; if (!el) { raf.current = 0; return; }
    const a = aim.current, n = now.current;
    let moving = false;
    for (const k of ["mx", "my", "c"] as const) {
      n[k] += (a[k] - n[k]) * 0.09;
      if (Math.abs(a[k] - n[k]) > 0.001) moving = true; else n[k] = a[k];
      el.style.setProperty(`--${k}`, n[k].toFixed(4));
    }
    raf.current = moving ? requestAnimationFrame(glide) : 0;
  };
  const steer = (mx: number, my: number, c: number) => { aim.current = { mx, my, c }; if (!raf.current) raf.current = requestAnimationFrame(glide); };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const lean = (e: React.PointerEvent<HTMLElement>) => {
    if (still) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    steer(x * 2 - 1, y * 2 - 1, Math.max(0, 1 - Math.abs(x - 0.525) * 2.4));
  };
  const rise = still ? {} : { initial: { opacity: 0, y: 22 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-70px" }, transition: { duration: 0.7, ease: [0.23, 1, 0.32, 1] as const } };
  const toTickets = () => document.getElementById("tickets")?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });

  /* the picks as general-admission groups: the seat store, groupSeats and the checkout all read this shape */
  const groups = picked.map(({ t, q }) => {
    const base = t.group ?? ({
      id: t.id,
      GA: true,
      price: t.price,
      sectionName: t.name,
      sectionNumber: t.id,
      offer: t.id === "standard" ? undefined : { id: t.id, name: t.name },
    } as TicketGroup);
    return { ...base, quantity: q };
  });
  const lines = groups.map((g) => ({ key: String(g.id), title: String(g.sectionName), note: `${plural(g.quantity ?? 0, "ticket")} × ${price(g.price ?? 0)} · No assigned seat`, amount: (g.price ?? 0) * (g.quantity ?? 0) }));
  const go = async () => {
    const st = useSeatmapStore.getState();
    st.setSelectedFromMap(groups);
    st._calculateTotals();
    if (liveCheckoutEnabled() && groups[0]) {
      if (checkingOut) return;
      setCheckingOut(true);
      try {
        const checkoutEvent = { id: info.id, uuid: info.uuid };
        const { cartId } =
          groups.length === 1
            ? await placeGaEventCart(checkoutEvent, groups[0])
            : await placeSeatedEventCart(checkoutEvent, groups);
        rememberCheckoutEventRoute(info.slug, info.code);
        rememberCheckoutOrgSlug(info.org.slug);
        await routeAfterPlacingCart({
          cartId,
          isAuthenticated: Boolean(authReady && isAuthenticated),
          router,
          complimentary: selectionIsComplimentaryWebsiteCart(groups),
        });
      } catch (err) {
        st.setSeatedError(checkoutHoldError(err));
      } finally {
        setCheckingOut(false);
      }
      return;
    }
    setScreen("checkout");
  };
  const again = () => { useSeatmapStore.getState().resetMapSelection(); setQty({}); setScreen("tickets"); };

  if (screen === "done") {
    return <DemoDone team={team} method={paidWith} lines={lines} title="You're in" againLabel="Get more tickets" onAgain={again}
      flyer={{ crests: info.away.art ? [info.home.art, info.away.art] : [info.home.art], photo: info.home.art || info.away.art ? undefined : info.venue.photo }}
      text={<>{plural(count, "ticket")} for {info.name}, now in your wallet. Doors open {info.doors ?? info.time} at {info.venue.name}.</>}
      more={{ browse: "/browse/", ...(team.slug ? { team: { name: team.name, href: `/${team.slug}/` } } : {}) }} subject={{ title: info.name, line: `${info.day}, ${info.date} · ${info.time} · ${info.venue.name}`, logo: team.logo }}
      items={lines.map((l) => ({ key: l.key, title: l.title, note: l.note.split(" × ")[0] }))} />;
  }
  if (screen === "checkout") {
    return <CheckoutView onBack={() => setScreen("tickets")} onExpired={again} holdSeconds={CHECKOUT_HOLD_SECONDS} productTitle={info.name} productNote={`${info.date} · ${info.venue.name}`} logo={team.logo}
      intro="Complete your purchase to hold your place." total={total} lines={lines} onPaid={(p) => { recordDemoOrder({ title: info.name, day: info.day, date: `${info.day}, ${info.date}`, time: info.time, doors: info.doors ?? info.time, venue: info.venue.name, city: info.venue.line, row: lines.map((l) => l.title).join(", "), seats: picked.flatMap(({ q }) => Array(q).fill("GA")), total: price(lines.reduce((n, l) => n + l.amount, 0)), art: info.away.art || info.home.art }); setPaidWith(p?.method); setScreen("done"); }} />;
  }

  /* the lineup: the event's own, else its two sides; Home and Away are said only for the two sides */
  const roleOf = (n: string) => (n === info.home.name ? "Home" : n === info.away.name ? "Away" : undefined);
  const lineup = (info.lineup?.length ? info.lineup : [{ name: info.home.name, art: info.home.art }, { name: info.away.name, art: info.away.art }]).map((a) => ({ ...a, role: roleOf(a.name) }));
  const maps = `https://maps.google.com/?q=${encodeURIComponent(info.venue.maps)}`;
  const know = [
    ...content.trust.map((r, i) => ({ Icon: [DeviceMobile, ShieldCheck, Receipt][i % 3], title: r.title, text: r.text })),
    ...(info.age ? [{ Icon: IdentificationBadge, title: info.age, text: undefined as string | undefined }] : []),
  ];

  return (
    <div ref={setRoot} className="ga" style={{ ["--o" as string]: info.away.color ?? "var(--t2)" }}>
      <style>{GA_CSS}</style>
      {/* the hero is the storefront's own (photo, team-colour slash, big crests), shorter than full height and with no buy button */}
        <div className="tm-hero-wrap ga-stage-wrap">
          <section className="tm-hero ga-stage" ref={stageRef} aria-label={info.name} onPointerDown={lean} onPointerMove={lean} onPointerUp={(e) => { if (e.pointerType !== "mouse") steer(0, 0, 0); }} onPointerCancel={() => steer(0, 0, 0)} onPointerLeave={() => steer(0, 0, 0)}>
            <div className="tm-bg" aria-hidden><span className="tm-photo" /><span className="tm-a" /><span className="tm-slash" /><span className="tm-scrim" /><span className="tm-grain" /></div>
            <div className="tm-crests" aria-hidden>
              <span className="tm-cr tm-home">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {info.home.art ? <img src={info.home.art} alt="" /> : <span className="tm-mono" style={{ ["--o" as string]: team.color }}><b>{initials(info.home.name)}</b></span>}
              </span>
              <span className="tm-vs">vs</span>
              <span className="tm-cr tm-away">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {info.away.art ? <img src={info.away.art} alt="" /> : <span className="tm-mono" style={{ ["--o" as string]: info.away.color ?? "var(--ink3)" }}><b>{info.away.mono || initials(info.away.name)}</b></span>}
              </span>
            </div>
            <p className="tm-id">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={team.logo} alt="" />
              <span>{team.slug ? <><small>More from</small><Link href={`/${team.slug}`} className={cn(linkVariants().base, "gap-1 text-[17px] font-semibold !text-[var(--on-photo)]")}>{team.name}<LinkIcon className={linkVariants().icon} /></Link></> : <b>{team.name}</b>}</span>
            </p>
            <div className="tm-hero-in">
              <div className="tm-title">
                <p className="tm-eyebrow"><span className="tm-num">General admission</span>{info.sport}</p>
                <h1 className="tm-hl" aria-label={info.name}>
                  {info.name.split(" ").map((w, i) => <span className="tm-w" key={i} aria-hidden><span style={{ animationDelay: `${0.08 + i * 0.07}s` }}>{w}</span></span>)}
                </h1>
                <p className="tm-hm">{info.day}, {info.date} <i aria-hidden /> {info.time} <i aria-hidden /> {info.venue.line}</p>
              </div>
            </div>
          </section>
        </div>
      <div className="ga-wrap pt-8 pb-16 max-[959px]:!pt-6 max-[959px]:!pb-28">

      <section className="pg-two mt-4" aria-label="Tickets">
        <div className="grid min-w-0 content-start">
          <section id="tickets" aria-labelledby="tickets-h" className="scroll-mt-28">
            <h2 className="pg-h2" id="tickets-h">Choose your tickets{info.limit != null ? <small>Up to {info.limit} per order</small> : null}</h2>
            {tiers.length ? (
            <ul className="ga-rows m-0 grid list-none p-0" onPointerMove={glow} onPointerDown={tap} onPointerUp={untap} onPointerCancel={untap}>
              {tiers.map((t, i) => (
                <li key={t.id} className="ga-in" style={{ ["--i" as string]: 4 + i }} data-not-on-sale={t.state === "scheduled" ? "" : undefined}>
                  <TicketCard tier={t} q={qty[t.id] ?? 0} unlocked={unlocked.includes(t.id)} room={max - count} reminded={notified.includes(t.id)} onQty={(q) => set(t.id, q)} onDialog={() => { if (t.state !== "scheduled") setDialog(t); }} />
                </li>
              ))}
            </ul>
            ) : (
            <p className="ga-glass m-0 px-5 py-4 text-[16px] text-h-muted" role="status">
              {info.scheduled && info.scheduledAt
                ? `Tickets go on sale ${info.scheduledAt}.`
                : info.soldOut
                  ? "This event is sold out."
                  : "No tickets are on sale right now."}
            </p>
            )}
            {/* who sells the tickets, as the seat page says it: the brand's own mark in a pill in the team colour; floats at the bottom centre on desktop; on a phone it is not sticky: it sits in the page right under the tickets on one line: the icon mark and the text, sized to the column so the whole text shows without a break */}
          <p style={{ ["--n" as string]: content.providerLabel.length }} className="ga-prov m-0 mt-5 flex min-w-0 justify-center min-[960px]:pointer-events-none min-[960px]:fixed min-[960px]:inset-x-0 min-[960px]:bottom-5 min-[960px]:z-30 min-[960px]:mt-0 min-[960px]:px-4 min-[960px]:transition-opacity min-[960px]:duration-150 min-[960px]:ease-out data-[hide]:min-[960px]:opacity-0" data-hide={footerOn ? "" : undefined}>
            <span className="pointer-events-auto flex min-w-0 max-w-full items-center gap-2 rounded-full bg-[var(--t)] px-3 py-2 text-[var(--on-t)] min-[960px]:gap-2.5 min-[960px]:px-4 min-[960px]:py-2 shadow-[0_10px_30px_-10px_rgb(0_0_0/.45)]">
              {/* the mark is a mask so it takes the readable colour for the team fill */}
              <span aria-label="Blocktickets" role="img" className="size-3.5 shrink-0 bg-current [mask:url(/blocktickets-logo.svg)_left_center/auto_100%_no-repeat] min-[960px]:h-3 min-[960px]:w-[80px] min-[960px]:[mask:url(/blocktickets-logo.svg)_center/contain_no-repeat]" />
              <span aria-hidden className="h-3 w-px shrink-0 bg-current opacity-30 max-[959px]:hidden" />
              <span className="ga-prov-t min-w-0 font-medium min-[960px]:truncate min-[960px]:text-[13px] min-[960px]:leading-tight">{content.providerLabel}</span>
            </span>
          </p>
          </section>

          <motion.section className="pg-sec" aria-labelledby="plan-h" {...rise}>
            <h2 className="pg-h2" id="plan-h">Plan your night</h2>
            <div className="grid gap-3">
              <WhenTrack info={info} still={still} className="ga-glass" />
              {content.about ? <p className={cn(CARD, "m-0 px-5 py-4 text-[16px] leading-relaxed text-pretty")}>{content.about}</p> : null}
            </div>
          </motion.section>

          <motion.section className="pg-sec" aria-labelledby="who-h" {...rise}>
            <h2 className="pg-h2" id="who-h">Who&rsquo;s playing</h2>
            {/* the lineup from admin: every act the same size of tile, whatever shape its logo is */}
            <ItemGroup className={CARD}>
              {lineup.map((a, i) => (
                <div key={a.name} role="listitem">
                  {i > 0 ? <ItemSeparator /> : null}
                  <Item>
                    <ItemMedia>
                      <span aria-hidden className="grid size-14 place-items-center overflow-hidden rounded-2xl bg-white shadow-[inset_0_0_0_1px_rgb(0_0_0/0.08)]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {a.art ? <img src={a.art} alt="" className="size-full object-contain p-1.5" /> : <b className="text-[17px] font-semibold tracking-[-0.04em] text-black">{initials(a.name)}</b>}
                      </span>
                    </ItemMedia>
                    <ItemContent className="min-w-0">
                      <ItemTitle className="text-[19px] [overflow-wrap:anywhere]">{a.name}</ItemTitle>
                      {a.role ? <ItemDescription className="text-[16px]">{a.role}</ItemDescription> : null}
                    </ItemContent>
                  </Item>
                </div>
              ))}
            </ItemGroup>
          </motion.section>

          <motion.section className="pg-sec" aria-labelledby="venue-h" {...rise}>
            <h2 className="pg-h2" id="venue-h">Where they play</h2>
            {/* the team page's own venue card (the tm-vn markup): the venue's picture or the pitch drawing, its place, its name, then the sport and the one action */}
            <motion.div className="tm-vn-w" initial="rest" animate="rest" whileHover="hover" whileTap="tap">
              <motion.article className="tm-vn" variants={still ? undefined : { rest: { y: 0 }, hover: { y: -4 }, tap: { y: -1 } }} transition={{ type: "spring", stiffness: 320, damping: 26, mass: 0.8 }}>
                {info.venue.photo ? (
                  <div className="tm-vn-art" data-photo="1" aria-hidden>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={info.venue.photo} alt="" loading="lazy" />
                  </div>
                ) : (
                  <div className="tm-vn-art" aria-hidden><span className="tm-vn-pitch"><SoccerBall weight="bold" /></span></div>
                )}
                <div className="tm-vn-b">
                  <small>{info.venue.line.replace(`${info.venue.name}, `, "")}</small>
                  <h3><Link href={`/venue/${info.venue.slug}`}>{info.venue.name}</Link></h3>
                  <p className="tm-vn-m">{info.venue.capacity ? <><b>{info.venue.capacity.toLocaleString("en-US")}</b> capacity<i aria-hidden /></> : null}{info.venue.address}</p>
                  <div className="tm-vn-f">
                    <span className="tm-vn-s"><span><SoccerBall weight="bold" aria-hidden />{info.sport}</span></span>
                    <span className="tm-vn-cta"><StoreButton href={maps} target="_blank" rel="noopener noreferrer" variant="ghost" size="sm">Get directions<ArrowRight weight="bold" aria-hidden /></StoreButton></span>
                  </div>
                </div>
              </motion.article>
            </motion.div>
          </motion.section>
          <Know rows={know} className="mt-10 min-[960px]:hidden" />
        </div>

        <aside className="pg-stick ga-in max-[959px]:!hidden" aria-label="Your order" style={{ ["--i" as string]: 5 }}>
          <OrderPanel limit={max} picked={picked} count={count} sum={sum} fees={info.fees} onGo={go} />
          <Know rows={know} />
        </aside>
      </section>
      </div>

      {/* on a phone the order rides at the bottom: the lowest price and a way to the tickets, then your total once there is something in the order */}
      <div className="min-[960px]:hidden">
        <ActionBar isOpen aria-label="Your order">
          {count === 0 ? (
            <>
              <ActionBar.Prefix><span>From <span className="font-semibold tabular-nums">{price(from)}</span></span></ActionBar.Prefix>
              <ActionBar.Separator />
              <ActionBar.Content><Button variant="primary" size="md" onClick={toTickets}>Get tickets</Button></ActionBar.Content>
            </>
          ) : (
            <>
              {/* the count opens the order as a sheet: what you picked, the total, and checkout */}
              <ActionBar.Prefix>
                <button type="button" onClick={() => setSheet(true)} aria-haspopup="dialog" className="ga-peek flex items-center gap-2 rounded-full px-2 py-1.5 font-medium"><TicketIcon weight="bold" className="size-4" aria-hidden /><span className="tabular-nums">{plural(count, "ticket")}</span><CaretUp weight="bold" className="size-3.5 text-h-muted" aria-hidden /></button>
              </ActionBar.Prefix>
              <ActionBar.Separator />
              <ActionBar.Content><Button variant="primary" size="md" pending={checkingOut} disabled={checkingOut} onClick={go}>Checkout · <NumberFlow value={sum} format={{ style: "currency", currency: "USD" }} /></Button></ActionBar.Content>
            </>
          )}
        </ActionBar>
      </div>

      <Drawer open={sheet && count > 0} onOpenChange={setSheet}>
        <DrawerContent portalContainer={root} className="max-[959px]:pb-[calc(24px+env(safe-area-inset-bottom,0px))] [overscroll-behavior:contain]">
          <DrawerTitle className="sr-only">Your order</DrawerTitle>
          <DrawerDescription className="sr-only">The tickets you picked and your total</DrawerDescription>
          <div className="overflow-y-auto [overscroll-behavior:contain]"><OrderPanel limit={max} picked={picked} count={count} sum={sum} fees={info.fees} checkoutPending={checkingOut} onGo={() => { setSheet(false); go(); }} /></div>
        </DrawerContent>
      </Drawer>

      <TierDialog root={root} tier={dialog} onClose={() => setDialog(null)}
        onUnlock={(id) => { setUnlocked((u) => (u.includes(id) ? u : [...u, id])); set(id, 1); }} onNotified={(id) => setNotified((n) => (n.includes(id) ? n : [...n, id]))} />
    </div>
  );
}

/* One ticket type: the venue page's own ticket row (TicketStrip, with no date column): a picture slot holding the type's icon, the status and the name, what it is, then
   the stub with the price and the one thing to do. The whole row presses when it is on sale (or locked / sold out): it adds one, or opens the code or waitlist dialog.
   Not-yet-on-sale rows are static like the browse schedule. Once it is in your order the stub holds the stepper and the row shows it is chosen. */
function TicketCard({ tier, q, unlocked, room, reminded, onQty, onDialog }: { tier: GaTier; q: number; unlocked: boolean; room: number; reminded: boolean; onQty: (q: number) => void; onDialog: () => void }) {
  const scheduled = tier.state === "scheduled";
  const open = tier.state === "live" || (tier.state === "locked" && unlocked);
  const on = open && q > 0;
  const full = open && !on && room < 1;
  const dead = tier.state === "soldout";
  /* every offer says where it stands: a pulsing green "On sale" for the ones you can buy now, words with a dot for the rest */
  const chip =
    dead ? <Status color="neutral">Sold out</Status>
    : scheduled ? <Status color="warning">Not on sale yet</Status>
    : tier.state === "locked" && !unlocked ? <Status color="purple">Access code needed</Status>
    : <Status color="success" pulse>On sale</Status>;
  const act =
    open ? { Icon: Plus, label: full ? "Order is full" : "Add" }
    : dead ? { Icon: reminded ? CheckCircle : BellRinging, label: reminded ? "On the waitlist" : "Join waitlist" }
    : { Icon: LockSimple, label: "Enter code" };
  const press = () => { if (scheduled) return; if (open) { if (room > 0) onQty(q + 1); } else onDialog(); };
  const meta = dead && tier.note ? tier.note : scheduled && tier.opens ? `Opens ${tier.opens.replace(/^(\w{3})\w*,/, "$1,").replace(" at ", ", ").replace(":00", "").replace(" MT", "")}` : tier.sub ?? "";
  if (scheduled) {
    return (
      <TicketStrip tone="team" noDate noPic static
        chips={chip}
        title={tier.name} meta={meta}
        price={price(tier.price)} priceLabel={tier.price > 0 ? "Incl. fees" : "Cost"}
        cta={<Button variant="ghost" disabled>Not on sale yet</Button>}
      />
    );
  }
  return (
    <TicketStrip tone="team" noDate noPic selected={on} onSelect={press} href="#tickets"
      chips={chip}
      title={tier.name} meta={meta}
      price={price(tier.price)} priceLabel={tier.price > 0 ? "Incl. fees" : "Cost"}
      cta={on ? (
        <Qty q={q} max={q + room} name={tier.name} onChange={onQty} />
) : <Button variant="ghost" disabled={full || undefined} onClick={press}><act.Icon weight="bold" aria-hidden />{act.label}</Button>} />
  );
}

/* the quantity on a picked row: library buttons, the minus quiet and the plus solid in the team colour, the count between them, so both are easy to see and hit */
function Qty({ q, max, name, onChange }: { q: number; max: number; name: string; onChange: (q: number) => void }) {
  return (
    <div role="group" aria-label={`${name} tickets`} className="flex items-center gap-1.5">
      <Button variant="secondary" iconOnly aria-label={`Remove one ${name}`} onClick={() => onChange(q - 1)}><Minus weight="bold" /></Button>
      <span className="min-w-6 text-center text-[22px] font-semibold tabular-nums" aria-live="polite"><NumberFlow value={q} /></span>
      <Button variant="primary" iconOnly aria-label={`Add one ${name}`} disabled={q >= max} onClick={() => onChange(q + 1)}><Plus weight="bold" /></Button>
    </div>
  );
}

/* the order, with no box around it: it sits on the page as type. The total is the big number, the count beside it, and a meter of slim bars under them fills in the team colour
   toward the order limit, one bar per ticket. Then a line for each type, the one button and the fee note. */
function OrderPanel({ limit, picked, count, sum, fees, checkoutPending, onGo }: { limit: number; picked: { t: GaTier; q: number }[]; count: number; sum: number; fees: boolean; checkoutPending?: boolean; onGo: () => void }) {
  const still = useReducedMotion() ?? false;
  const spring = still ? { duration: 0 } : { type: "spring" as const, stiffness: 420, damping: 34 };
  return (
    <div className="grid gap-6 px-1">
      <div className="grid gap-4">
        <div className="grid gap-1.5">
          <p className="m-0 text-[16px] text-h-muted">Your order</p>
          <div className="flex items-end justify-between gap-4">
            <p className="m-0 text-[52px] font-semibold leading-none tracking-[-0.05em] tabular-nums"><NumberFlow value={sum} format={{ style: "currency", currency: "USD" }} /></p>
            <p className="m-0 pb-1 text-[18px] font-medium tabular-nums"><NumberFlow value={count} /> {count === 1 ? "ticket" : "tickets"}</p>
          </div>
        </div>
        <div role="meter" aria-label="Tickets in your order" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={count} className="flex gap-1.5">
          {Array.from({ length: limit }, (_, i) => (
            <span key={i} className="h-1.5 flex-1 rounded-full bg-h-foreground/10 [transition:background-color_350ms_var(--e-out)] data-[on=true]:bg-[var(--t)]" data-on={i < count} />
          ))}
        </div>
      </div>
      <p className="sr-only" role="status">{count === 0 ? "No tickets in your order." : `${plural(count, "ticket")} in your order, ${money(sum)} in total.`}</p>
      <ul className="m-0 grid list-none p-0 text-[17px]">
        <AnimatePresence initial={false} mode="popLayout">
          {picked.length === 0 ? (
            <motion.li key="empty" layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={spring} className="text-h-muted">Press a ticket to add it here.</motion.li>
          ) : picked.map(({ t, q }) => (
            <motion.li key={t.id} layout initial={still ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring} className="ga-line">
              {/* the count and unit price are said only when they add something: one ticket is just its price */}
              <span className="min-w-0 flex-1"><span className="font-semibold [overflow-wrap:anywhere]">{t.name}</span>{q > 1 ? <span className="ml-2 whitespace-nowrap text-[15px] text-h-muted tabular-nums">{q} × {price(t.price)}</span> : null}</span>
              <span className="shrink-0 font-semibold tabular-nums">{price(t.price * q)}</span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <div className="grid gap-2.5">
        <Button variant="primary" size="lg" fullWidth pending={checkoutPending} disabled={count === 0 || checkoutPending} onClick={onGo}>{count === 0 ? "Add a ticket to continue" : "Checkout"}</Button>
        <p className="m-0 text-center text-[14px] text-h-muted">{fees ? "Taxes and fees included" : "Fees shown at checkout"}</p>
      </div>
    </div>
  );
}

/* the reassurance that used to be a whole section: three quiet lines, an icon and a few words each, kept next to the order (and at the end of the page on a phone) */

function Know({ rows, className }: { rows: { Icon: typeof Ticket; title: string; text?: string }[]; className?: string }) {
  return (
    <ul className={cn("m-0 grid list-none gap-5 p-0 px-1", className)}>
      {rows.map(({ Icon, title, text }) => (
        <li key={title} className="flex items-center gap-4">
          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--t)_12%,var(--paper2))] text-[var(--t-ui,var(--t))]"><Icon weight="bold" className="size-5" /></span>
          <span className="grid gap-0.5"><span className="text-[17px] font-semibold leading-tight tracking-[-0.01em] text-h-foreground">{title}</span>{text ? <span className="text-[15px] leading-snug text-h-muted">{text}</span> : null}</span>
        </li>
      ))}
    </ul>
  );
}

/* the dialogs a ticket can open: the access code for a locked type, and the waitlist for a sold-out one */
function TierDialog({ root, tier, onClose, onUnlock, onNotified }: { root: HTMLElement | null; tier: GaTier | null; onClose: () => void; onUnlock: (id: string) => void; onNotified: (id: string) => void }) {
  const [email, setEmail] = useState("");
  const [sms, setSms] = useState(false);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [codeIssue, setCodeIssue] = useState<null | "required" | "wrong">(null);
  const codeField = useRef<HTMLInputElement>(null);
  const mode = tier?.state === "locked" ? "code" : "waitlist";
  const open = Boolean(tier && tier.state !== "scheduled");
  const focusCodeField = () => window.setTimeout(() => codeField.current?.focus({ preventScroll: true }), 0);
  useEffect(() => {
    if (!open || mode !== "code" || sent) return;
    focusCodeField();
  }, [open, mode, sent, tier?.id]);
  const close = () => { onClose(); setSent(false); setCode(""); setCodeIssue(null); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tier) return;
    if (mode === "code") {
      const trimmed = code.trim();
      if (!trimmed) {
        setCodeIssue("required");
        codeField.current?.focus();
        return;
      }
      /* a real offer has no code on the page: the code goes to the server with the address (?code=), which lists the offer unlocked when the code is right */
      if (!tier.code) {
        const u = new URL(window.location.href);
        u.searchParams.set("code", trimmed);
        window.location.assign(u.toString());
        return;
      }
      if (trimmed.toUpperCase() === tier.code.toUpperCase()) { onUnlock(tier.id); close(); } else setCodeIssue("wrong");
      return;
    }
    setSent(true); onNotified(tier.id);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="sm:max-w-[440px]" portalContainer={root} onOpenAutoFocus={(e) => { if (mode === "code" && !sent) { e.preventDefault(); focusCodeField(); } }}>
        {tier && tier.state !== "scheduled" ? (
          <>
            <DialogHeader align="stack">
              <DialogIcon tone="accent" className="self-start">{mode === "code" ? <LockSimple weight="bold" /> : <BellRinging weight="bold" />}</DialogIcon>
              <DialogTitle>{mode === "code" ? "Enter your access code" : "Join the waitlist"}</DialogTitle>
              <DialogDescription>
                {mode === "code" ? `Enter the access code to unlock ${tier.name}.`
                  : `${tier.name} is sold out. If tickets are released back to inventory, waitlist members are contacted in order, with one purchase window each: 30 minutes to complete.`}
              </DialogDescription>
            </DialogHeader>
            {!sent ? (
              <form onSubmit={submit}>
                <DialogBody className="grid gap-4">
                  {mode === "code" ? (
                    <Field>
                      <FieldLabel htmlFor="ga-code">Access code</FieldLabel>
                      <Input ref={codeField} id="ga-code" value={code} onChange={(e) => { setCode(e.target.value); if (codeIssue) setCodeIssue(null); }} placeholder="Enter your code" aria-invalid={codeIssue !== null ? true : undefined} autoComplete="off" />
                      {codeIssue === "required" ? <p role="alert" className="m-0 text-[13px] text-destructive">{FIELD_COPY.accessCodeRequired}</p> : null}
                      {codeIssue === "wrong" ? <p role="alert" className="m-0 text-[13px] text-destructive">That code didn&rsquo;t work. Check it and try again.</p> : null}
                    </Field>
                  ) : (
                    <>
                      <Field><FieldLabel htmlFor="ga-notify-email">Email address</FieldLabel><Input id="ga-notify-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></Field>
                      <Checkbox checked={sms} onCheckedChange={(v) => setSms(v === true)} label="Also text me at the number on my account" />
                    </>
                  )}
                </DialogBody>
                <DialogFooter>
                  <DialogClose asChild><Button type="button" variant="ghost">Cancel</Button></DialogClose>
                  <Button type="submit">{mode === "code" ? "Unlock" : "Join waitlist"}</Button>
                </DialogFooter>
              </form>
            ) : (
              <>
                <DialogBody className="flex items-start gap-3 text-[15px]" role="status">
                  <CheckCircle weight="bold" className="mt-0.5 size-5 shrink-0" aria-hidden />
                  <p className="m-0">{`You're on the waitlist for ${tier.name}. We'll email ${email || "your account address"} if tickets are released.`}</p>
                </DialogBody>
                <DialogFooter><Button type="button" onClick={close}>Done</Button></DialogFooter>
              </>
            )}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
