"use client";

import axios from "axios";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { recordDemoOrder } from "@/lib/walletDemo";
import { checkoutHoldError, invalidOfferQuantityError } from "@/lib/mapSelection";
import { cacheBrandingFromEventInfo } from "@/lib/cacheBrandingFromEventInfo";
import { useAuth } from "@/lib/auth";
import { liveCheckoutEnabled, placeSeatedEventCart } from "@/lib/eventCart";
import {
  rememberCheckoutEventRoute,
  rememberCheckoutOrgSlug,
} from "@/lib/orgBrandingCache";
import { ticketsPageExitPath } from "@/lib/ticketsPageExit";
import { CHECKOUT_HOLD_SECONDS } from "@/lib/checkoutHold";
import {
  routeAfterPlacingCart,
  selectionIsComplimentaryWebsiteCart,
} from "@/lib/complimentaryCheckout";
import useSeatmapStore from "@/stores/seatmapStore";
import {
  DEFAULT_GA_TICKET_LIMIT,
  DEFAULT_SEATED_TICKET_LIMIT,
  seatedPerOfferCheckoutRestriction,
} from "@/lib/ticketQuantityLimits";
import { checkoutDialogAccentStyle } from "@/lib/checkoutBranding";
import { onColor } from "@/app/[slug]/teams";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import dynamic from "next/dynamic";
import { MapVenue, apiPlanKey } from "./SectionLocator";
import { money } from "@/lib/money";
import { formatOnSaleBadge } from "@/lib/helpers";
/* the confirmation screen is only needed after a purchase: its module (and Stripe.js with it) loads then, not with the seat page */
const DemoDone = dynamic(() => import("@/app/[slug]/DemoDone")); // the confirmation with its receipt (the same as the event page's)
/* the checkout (and Stripe.js with it) loads when the buyer goes on, not with the seat page */
const CheckoutView = dynamic(() => import("@/app/[slug]/CheckoutSwitch").then((m) => m.CheckoutView));
import SeasonScene from "./SeasonScene";
import { apiSeatmap, groupSeats, useSeasonSeats } from "./SeasonSeatmap";
import type { Team } from "@/app/[slug]/teams";
import type { EventInfo } from "@/app/e/[slug]/[shortcode]/tickets/event";
import GameDetails from "./GameDetails";
import { usePlayerMap } from "./PlayerMap";
import { playerMapIndexPromise } from "./seasonPrefetch";

/* One game, one page: the seat map across the whole screen (the ticket count is asked over it), then checkout and the confirmation, the same screens the season seats use.
   There is no game page (stage, countdown, ticket card) in front of it any more; the page is rendered on the server, so there is no loader in front of it. */

const ORIGIN = { x: 0, y: 0 };
/* the most tickets an order can hold comes from the event's own limit, set in admin (event.ts: ticketLimit and globalTicketLimit, else DEFAULT_SEATED_TICKET_LIMIT); there is no cap of our own */

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/* OUR COPY of the event ticket page (app/e/[slug]/[shortcode]/tickets/EventStudio.tsx). Change the interface here; the live page keeps its own.
   playerVenue set: the WebGL map player (a venue folder under public/maps-2d) is the map, with the event's real listings (host contract, PlayerSeatmap.tsx).
   demoVenue set: the player on its own sample inventory in the map slot (PlayerMap.tsx). Neither: the SVG map as on the live page. */
export default function EventStudio({ info, team, playerVenue: asked, demoVenue }: { info: EventInfo; team: Team; /** a venue folder, or "auto": the folder the API's map is known by (index.json apiMaps), else the API's own map drawn by the player (runtime/api-map.js); a player that cannot load it falls back to the SVG map */ playerVenue?: string; demoVenue?: string }) {
  /* the page is the seat map (the ticket count is asked there, over the map), then checkout and the confirmation; there is no game page in front of it */
  const [screen, setScreen] = useState<"seats" | "checkout" | "done">("seats");
  const [paidWith, setPaidWith] = useState<string | undefined>(); // how it was paid, for the receipt
  const [checkingOut, setCheckingOut] = useState(false);
  const checkoutBusyRef = useRef(false);
  const router = useRouter();
  const { ready: authReady, isAuthenticated } = useAuth();
  const seatedError = useSeatmapStore((s) => s.seatedError);
  const setSeatedError = useSeatmapStore((s) => s.setSeatedError);
  const seatmapDialogAccent = useMemo(() => {
    const primary = /^#[0-9a-f]{6}$/i.test(info.org.color)
      ? info.org.color
      : team.color;
    return checkoutDialogAccentStyle(primary, team.onColor ?? onColor(primary));
  }, [info.org.color, team.color, team.onColor]);
  const leave = useCallback(() => {
    router.push(
      ticketsPageExitPath({
        teamSlug: info.org.slug,
        venueSlug: info.venue.slug,
      }),
    );
  }, [info.org.slug, info.venue.slug, router]);
  const max = Math.max(
    1,
    info.limit ??
      (info.gaOnly ? DEFAULT_GA_TICKET_LIMIT : DEFAULT_SEATED_TICKET_LIMIT),
  );

  const seats = useSeatmapStore((s) => s.selectedFromMap);
  const total = useSeatmapStore((s) => s.totalPrice);
  const resetSelection = useSeatmapStore((s) => s.resetMapSelection);
  const ref = useMemo(() => ({ slug: info.slug, code: info.code }), [info.slug, info.code]);

  /* DEV ONLY (?data=worst): the longest real game title, for the break-ui test; read after mount so the server and first client render agree */
  const [worstTitle, setWorstTitle] = useState<string | null>(null);
  useEffect(() => { if (process.env.NODE_ENV !== "production" && new URLSearchParams(window.location.search).get("data") === "worst") setWorstTitle("Niagara IceDogs vs Brantford Bulldogs – Teddy Bear Toss & Hockey Fights Cancer Night"); }, []);
  const svg = useSeasonSeats({ event: ref, title: info.name, venue: info.venue.name, maxSeats: max, enabled: demoVenue === undefined });
  const player = usePlayerMap(demoVenue);
  /* "auto": once the API's map is here, a venue folder that stands for it (3D, baked art, the WebGL player), else the SVG map as it is; "api-only" (?map=api) converts the API's map for the player; a player that fails hands the page back the SVG map */
  const [auto, setAuto] = useState<{ venue?: string; svg?: boolean; api?: { map: unknown; art: string } } | null>(null);
  const [playerFailed, setPlayerFailed] = useState(false);
  const mapIndexPrimed = useRef(false);
  useEffect(() => {
    if (asked !== "auto" && asked !== "api-only") return;
    if (mapIndexPrimed.current) return;
    mapIndexPrimed.current = true;
    void playerMapIndexPromise();
  }, [asked]);
  useEffect(() => {
    if ((asked !== "auto" && asked !== "api-only") || svg.phase !== "ready" || auto) return;
    const m = apiSeatmap() as { uuid?: string } | null; if (!m) return;
    let live = true;
    playerMapIndexPromise().then((ix) => {
      if (!live) return;
      const folder = asked === "auto" && m.uuid ? ix?.apiMaps?.[m.uuid] : undefined; // "api-only" (?map=api): the API's own map even where a folder stands for it
      setAuto(folder ? { venue: folder } : asked === "auto" ? { svg: true } : { api: { map: m, art: `/api/map-art/${encodeURIComponent(info.slug)}/${encodeURIComponent(info.code)}/` } }); // no folder: the SVG map as the SVG draws it (fast, no conversion); only ?map=api converts it for the player
    });
    return () => { live = false; };
  }, [asked, svg.phase, auto, info.slug, info.code]);
  const resolving = asked === "auto" || asked === "api-only";
  const playerVenue = !resolving ? asked : playerFailed || svg.phase === "error" ? undefined : auto ? (auto.venue ?? (auto.svg ? undefined : "api")) : "pending";
  const playerApi = resolving ? auto?.api : undefined;
  const { phase, levels } = player.on ? player : svg;
  const ticketScheduled = Boolean(svg.inventoryScheduled || info.scheduled);
  const ticketScheduledAt =
    (svg.scheduledAt ? formatOnSaleBadge(svg.scheduledAt, info.tz) : "") || info.scheduledAt;
  /* legacy: get-ticket-groups clears soldout when resale listings exist — trust inventory only */
  const ticketSoldOut = svg.phase === "ready" ? svg.inventorySoldOut : false;

  useEffect(() => {
    cacheBrandingFromEventInfo(info);
  }, [info]);

  const checkoutEvent = useMemo(() => {
    const record = svg.eventRecord as { id?: string | number; uuid?: string } | null;
    return { id: info.id ?? record?.id, uuid: info.uuid ?? record?.uuid };
  }, [info.id, info.uuid, svg.eventRecord]);

  const continueToCheckout = useCallback(async () => {
    if (!seats.length) return;
    const offerRestriction = seatedPerOfferCheckoutRestriction(
      seats,
      info.limit ?? max,
    );
    if (offerRestriction) {
      setSeatedError(
        invalidOfferQuantityError(
          offerRestriction.restrictionLabel,
          offerRestriction.offerName,
        ),
      );
      return;
    }
    if (liveCheckoutEnabled()) {
      if (checkoutBusyRef.current || checkingOut) return;
      checkoutBusyRef.current = true;
      setCheckingOut(true);
      try {
        const { cartId } = await placeSeatedEventCart(checkoutEvent, seats);
        rememberCheckoutEventRoute(info.slug, info.code);
        rememberCheckoutOrgSlug(info.org.slug);
        await routeAfterPlacingCart({
          cartId,
          isAuthenticated: Boolean(authReady && isAuthenticated),
          router,
          complimentary: selectionIsComplimentaryWebsiteCart(seats),
        });
      } catch (err) {
        if (axios.isCancel(err)) return;
        const hold = checkoutHoldError(err);
        setSeatedError(hold);
      } finally {
        checkoutBusyRef.current = false;
        setCheckingOut(false);
      }
      return;
    }
    setScreen("checkout");
  }, [authReady, checkingOut, checkoutEvent, info.code, info.limit, info.slug, isAuthenticated, max, router, seats, setSeatedError]);

  const checkoutOnPay = useCallback(() => {
    void continueToCheckout();
  }, [continueToCheckout]);

  if (screen === "done") {
    return <DemoDone team={team} method={paidWith}
      lines={groupSeats(seats).map((g) => ({ title: g.ga ? `${g.section} · No assigned seat` : `Sec ${g.section} · Row ${g.row} · ${g.count === 1 ? "Seat" : "Seats"} ${g.seats}`, note: `${plural(g.count, g.ga ? "ticket" : "seat")} × ${money(g.price)}${g.offer ? ` · ${g.offer}` : ""}`, amount: g.price * g.count }))}
      flyer={{ crests: info.away.art ? [info.home.art, info.away.art] : [info.home.art], photo: info.home.art || info.away.art ? undefined : info.venue.photo }} title="You're going" againLabel="Pick more seats" onAgain={() => { setScreen("seats"); resetSelection(); }}
      text={<>{plural(groupSeats(seats).reduce((n, g) => n + g.count, 0), "ticket")} for {info.name}, now in your wallet. Doors open {info.doors ?? info.time} at {info.venue.name}.</>}
      more={{ browse: "/browse/", team: { name: team.name, href: `/${team.slug}/` } }} subject={{ title: info.name, line: `${info.day}, ${info.date} · ${info.time} · ${info.venue.name}`, logo: team.logo }}
      items={groupSeats(seats).map((g) => ({ key: g.key, title: `Sec ${g.section} · Row ${g.row} · ${g.count === 1 ? "Seat" : "Seats"} ${g.seats}`, note: plural(g.count, "seat"), seat: { section: g.section, row: g.row, seats: g.seats, count: g.count } }))} />;
  }
  if (screen === "checkout") {
    return <MapVenue.Provider value={playerVenue && !["api", "pending"].includes(playerVenue) ? playerVenue : apiPlanKey()}><CheckoutView onBack={() => setScreen("seats")} onExpired={() => { resetSelection(); setScreen("seats"); }} holdSeconds={CHECKOUT_HOLD_SECONDS} productTitle={info.name} productNote={`${info.date} · ${info.venue.name}`} logo={team.logo}
      intro="Complete your purchase to lock in your seats." total={total} onPaid={(p) => { recordDemoOrder({ title: info.name, day: info.day, date: `${info.day}, ${info.date}`, time: info.time, doors: info.doors ?? info.time, venue: info.venue.name, city: info.venue.line, row: groupSeats(seats).map((g) => g.ga ? "No assigned seat" : `Sec ${g.section} · Row ${g.row}`).join(", "), seats: groupSeats(seats).flatMap((g) => g.ga ? Array(g.count).fill("GA") : String(g.seats).split(/,\s*/)), total: `$${Number(total).toFixed(2)}`, art: info.away.art || info.home.art }); setPaidWith(p?.method); setScreen("done"); }}
      lines={groupSeats(seats).map((g) => ({ key: g.key, seat: { section: g.section, row: g.row, seats: g.seats, count: g.count, venueSlug: info.venue.slug }, title: g.ga ? `${g.section} · No assigned seat` : `Sec ${g.section} · Row ${g.row}`, note: `${plural(g.count, g.ga ? "ticket" : "seat")} × ${money(g.price)}${g.offer ? ` · ${g.offer}` : ""}`, amount: g.price * g.count }))} /></MapVenue.Provider>;
  }

  return (
    <>
      <div className="ev">
        <AnimatePresence initial={false}>
          {screen === "seats" && (
            <SeasonScene key="scene" team={team} games={[]} n={1} phase={phase} levels={levels} maxSeats={max} origin={ORIGIN} venueName={info.venue.name} venueSlug={info.venue.slug}
              ticketScheduled={ticketScheduled} ticketScheduledAt={ticketScheduledAt} ticketSoldOut={ticketSoldOut}
              onBack={leave} onPay={checkoutOnPay}
              payLabel={liveCheckoutEnabled() ? "Checkout" : "Continue"}
              payPending={checkingOut}
              refreshInventory={svg.refreshInventory}
              eventRecord={svg.eventRecord}
              {...(player.on ? { mapSlot: player.mapSlot, findSeats: player.findSeats, onParty: player.onParty, onRange: player.onRange } : {})} playerVenue={playerVenue} playerApi={playerApi} onPlayerFailed={() => setPlayerFailed(true)}
              eventMode={{
                title: worstTitle ?? info.name, backLabel: "Back", detailsTitle: info.name, detailsText: `${info.day}, ${info.date} · ${info.time}`,
                /* 2026-11-28 a calm grouped list (GameDetails.tsx): the game, when, the venue, good to know. The game page's photo stage and ticket-shaped facts were too much here. */
                details: <GameDetails info={info} />,
              }} />
          )}
        </AnimatePresence>
      </div>
      <AlertDialog open={!!seatedError} onOpenChange={(o) => { if (!o) setSeatedError(null); }}>
        <AlertDialogContent size="sm" style={seatmapDialogAccent}>
          <AlertDialogHeader>
            <AlertDialogTitle>{seatedError?.title}</AlertDialogTitle>
            <AlertDialogDescription>{seatedError?.message}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setSeatedError(null)}>{seatedError?.buttonText || "Close"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

