"use client";

import { useEffect, useRef } from "react";
import type { MotionValue } from "framer-motion";
import useSeatmapStore from "@/stores/seatmapStore";
import type { TicketGroup } from "@/stores/filtersStore";
import { sectionImageIdentifiers } from "@/lib/seatView";
import { stillKey, stills } from "@/lib/seat-still";
import { ticketGroupUnitPrice } from "@/lib/ticketGroupUnitPrice";
import { gaShown, inRowOf, reselect, seatTables } from "./SeasonSeatmap";
import { setLocatorLook } from "./SectionLocator";

/* The WebGL map player as the seat scene's map, with the real listings. It speaks the host contract in public/maps-2d/apps/experience/runtime/host-bridge.js:
   what is for sale (the seat store's seat table, which already follows the party size, price and kind filters) goes to the player by section, row and seat
   number; the seats picked, and where to look, follow the store; taps come back as the same calls the SVG map makes (a seat pick, a section tap). The player draws
   no seat card and keeps no cart of its own here: the listing panel and the dock beside it do that. */

const norm = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
const nameOf = (g: TicketGroup) => g.sectionName || g.sectionNumber;
const rowOf = (g: TicketGroup) => g.rowName || g.rowNumber;
/* a seat table entry does not carry the seat number; the map data does (seatNumberOf in SeasonSeatmap reads it the same way) */
const numberOf = (id: unknown, g: TicketGroup) => useSeatmapStore.getState().data?.seats?.[String(id)]?.seatNumber ?? g.seatNumber;
const refOf = (g: TicketGroup, id: unknown = g.seatId) => ({ section: nameOf(g), row: rowOf(g), number: numberOf(id, g) });
const keyOf = (section: unknown, row: unknown, number: unknown) => `${norm(section)}|${norm(row)}|${String(number)}`;
const locked = (g: TicketGroup) => Boolean(g.offer?.accessCode && !g.offer?.unlocked);

/* the mounted player, for the buttons elsewhere on the page that open its 3D view (the listing's "View from the seats"): false when there is no player or no seat is picked */
let viewer: (() => boolean) | null = null;
export const viewFromSeat = (): boolean => (has3d ? viewer?.() ?? false : false);
/* does the venue map have a 3D view (its venue.json view3d); a map without one shows the team's photo, else the generated section map */
let has3d = false;
const has3dListeners = new Set<() => void>();
export const mapHas3D = () => has3d;
/* whether the 3D view is open, for the page's own pictures (the listing's carousel swings to the plan while it is) */
let seatOpenNow = false;
export const seatViewIsOpen = () => seatOpenNow; // for a control that mounts while the view is already open (the pill appears when the listings fold away)
let closer: (() => void) | null = null;
/* the page's own Back button: flies back to the map */
export const closeSeatView = () => closer?.();
const seatReadyListeners = new Set<(ready: boolean) => void>();
export const onSeatViewReady = (f: (ready: boolean) => void) => { seatReadyListeners.add(f); return () => { seatReadyListeners.delete(f); }; };
const seatViewListeners = new Set<(open: boolean) => void>();
export const onSeatViewOpen = (f: (open: boolean) => void) => { seatViewListeners.add(f); return () => { seatViewListeners.delete(f); }; };
export const onMapHas3D = (f: () => void) => { has3dListeners.add(f); return () => { has3dListeners.delete(f); }; };
/* stills of the 3D view from a section, asked of the mounted player (one at a time, from the middle seat of the section), for the listing pictures. Kept for the page's life. */
let snapper: ((section: string, row?: string, number?: string, priority?: boolean, hires?: boolean) => Promise<string | null>) | null = null;
const shots = stills; // shared with the checkout (lib/seat-still.ts), which opens after this player has gone
const shotListeners = new Set<() => void>();
export const onSnapperReady = (f: () => void) => { shotListeners.add(f); return () => { shotListeners.delete(f); }; };
/* a seat of the section (its row and number) gives the view from that seat, not from the middle of the section */
export function sectionShot(section: string, seat?: { row: string; number: string }, priority = false, hires = false): Promise<string | null> | null {
  if (!has3d || !snapper) return null;
  const k = stillKey(section, seat, hires);
  let p = shots.get(k);
  if (!p) { p = snapper(section, seat?.row, seat?.number, priority, hires); shots.set(k, p); p.then((u) => { if (!u && shots.get(k) === p) shots.delete(k); }); } // a still that could not be made (the 3D view was open) is asked for again next time
  return p;
}
/* 2026-12-02 a section's picture made ahead of time (npm run map:views <slug>, public/maps-2d/views/<slug>/): a plain image file, the same still the player would make
   for the section, so a listing card neither waits for the 3D arena nor has the player draw it while the list scrolls. A venue with none baked asks the player as before. */
let baked: { slug: string; recipe: string; sections: Record<string, string> } | null = null, bakedFor = "";
const bakedListeners = new Set<() => void>();
export const onBakedViews = (f: () => void) => { bakedListeners.add(f); return () => { bakedListeners.delete(f); }; };
export const bakedView = (section: string) => { const f = baked?.sections[norm(section)]; return f && baked ? `/maps-2d/views/${baked.slug}/${f}?r=${baked.recipe}` : null; };
function loadBakedViews(slug: string) {
  if (bakedFor === slug) return; bakedFor = slug; baked = null;
  fetch(`/maps-2d/views/${slug}/index.json`).then((r) => (r.ok ? r.json() : null)).then((ix) => { if (bakedFor === slug && ix?.sections) { baked = { slug, recipe: String(ix.recipe ?? ""), sections: ix.sections }; bakedListeners.forEach((f) => f()); } }).catch(() => {});
}
/* the large still of the picked seats, for the checkout: asked for by the scene when the pick's page opens on a phone */
let hiShot: (() => void) | null = null;
export const checkoutStill = () => hiShot?.();
/* the mounted player, for "Show the whole map" elsewhere on the page */
let resetter: (() => void) | null = null;
export const resetMapView = () => resetter?.();

export function PlayerSeatmap({ venue, api, onLoadFailed, onMapReady, theme, onSeatPick, onSeatView, party, photoVenue, covered, insets, deckH, sheetHidden, team, onLockedSeat, onBlockedSeat, tall, staticMap, pins, onView, onSectionCleared, onContinue, pickTotal, className }: { /** a map that has no venue folder: the ticketing API's own seat map (the response the page already holds) and the address of its artwork; the player converts it (runtime/api-map.js) */ api?: { map: unknown; art: string }; /** the player could not load the map: the page may fall back to its own */ onLoadFailed?: () => void; /** the WebGL map finished loading (host `ready` message): for the page loading overlay only */ onMapReady?: () => void; /** the buyer pressed Continue in the 3D view (it has closed): go on to checkout */ onContinue?: () => void; /** the total of the picked seats, as text, for that button */ pickTotal?: string; /** a phone page: the map is a fixed overview (taps report sections, no pan or zoom, vertical swipes scroll the page) */ staticMap?: boolean; /** page section id -> a short text (the cheapest price) for that section's badge on a static map */ pins?: Record<string, string>; venue: string; theme: "light" | "dark"; onSeatPick: (seatId: string) => void; /** a seat that is not on offer was tapped (taken, or in a row too short for the party): its id, for the page to say why */ onBlockedSeat?: (seatId: string) => void; /** the 3D view from a seat opened or closed */ onSeatView?: (open: boolean) => void; /** how many tickets are wanted: hovering a seat shows the stretch that would be picked with it */ party?: number; /** the venue folder of the section pictures (the view from the seats), shown on the hover card */ photoVenue?: string; /** a phone's sheet is over the map: the seat key and the minimap keep out of the way until the map has the whole screen */ covered?: boolean; /** the room the page's own overlays take over the map's edges (CSS px): the map fits inside what is left */ insets?: { top?: number; right?: number; bottom?: number; left?: number }; /** a phone: the page's deck height while it moves; the seat key and the map buttons ride its top edge (the page caps it at the height the map is fitted to), the camera does not move */ deckH?: MotionValue<number>; /** a wide screen: the page's side sheet is folded away, so the 3D view carries its own locator */ sheetHidden?: boolean; /** the team colour (#rrggbb): the map's seats and section covers take it and its shades (picked seats stay green) */ team?: string; /** a seat behind a code was tapped */ onLockedSeat?: () => void; /** a phone with a drawer: the player is drawn at the full screen height and the map card crops it, so dragging the drawer never resizes the map (that is what made it slow); the cropped part is a bottom inset */ tall?: boolean; /** the sections now in view once the map settles (their page ids), or null while it shows the whole venue */ onView?: (sectionIds: string[] | null) => void; /** the buyer tapped outside the open section */ onSectionCleared?: () => void; className?: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const pick = useRef(onSeatPick);
  const viewed = useRef(onSeatView);
  const partyRef = useRef(party ?? 1);
  const venueRef = useRef(photoVenue);
  const lockedRef = useRef(onLockedSeat);
  const blockedRef = useRef(onBlockedSeat);
  const viewRef = useRef(onView);
  const clearedRef = useRef(onSectionCleared);
  const continueRef = useRef(onContinue);
  const totalRef = useRef(pickTotal);
  useEffect(() => { lockedRef.current = onLockedSeat; blockedRef.current = onBlockedSeat; viewRef.current = onView; clearedRef.current = onSectionCleared; continueRef.current = onContinue; totalRef.current = pickTotal; });
  useEffect(() => { if (venue && !["default", "api", "pending"].includes(venue)) loadBakedViews(venue); }, [venue]);
  const apiRef = useRef(api), failedRef = useRef(onLoadFailed), mapReadyRef = useRef(onMapReady);
  useEffect(() => { apiRef.current = api; failedRef.current = onLoadFailed; mapReadyRef.current = onMapReady; });
  useEffect(() => { pick.current = onSeatPick; viewed.current = onSeatView; partyRef.current = party ?? 1; venueRef.current = photoVenue; });
  /* the page's layout and theme, sent again the moment the player says it is ready: the timed sends below stop after a few seconds, and a slow phone can take longer than that to load the map */
  const onReady = useRef<() => void>(() => {});


  useEffect(() => {
    const origin = window.location.origin;
    let ready = false, revision = 0, timer = 0, lastSig = "", ids: Map<string, string> | null = null, sections: Map<string, string> | null = null, names: Map<string, string> | null = null;
    const tables = () => {
      if (ids && sections && names) return { ids, sections, names };
      const t = seatTables(); ids = new Map(); sections = new Map(); names = new Map();
      /* every section on the map, by its name: a section with nothing for sale (sold out, or not on sale for this game) still narrows the list when tapped */
      for (const [sid, sec] of Object.entries(useSeatmapStore.getState().data?.sections ?? {})) {
        const nm = String((sec as { sectionName?: string; sectionNumber?: string }).sectionName ?? (sec as { sectionNumber?: string }).sectionNumber ?? "");
        if (nm) { sections.set(norm(nm), sid); names.set(sid, nm); }
      }
      for (const [id, g] of Object.entries(t?.lookup ?? {})) {
        if (g.GA !== false) continue;
        ids.set(keyOf(nameOf(g), rowOf(g), numberOf(id, g)), id);
        const sid = String(g.sectionId ?? "");
        if (sid) { sections.set(norm(nameOf(g)), sid); names.set(sid, String(nameOf(g) ?? "")); }
      }
      return { ids, sections, names };
    };
    /* a section's page id from the name the player uses for it; names can differ a little between the player's map and the page's ("Standing Room" and "Standing Room
       Only", "Lounge" and "Carlsberg Lounge"), so a name that holds the other one counts when there is no exact match */
    const sidOf = (name: unknown) => {
      const k = norm(name), t = tables().sections;
      if (!k) return undefined;
      const exact = t.get(k); if (exact) return exact;
      for (const [n, sid] of t) if (n.length > 2 && (n.includes(k) || k.includes(n))) return sid;
      return undefined;
    };
    pushPins.current = () => { if (!ready) return; const t = tables(); const lab = pinsRef.current; post({ type: "pins", pins: Object.entries(lab).map(([sid, label]) => ({ section: t.names.get(sid), label })).filter((x) => x.section) }); };
    const post = (message: Record<string, unknown>) => frame.current?.contentWindow?.postMessage({ target: "maps2d", v: 1, ...message }, origin);
    const shotWaits = new Map<string, (url: string | null) => void>();

    const pushInventory = () => {
      if (!ready || !useSeatmapStore.getState().data) return; // the map can be up before the page has the game's seats: nothing is sent until they are known (an empty list would paint every seat as taken)
      const { seatLookupTable } = useSeatmapStore.getState();
      const seats = Object.entries(seatLookupTable).filter(([, g]) => g.GA === false && g.price != null).map(([id, g]) => ({ ...refOf(g, id), price: Math.round(ticketGroupUnitPrice(g) * 100), offer: g.offer?.name?.trim() || undefined, standard: g.offer?.isDefaultOffer || undefined, status: locked(g) ? "locked" : "available" }));
      /* general-admission areas: how many tickets are left, at what price, open or behind a code (the player shows them on the map; buying happens on the page) */
      const ga = gaShown().map((a) => ({ section: a.name, available: a.available, price: Math.round(a.price * 100), offer: a.offerName ?? "Standard", standard: !a.offerName, locked: a.locked })); // the area as one pool: its open tiers together, from the cheapest
      /* the same inventory again is not sent: taking it in is the player's heaviest step (every seat recoloured), and a new seat table does not always mean new seats */
      const sig = seats.map((x) => `${x.section}/${x.row}/${x.number}:${x.price}:${x.status}:${x.offer ?? ""}`).join("|") + "#" + ga.map((x) => `${x.section}:${x.available}:${x.price}:${x.locked}`).join("|");
      if (sig === lastSig) return;
      lastSig = sig;
      post({ type: "inventory", revision: ++revision, currency: "USD", seats, ga });
    };
    // The page changes a selection in steps (clear it, then add the seats one by one), each step its own store update. Sent as they come, the player would show the seats let go and
    // picked again one at a time: they flash back to plain and move in again. So the steps of one change are gathered and sent as the one selection they end up as.
    let selectionTimer = 0;
    const sendSelection = () => {
      window.clearTimeout(selectionTimer); selectionTimer = 0;
      if (!ready) return;
      post({ type: "selection", seats: useSeatmapStore.getState().selectedFromMap.filter((g) => g.GA === false).map((g) => refOf(g)) });
    };
    const pushSelection = () => { if (!selectionTimer) selectionTimer = window.setTimeout(sendSelection, 0); };
    const flushSelection = () => { if (selectionTimer) sendSelection(); }; // a focus follows the selection it belongs to, never goes ahead of it
    const soon = () => { window.clearTimeout(timer); timer = window.setTimeout(pushInventory, 60); };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== origin) return;
      const m = event.data as { source?: string; v?: number; type?: string; [k: string]: unknown };
      if (!m || m.source !== "maps2d" || m.v !== 1) return;
      if (m.type === "needMap") { if (apiRef.current) post({ type: "apiMap", map: apiRef.current.map }); return; } // the player is waiting for the API's map (?map=host)
      if (m.type === "loadFailed") { failedRef.current?.(); return; }
      if (m.type === "boot") { onReady.current(); return; } // the player has just started (the map is still loading): it gets the page's layout and theme straight away
      if (m.type === "ready") {
        has3d = !!m.has3d; has3dListeners.forEach((f) => f());
        /* stills wait until the map has settled: the first one builds the 3D arena, which holds the page for a moment */
        if (has3d && !snapper) window.setTimeout(() => { snapper = (section, row, number, priority, hires) => new Promise((done) => { const key = `${norm(section)}:${Math.random().toString(36).slice(2, 8)}`; shotWaits.set(key, done); post({ type: "snapshot", key, section, row, number, priority: !!priority, hires: !!hires }); }); shotListeners.forEach((f) => f()); }, 2500);
        ready = true; ids = sections = names = null; lastSig = ""; pushInventory(); pushSelection(); pushPins.current(); onReady.current(); mapReadyRef.current?.();
        post({ type: "party", n: partyRef.current });
        // the view from each section, for the hover card (the same pictures the listing shows)
        if (venueRef.current) {
          const photos: Record<string, string> = {};
          for (const sec of (m.sections as { id: string; name: string }[]) ?? []) {
            const key = sectionImageIdentifiers(null, sec.name).find((x) => /^[a-z0-9-]+$/.test(x));
            if (key) photos[sec.name] = `/api/seat-view/?venue=${encodeURIComponent(venueRef.current)}&section=${encodeURIComponent(key)}&type=seat-view&w=480`;
          }
          post({ type: "viewPhotos", photos });
        }
      }
      else if (m.type === "snapshot") {
        const done = shotWaits.get(String(m.key)); shotWaits.delete(String(m.key)); done?.(typeof m.url === "string" ? m.url : null);
      }
      else if (m.type === "seat") {
        const r = m.seat as { section: unknown; row: unknown; number: unknown };
        if (m.status === "locked") { lockedRef.current?.(); return; } // a seat held for a code: the page asks for the code
        const id = tables().ids.get(keyOf(r.section, r.row, r.number));
        if (id && useSeatmapStore.getState().seatLookupTable[id]) pick.current(id);
        else if (id) blockedRef.current?.(id);
      } else if (m.type === "section") {
        const sid = sidOf((m.section as { name: string }).name);
        if (sid) useSeatmapStore.getState().noteSectionTap(sid);
      } else if (m.type === "sectionCleared") {
        clearedRef.current?.();
      } else if (m.type === "continue") {
        continueRef.current?.();
      } else if (m.type === "view") {
        if (m.whole) viewRef.current?.(null);
        else viewRef.current?.(((m.sections as { name: string }[]) ?? []).map((sec) => tables().sections.get(norm(sec.name))).filter((x): x is string => !!x));
      } else if (m.type === "seatViewChanged") {
        seatOpenNow = Boolean(m.open); if (!m.open) setLocatorLook(null); viewed.current?.(Boolean(m.open)); seatViewListeners.forEach((f) => f(Boolean(m.open)));
      } else if (m.type === "seatViewLook") {
        if (seatOpenNow && typeof m.angle === "number") setLocatorLook(m.angle);
      } else if (m.type === "seatViewReady") {
        seatReadyListeners.forEach((f) => f(Boolean(m.ready)));
      } else if (m.type === "cart") {
        const picked = ((m.seats as { section: unknown; row: unknown; number: unknown }[]) ?? []).map((r) => tables().ids.get(keyOf(r.section, r.row, r.number))).filter((x): x is string => !!x);
        /* a pick is one row: seats added in the 3D view in another row start the pick over in the row of the seat added last (the player is sent the result) */
        const before = new Set(useSeatmapStore.getState().selectedFromMap.map((g) => String(g.seatId)));
        const added = picked.filter((id) => !before.has(id));
        const kept = picked.length ? inRowOf(picked, added[added.length - 1] ?? picked[0]) : picked;
        if (kept.length) reselect(kept);
      }
    };
    window.addEventListener("message", onMessage);
    const open = () => {
      /* every picked seat is shown (green) in the view, and it is seen from the middle one of them (a switch in the view moves it to another) */
      const gs = useSeatmapStore.getState().selectedFromMap.filter((x) => x.GA === false);
      if (!gs.length || !ready) return false;
      const refs = gs.map((g) => refOf(g)).sort((a, b) => Number(a.number) - Number(b.number) || String(a.number).localeCompare(String(b.number)));
      post({ type: "seatView", seat: refs[Math.floor((refs.length - 1) / 2)], seats: refs, total: continueRef.current ? totalRef.current ?? "" : "" });
      return true;
    };
    viewer = open;
    closer = () => post({ type: "closeSeatView", animate: true });
    /* the seats picked changed while the 3D view is open (the seat switch in the side sheet): the view follows */
    const syncView = () => {
      const gs = useSeatmapStore.getState().selectedFromMap.filter((x) => x.GA === false); if (!gs.length || !ready) return;
      const refs = gs.map((g) => refOf(g)).sort((a, b) => Number(a.number) - Number(b.number) || String(a.number).localeCompare(String(b.number)));
      post({ type: "seatViewTo", seat: refs[Math.floor((refs.length - 1) / 2)], seats: refs });
    };
    const reset = () => post({ type: "resetView" });
    resetter = reset;

    /* the 3D still of the seats picked is made as soon as they are picked, whichever way (a listing, a tap on the map, the seat switch), so the checkout that follows has it for its background and its pictures */
    let warmTimer = 0;
    let hiTimer = 0;
    const warmStill = () => {
      window.clearTimeout(warmTimer); window.clearTimeout(hiTimer);
      warmTimer = window.setTimeout(() => {
        if (!has3d || !snapper) return;
        const gs = useSeatmapStore.getState().selectedFromMap.filter((x) => x.GA === false); if (!gs.length) return;
        const refs = gs.map((g) => refOf(g)).sort((a, b) => Number(a.number) - Number(b.number) || String(a.number).localeCompare(String(b.number)));
        const mid = refs[Math.floor((refs.length - 1) / 2)];
        const at = { row: String(mid.row), number: String(mid.number) };
        sectionShot(String(mid.section), at, true); // the small one for the cards, at the front of the queue
        /* 2026-12-02 the large, sharp one for the checkout is drawn 2.5 s later and only when the map is at rest: drawn right behind the small one it held the page
           for a moment (measured 0.1 s on a laptop, several times that on a phone) while the map was still settling on the seats. A pick changed meanwhile starts over. */
        hiShot = () => { sectionShot(String(mid.section), at, false, true); };
        /* a phone draws it only when the pick's own page opens (checkoutStill, called by the scene): that page covers the map, so the moment it takes (measured up to 0.7 s
           on a laptop the first time) is not seen as a stutter of the map. A wide screen has no such page and keeps the timer. */
        window.clearTimeout(hiTimer); if (!window.matchMedia("(pointer: coarse)").matches) hiTimer = window.setTimeout(() => hiShot?.(), 2500);
      }, 500);
    };
    shotListeners.add(warmStill); // the arena has just become ready: a seat already picked gets its still now
    const unsub = useSeatmapStore.subscribe((s, prev) => {
      if (s.data !== prev.data) ids = sections = names = null; // the game's seats have come (or changed): the name and id tables are made again
      if (s.seatLookupTable !== prev.seatLookupTable || s.data !== prev.data) soon();
      if (s.selectedFromMap !== prev.selectedFromMap) { pushSelection(); warmStill(); if (seatOpenNow) syncView(); }
      if (s.focusSeats !== prev.focusSeats && s.focusSeats) {
        flushSelection();
        const lookup = seatTables()?.lookup ?? {};
        const seats = s.focusSeats.seatIds.filter((id) => lookup[id]).map((id) => refOf(lookup[id], id));
        if (seats.length && !staticRef.current) post({ type: "focus", seats, centre: !!s.focusSeats.centre });
      } else if (s.focusRequest !== prev.focusRequest && s.focusRequest) {
        const name = tables().names.get(String(s.focusRequest.sectionId));
        if (name && !staticRef.current) post({ type: "focus", section: name });
      }
    });
    /* the picked seats stay in the middle of the map: when the map card changes size (the drawer came to rest higher or lower), the player slides them to the middle of the room left (no zoom) */
    let sized = 0, lastSize = "", liveFrame = 0;
    const ro = new ResizeObserver(([e]) => {
      const k = `${Math.round(e.contentRect.width)}x${Math.round(e.contentRect.height)}`;
      if (k === lastSize) return;
      const first = !lastSize; lastSize = k;
      if (first) return;
      if (!liveFrame) liveFrame = requestAnimationFrame(() => { liveFrame = 0; sendLayout(); }); // the visible part follows the drawer frame by frame
      window.clearTimeout(sized);
      /* 2026-11-30 once the card has stopped, the player hears its final room. It does not get a "focus" any more: that re-framed the seats (a flight, and a new zoom when they were small); the player itself slides the picked seats to the middle of the room at the zoom they have (flat-webgl setSafeArea) */
      sized = window.setTimeout(() => { if (ready) sendLayout(); }, 160);
    });
    const box = frame.current?.parentElement ?? frame.current;
    if (box) ro.observe(box);
    const hello = window.setTimeout(() => post({ type: "hello" }), 1500); // the player may have said ready before this listened
    return () => { shotListeners.delete(warmStill); window.clearTimeout(warmTimer); window.clearTimeout(hiTimer); ro.disconnect(); window.clearTimeout(sized); cancelAnimationFrame(liveFrame); if (viewer === open) viewer = null; if (resetter === reset) resetter = null; snapper = null; window.removeEventListener("message", onMessage); unsub(); window.clearTimeout(timer); window.clearTimeout(selectionTimer); window.clearTimeout(hello); };
  }, []);

  /* a light map takes the colour of the panels around it (the listing box): read from the page after the theme has settled, so the two are one surface; a dark map keeps its own */
  const sendTheme = () => {
    let background: string | undefined;
    if (theme === "light") {
      for (let el = frame.current?.parentElement; el; el = el.parentElement) {
        const c = getComputedStyle(el).backgroundColor;
        if (c && c !== "rgba(0, 0, 0, 0)" && c !== "transparent") { background = c; break; }
      }
    }
    frame.current?.contentWindow?.postMessage({ target: "maps2d", v: 1, type: "theme", theme, background }, window.location.origin);
  };
  useEffect(() => {
    sendTheme();
    const t = window.setTimeout(sendTheme, 250), u = window.setInterval(sendTheme, 1500), stop = window.setTimeout(() => window.clearInterval(u), 9000); // until the player listens
    return () => { window.clearTimeout(t); window.clearInterval(u); window.clearTimeout(stop); };
  }, [theme]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { frame.current?.contentWindow?.postMessage({ target: "maps2d", v: 1, type: "party", n: party ?? 1 }, window.location.origin); }, [party]);
  /* the player's controls follow the page's layout (a phone zooms by pinch), not the width of its own frame; on a phone with the sheet over the map, the seat key and minimap wait until the map has the whole screen */
  const coveredRef = useRef(Boolean(covered));
  const sheetHiddenRef = useRef(Boolean(sheetHidden));
  const staticRef = useRef(Boolean(staticMap));
  const pinsRef = useRef<Record<string, string>>(pins ?? {});
  const pushPins = useRef<() => void>(() => {});
  /* how much of a tall player the map card hides at the bottom right now */
  /* a phone: the deck is measured from the bottom of the screen, the player's frame ends a little above it (the page's margin) */
  const gap = () => { const f = frame.current; return f ? Math.max(0, Math.round(window.innerHeight - f.getBoundingClientRect().bottom)) : 0; };
  const hidden = () => { const f = frame.current, b = f?.parentElement; return f && b ? Math.max(0, Math.round(f.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom)) : 0; };
  const insetsRef = useRef(insets ?? {});
  const insetsKey = JSON.stringify(insets ?? {});
  useEffect(() => { insetsRef.current = insets ?? {}; sendLayout(); }, [insetsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onReady.current = () => { sendLayout(); sendTheme(); }; });
  const sendLayout = () => frame.current?.contentWindow?.postMessage({ target: "maps2d", v: 1, type: "layout", phone: window.matchMedia("(max-width: 767px)").matches, fit: window.matchMedia("(min-width: 1024px)").matches ? 1 : 0 /* 2026-11-29 desktop: the whole venue fills its card (no extra 15% margin), about a fifth bigger */, covered: coveredRef.current, nosheet: sheetHiddenRef.current, static: staticRef.current, insets: (() => { const cut = hidden(); const phone = window.matchMedia("(max-width: 767px)").matches; return { ...insetsRef.current, bottom: Math.max(0, (insetsRef.current.bottom ?? 0) - (phone ? gap() : 0)) + cut, cut }; })() }, window.location.origin);
  useEffect(() => { coveredRef.current = Boolean(covered); sendLayout(); }, [covered]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { sheetHiddenRef.current = Boolean(sheetHidden); sendLayout(); }, [sheetHidden]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!deckH) return;
    let raf = 0, rest = 0;
    const send = (live: boolean) => frame.current?.contentWindow?.postMessage({ target: "maps2d", v: 1, type: "deckLive", live, bottom: Math.max(0, deckH.get() - gap()) + hidden() }, window.location.origin);
    const off = deckH.on("change", () => {
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; send(true); }); // at most one message a frame
      window.clearTimeout(rest); rest = window.setTimeout(() => send(false), 140); // still for a moment: it rests
    });
    return () => { off(); cancelAnimationFrame(raf); window.clearTimeout(rest); };
  }, [deckH]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { staticRef.current = Boolean(staticMap); sendLayout(); pushPins.current(); }, [staticMap]); // eslint-disable-line react-hooks/exhaustive-deps
  const pinsKey = JSON.stringify(pins ?? {});
  useEffect(() => { pinsRef.current = pins ?? {}; pushPins.current(); }, [pinsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const q = window.matchMedia("(max-width: 767px)");
    const send = () => sendLayout();
    send();
    const t = window.setInterval(send, 1500); // until the player has loaded and listens; cheap, and it stops with the page
    const stop = window.setTimeout(() => window.clearInterval(t), 9000);
    q.addEventListener("change", send);
    return () => { window.clearInterval(t); window.clearTimeout(stop); q.removeEventListener("change", send); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const teamParam = team && /^#[0-9a-f]{6}$/i.test(team) ? `&team=${encodeURIComponent(team)}` : "";
  const src = `/maps-2d/apps/experience/index.html?host=1&dummy=0${teamParam}&theme=${theme}&hostOrigin=${encodeURIComponent(typeof window === "undefined" ? "" : window.location.origin)}${api ? `&map=host&svg=${encodeURIComponent(api.art)}` : venue && venue !== "default" ? `&venue=${encodeURIComponent(venue)}` : ""}`;
  return <iframe ref={frame} title="Choose your seats" src={src} onLoad={() => { sendLayout(); sendTheme(); }} className={className ?? (tall ? "absolute inset-x-0 top-0 h-[100lvh] w-full border-0" : "absolute inset-0 h-full w-full border-0")} />;
}
