"use client";

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ArrowCounterClockwise, ArrowsClockwise, CaretDown, Crosshair, Lock, Minus, Plus, Star, Wheelchair } from "@phosphor-icons/react";
import type { SeatmapSeat } from "@/lib/seatmapLookups";
import Button from "@/components/atoms/Button";
import { Loader } from "@/components/ui/loader";
import {
  createSeatLookupTables,
  createSectionLookupTable,
  isSectionCoverVenue,
} from "@/lib/seatmapLookups";
import useFiltersStore from "@/stores/filtersStore";
import useSeatmapStore from "@/stores/seatmapStore";
import type { TicketGroup } from "@/stores/filtersStore";
import SeatmapIcons from "./SeatmapIcons";
import SeatLayer from "./SeatLayer";
import SeatmapSections from "./SeatmapSections";
import SeatmapTooltip, { type SeatmapTooltipTarget } from "./SeatmapTooltip";
import SeatmapSectionTip, { type SectionTipTarget } from "./SeatmapSectionTip";
import { useImageReady } from "@/hooks/useImageReady";

const PAN_THRESHOLD_PX = 5;
/** Softens pinch scale changes so zoom feels less jumpy on iOS. */
const PINCH_ZOOM_DAMPING = 0.7;

/**
 * Same ZoomLevel % formula as the legacy SvgSeatmap `calculateScalePercentage`.
 * Default fit ≈ 0; ~3.2× fit ≈ 22.
 */
function calculateScalePercentage(scale: number, originalScale: number) {
  const base = Math.max(originalScale, 0.001);
  const ratio = scale / base;
  return Number(((ratio * 100 - 100) / 10).toFixed(0));
}

/** Flat map: the sections are a faint tint under the seats and the seats are always drawn, so nothing swaps as you zoom (the swap was the hitch). One switch, in case the old look is wanted back. */
const FLAT_MAP = true;

const LOCKED_SEAT_COLOR = "#353945";
const ACCESSIBLE_SEAT_COLOR = "#F4BC16";
const RESALE_SEAT_COLOR = "#E06C35";
const EXCLUSIVE_SEAT_COLOR = "#9757D7";

function seatIsAccessible(seat: SeatmapSeat | undefined, group: TicketGroup | undefined) {
  const accessibleType =
    seat?.accessibleType ||
    seat?.accessiblityType ||
    seat?.accessibilityType ||
    (group?.accessibleType as string | undefined) ||
    (group?.accessiblityType as string | undefined) ||
    (group?.accessibilityType as string | undefined);
  return Boolean(accessibleType) || Boolean(seat?.accessible || group?.accessible);
}

function seatLegendPresence(
  seatLookup: Record<string, TicketGroup>,
  seats: Record<string, SeatmapSeat> | undefined,
) {
  const flags = {
    locked: false,
    accessible: false,
    exclusive: false,
    resale: false,
    accessibleResale: false,
  };
  for (const [seatId, group] of Object.entries(seatLookup)) {
    if (group.GA === false && group.offer?.accessCode && !group.offer?.unlocked) flags.locked = true;
    const seat = seats?.[seatId];
    const accessible = seatIsAccessible(seat, group);
    if (accessible) flags.accessible = true;
    if (group.resale) {
      flags.resale = true;
      if (accessible) flags.accessibleResale = true;
    }
    if ((group.offer as { inventoryType?: string } | undefined)?.inventoryType === "exclusive") {
      flags.exclusive = true;
    }
  }
  return flags;
}

function LegendSectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-h-muted">
      {children}
    </p>
  );
}

function LegendSwatch({
  color,
  children,
}: {
  color: string;
  children?: ReactNode;
}) {
  if (!children) {
    return <i className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />;
  }
  return (
    <span
      className="relative grid size-2.5 shrink-0 place-items-center rounded-full"
      style={{ background: color }}
      aria-hidden
    >
      {children}
    </span>
  );
}

/** Legacy zoom-level % below which cover-venue seats stay hidden without a section focus. */
const SEAT_HIDE_MAX_PERCENT = 22;

type Viewport = { scale: number; posX: number; posY: number };
type Point = { x: number; y: number };

function getTouchDistance(p1: Point, p2: Point) {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

function getTouchCenter(p1: Point, p2: Point): Point {
  return { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
}

function runViewportAnimation(
  from: Viewport,
  to: Viewport,
  durationMs: number,
  onFrame: (v: Viewport) => void,
  onFinish?: () => void,
  rafRef?: { current: number | null },
) {
  if (rafRef?.current) cancelAnimationFrame(rafRef.current);
  const start = performance.now();
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / durationMs);
    const k = 1 - Math.pow(1 - t, 4); /* strong ease-out, shared feel with the sheet */
    onFrame({
      scale: from.scale + (to.scale - from.scale) * k,
      posX: from.posX + (to.posX - from.posX) * k,
      posY: from.posY + (to.posY - from.posY) * k,
    });
    if (t < 1) {
      const id = requestAnimationFrame(tick);
      if (rafRef) rafRef.current = id;
    } else {
      if (rafRef) rafRef.current = null;
      onFinish?.();
    }
  };
  const id = requestAnimationFrame(tick);
  if (rafRef) rafRef.current = id;
}

type Props = {
  className?: string;
  onUnlockOffer?: (offer: TicketGroup["offer"], code?: string) => void | Promise<string[]>;
  /** after the seat unlock card shows success, apply inventory on the map */
  onUnlockOfferApplied?: (names: string[]) => void;
  /** parent may dismiss the pinned seat unlock card before the map reload overlay (after verify API) */
  dismissUnlockTipRef?: React.MutableRefObject<(() => void) | null>;
  /**
   * `auto` (default): rebuild seat/section lookups from event ticket groups.
   * `external`: parent already populated seatmapStore lookups (e.g. packages).
   */
  lookupsMode?: "auto" | "external";
  /** room the page keeps for its own floating controls, in px: the map is fitted into what is left, so nothing sits on it (default: none) */
  inset?: { top: number; right: number; bottom: number; left: number };
  /** a colour (the team's) that themes the map: open sections and available seats wear it; sold out, resale, accessible and VIP keep their own meaning */
  accent?: string;
  /** the colour of a picked seat (default: dark with an accent) */
  selectedColor?: string;
  /** the seats a pick at this seat would take, lit together while the pointer is on it */
  hoverGroup?: (seatId: string) => string[] | null;
  /** the page owns the choices (a general-admission area, which ticket type a seat is bought as): its side sheet holds them, so no card opens over the map for them */
  pageOwnsChoices?: boolean;
  /** a seat that is not on offer was tapped (taken, or in a row too short for the party) */
  onBlockedSeat?: (seatId: string) => void;
  /** a seat was picked by tapping it on the map (not unpicked): the page can take the visitor to that seat's listing */
  onSeatPick?: (seatId: string) => void;
  /** the room that is free right now for zooming to a section or to seats (a sheet over the map changes height as it opens; the resting fit above keeps its own inset so it never jumps). Defaults to `inset`. */
  focusInset?: { top: number; right: number; bottom: number; left: number };
  /** the zoom buttons as frosted glass (the site's glass recipe) instead of the plain bordered ones */
  glassChrome?: boolean;
  /** sections to mark with a wheelchair pin, a button of a fixed size that stays easy to hit at any zoom (a page's accessibility filter uses it for spaces that are small on the map) */
  pins?: string[];
  /** a small price tag over each of these sections (the cheapest seat there, all in), so the map itself shows where the deals are; `best` marks the one worth a look first */
  pricePins?: { sid: string; label: string; best?: boolean }[];
  /** the section a listing or tag is pointing at right now: its tag is drawn dark */
  activeSection?: string | null;
  /** a tag hovered (or null when the pointer leaves it) and a tag chosen */
  onPinHover?: (sid: string | null) => void;
  onPinSelect?: (sid: string) => void;
  /** the map went back to the whole venue (the reset button, Escape): the page drops the section it had narrowed to */
  onSectionCleared?: () => void;
  /** the picture shown on a section's hover card: given the section's name or number, its address (null when there is none) */
  sectionPreview?: (section: string) => string | null;
  /** the pictures at the top of a card a click opened on a seat */
  seatPictures?: (section: string) => React.ReactNode;
};

/** the small whole-venue map in the corner (kept in the code, switched off for now) */
const SHOW_MINIMAP = false;

export default function InteractiveSeatmap({
  className = "",
  onUnlockOffer,
  onUnlockOfferApplied,
  dismissUnlockTipRef,
  lookupsMode = "auto",
  inset,
  accent,
  selectedColor,
  hoverGroup,
  pageOwnsChoices,
  onBlockedSeat,
  onSeatPick,
  focusInset,
  glassChrome = false,
  pins,
  pricePins,
  activeSection,
  onPinHover,
  onPinSelect,
  onSectionCleared,
  sectionPreview,
  seatPictures,
}: Props) {
  const inT = inset?.top ?? 0, inR = inset?.right ?? 0, inB = inset?.bottom ?? 0, inL = inset?.left ?? 0;
  /* seat key swatches match SeatLayer (org primary for open seats; green + check for picked) */
  const seatAvailableColor = accent ?? "var(--t, var(--green, #97dd62))";
  const seatSelectedColor = selectedColor ?? (accent ? "#0B1220" : "var(--t, var(--green, #97dd62))");
  const fi = focusInset ?? inset;
  const fiT = fi?.top ?? 0, fiR = fi?.right ?? 0, fiB = fi?.bottom ?? 0, fiL = fi?.left ?? 0;
  const lastSize = useRef({ w: 0, h: 0 });
  const mountedAt = useRef(Date.now());
  const data = useSeatmapStore((s) => s.data);
  const background = useSeatmapStore((s) => s.background);
  const setScale = useSeatmapStore((s) => s.setScale);
  const maxScale = useSeatmapStore((s) => s.maxScale);
  const ticketGroups = useFiltersStore((s) => s.ticketGroups);
  const loadingTicketGroups = useFiltersStore((s) => s.loadingTicketGroups);
  const selectedOfferIds = useFiltersStore((s) => s.filters.selectedOfferIds);
  const venueSlug = useFiltersStore(
    (s) => (s.event?.venue as { slug?: string } | undefined)?.slug,
  );

  const setSeatLookupTable = useSeatmapStore((s) => s.setSeatLookupTable);
  const setSeatOffersLookupTable = useSeatmapStore(
    (s) => s.setSeatOffersLookupTable,
  );
  const setSectionLookupTable = useSeatmapStore((s) => s.setSectionLookupTable);
  const seatLookupTable = useSeatmapStore((s) => s.seatLookupTable);
  const legendPresence = useMemo(
    () => seatLegendPresence(seatLookupTable, data?.seats),
    [seatLookupTable, data?.seats],
  );
  const legendHasTypes =
    legendPresence.accessible ||
    legendPresence.exclusive ||
    legendPresence.resale ||
    legendPresence.accessibleResale;

  /* section covers (blue blocks over each section, click to zoom to its seats) are on for the named venues, and for any map on the season-style page (the one that passes an
     inset) whose own data marks its sections zoomable. Without covers a seat-level map draws every seat as its own tiny, hoverable shape: unreadable and slow. */
  const sectionCoversEnabled = isSectionCoverVenue(venueSlug) || (Boolean(inset) && Object.values(data?.sections ?? {}).some((sec) => Boolean((sec as { zoomable?: boolean }).zoomable)));
  /* the season page (the one that passes an inset) gets the polished behaviour: tinted focus, click-away, double-click, steadier zoom. Other pages keep the original. */
  const polish = Boolean(inset);
  const downRef = useRef({ x: 0, y: 0 });
  const reachedFocus = useRef(false);
  const [hoverSec, setHoverSec] = useState<SectionTipTarget>(null);
  const picked = useSeatmapStore((s) => s.selectedFromMap);
  const [seatsOn, setSeatsOn] = useState(false);
  const seatTimer = useRef<number | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  /* two drawings stacked in the map: the base one (the venue picture and the seats) and the overlay (section covers and price tags). svgRef is the overlay, where the sections' shapes are looked up. */
  const svgRef = useRef<SVGSVGElement>(null);
  const baseSvgRef = useRef<SVGSVGElement>(null);
  const overlayInnerRef = useRef<SVGGElement>(null);
  const zoomAnimRafRef = useRef<number | null>(null);
  const defaultViewRef = useRef<Viewport | null>(null);
  const viewportRef = useRef<Viewport>({ scale: 1, posX: 0, posY: 0 });
  const maxScaleRef = useRef(maxScale);
  const pinchRef = useRef<{ lastCenter: Point | null; lastDist: number }>({
    lastCenter: null,
    lastDist: 0,
  });
  const pinchActiveRef = useRef(false);
  const dragStoppedRef = useRef(false);
  const transitionTouchInfo = useRef<{
    stagePosOnLift: Point;
    touchPosOnLift: Point;
  } | null>(null);
  const panRef = useRef({
    candidate: false,
    active: false,
    pointerId: null as number | null,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [viewport, setViewport] = useState<Viewport>({
    scale: 1,
    posX: 0,
    posY: 0,
  });
  const gRef = useRef<SVGGElement>(null);
  /* the map is drawn once at its own size and moved by a CSS transform on this wrapper, as Ticketmaster's map is: panning and zooming then only move a ready-made picture on the graphics card instead of repainting every shape and the big background on every frame */
  const worldRef = useRef<HTMLDivElement>(null);
  /* Two phases, as Ticketmaster's map does them: while the view moves, the wrapper keeps the size it was last laid out at and is only moved and scaled by a transform (the graphics card scales a
     picture it already has); a moment after the last movement the wrapper is laid out at its new size and the scale goes back to 1, so the drawing is made again, sharp, at the size it is shown. The layer
     hint stays on all the time: turning it on and off around each gesture made the browser rebuild the whole layer every time. */
  /* the zoom, for the few shapes that stay one size on screen (the price tags and the wheelchair pins): it is written on those groups only. Written on the drawing's root it would be inherited by every one of
     its ten thousand shapes, and the browser would work out their styles again on every frame of a glide. */
  const setVs = useCallback((scale: number) => {
    svgRef.current?.querySelectorAll<SVGElement>(".price-pins, .pins").forEach((g) => g.style.setProperty("--vs", String(scale)));
  }, []);
  const layoutScale = useRef(0);
  const commitTimer2 = useRef<number | null>(null);
  const lastLayoutCommit = useRef(0);
  const applyWorld = (v: { posX: number; posY: number; scale: number }, bw: number, bh: number) => {
    const el = worldRef.current;
    if (!el) return;
    if (layoutScale.current <= 0) layoutScale.current = v.scale;
    const k = layoutScale.current;
    el.style.width = `${bw * k}px`;
    el.style.height = `${bh * k}px`;
    const r = v.scale / k;
    el.style.transform = `translate3d(${v.posX}px, ${v.posY}px, 0) scale3d(${r}, ${r}, 1)`;
  };
  const animating = useRef(false);
  /* a glide never goes through React: each frame writes the transform straight onto the map group (one attribute, no re-render of a thousand seats)
     and the state catches up once, when it lands. Anything that needs the live view reads viewportRef. */
  if (!animating.current) { viewportRef.current = viewport; layoutScale.current = viewport.scale; }
  useLayoutEffect(() => {
    if (animating.current) {
      const v = viewportRef.current;
      applyWorld(v, background?.width ?? 1000, background?.height ?? 1000);
    }
  });
  /* while the map is moving the frosted pills drop their blur (a 40px backdrop blur over a map that repaints every frame is the costliest thing on screen) */
  const moving = useCallback((on: boolean) => {
    if (on) document.documentElement.dataset.seatMoving = "1";
    else delete document.documentElement.dataset.seatMoving;
    /* a layer hint only while the map moves: left on, the browser keeps the picture at the size it first drew it and stretches it when you zoom, which is the blur */
  }, []);
  useEffect(() => () => { delete document.documentElement.dataset.seatMoving; }, []);
  /* The venue picture is a vector file. Drawn as an SVG <image> inside the moving map it is redrawn from its drawing instructions at every new zoom (about 200ms a frame on the graphics side
     while a trackpad pinch runs). So while the map moves a copy of it painted once onto a canvas stands in for it (the graphics card just scales that picture), and a moment after the
     last movement the crisp vector one takes over again. */
  const bgImageRef = useRef<SVGImageElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const bgRasterReady = useRef(false);
  const bgSettleTimer = useRef<number | null>(null);
  const bgOnRaster = useRef(false);
  const bgSwap = useCallback((raster: boolean) => {
    const cv = bgCanvasRef.current, im = bgImageRef.current;
    if (!cv || !im || !bgRasterReady.current || bgOnRaster.current === raster) return;
    bgOnRaster.current = raster;
    if (raster) { cv.style.display = ""; im.style.display = "none"; return; }
    im.style.display = "";
    /* the canvas stays until the vector picture has had a moment to draw, so the background never blinks */
    requestAnimationFrame(() => requestAnimationFrame(() => { if (!bgOnRaster.current) cv.style.display = "none"; }));
  }, []);
  const bgMoving = useCallback(() => {
    bgSwap(true);
    if (bgSettleTimer.current) window.clearTimeout(bgSettleTimer.current);
    bgSettleTimer.current = window.setTimeout(() => { bgSettleTimer.current = null; bgSwap(false); }, 160);
  }, [bgSwap]);
  const flatRef = useRef(false);
  const zoomedRef = useRef(false);
  /* Zoomed in far enough to aim at a seat, the overlay (covers, section numbers, price tags) fades away and stops catching the pointer, and the seats underneath, which were always drawn, are there.
     The overlay is a layer of its own, so this is the graphics card fading a picture: nothing is redrawn, nothing goes through React, and the seats (about 5,000 shapes) are never touched.
     (Hiding seats group by group, an attribute plus a stylesheet rule, an opacity on the seat layer: each cost 60 to 700ms; this costs about 1.) */
  /* Only what covers seats fades (the section covers, their numbers, the price tags: marked data-fades). Areas with no seats under them (general admission, lounges and the like) are the
     map's own content and stay drawn and clickable at every zoom (2026-12-03: they vanished when zoomed in). The state is one attribute on the overlay and a rule for it below, so
     nothing the overlay draws later (a number measured after the zoom) can miss it. */
  const applyZoom = useCallback((z: boolean) => {
    const ov = svgRef.current;
    if (!ov) return;
    if (z) ov.dataset.zoomed = "1"; else delete ov.dataset.zoomed;
  }, []);
  const syncZoom = useCallback((scale: number) => {
    if (!flatRef.current) return;
    const px = seatUnitRef.current * scale;
    const z = zoomedRef.current ? px >= 7 : px >= 9;
    if (z === zoomedRef.current) return;
    zoomedRef.current = z;
    applyZoom(z);
  }, [applyZoom]);
  const paintView = useCallback((v: Viewport) => {
    moving(true);
    viewportRef.current = v;
    const bw = background?.width ?? 1000, bh = background?.height ?? 1000;
    applyWorld(v, bw, bh);
    bgMoving();
    syncZoom(v.scale);
    setVs(v.scale);
    if (commitTimer2.current) window.clearTimeout(commitTimer2.current);
    commitTimer2.current = window.setTimeout(() => { layoutScale.current = v.scale; lastLayoutCommit.current = performance.now(); applyWorld(v, bw, bh); }, 100);
    /* While a gesture keeps going (a trackpad pinch with momentum hardly stops) the picture the graphics card is scaling goes soft the further it is stretched: so when the zoom has grown
       past 1.5 times what was last drawn, the map is redrawn at the current size, at most about every 110ms. Zooming out needs no redraw (a shrunk picture is sharp). */
    if (layoutScale.current > 0 && v.scale / layoutScale.current > 1.5 && performance.now() - lastLayoutCommit.current > 110) {
      layoutScale.current = v.scale; lastLayoutCommit.current = performance.now(); applyWorld(v, bw, bh);
    }
  }, [moving, setVs, syncZoom, bgMoving, background?.width, background?.height]);
  const [pinAt, setPinAt] = useState<{ sid: string; x: number; y: number; box: DOMRect }[]>([]);
  /* on a touch screen the first tap on a price tag only previews it (the page shows a small card); the second tap zooms in */
  const [armedPin, setArmedPin] = useState<string | null>(null);
  const armTimer = useRef<number | null>(null);
  const tapPin = (sid: string, box: DOMRect) => {
    const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    if (touch && armedPin !== sid) {
      setArmedPin(sid); onPinHover?.(sid);
      if (armTimer.current) window.clearTimeout(armTimer.current);
      armTimer.current = window.setTimeout(() => { setArmedPin(null); onPinHover?.(null); }, 7000);
      return;
    }
    if (armTimer.current) window.clearTimeout(armTimer.current);
    setArmedPin(null);
    onPinSelect?.(sid); focusSection(sid, box);
  };
  /* arrow keys move from one section's price tag to the nearest one in that direction (so the map is one tab stop's worth of work, not twenty) */
  const focusNearPin = (sid: string, key: string) => {
    const cur = priceAt.find((q) => q.sid === sid);
    if (!cur) return;
    const dx = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
    const dy = key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : 0;
    let best: (typeof priceAt)[number] | null = null, bestScore = Infinity;
    for (const q of priceAt) {
      if (q.sid === sid) continue;
      const vx = q.x - cur.x, vy = q.y - cur.y;
      const along = vx * dx + vy * dy;
      if (along <= 0) continue;
      const across = Math.abs(dx ? vy : vx);
      const score = along + across * 2;
      if (score < bestScore) { bestScore = score; best = q; }
    }
    if (best) svgRef.current?.querySelector<SVGGElement>(`[data-pin="${CSS.escape(best.sid)}"]`)?.focus();
  };
  const [priceAt, setPriceAt] = useState<{ sid: string; x: number; y: number; box: DOMRect; label: string; best?: boolean }[]>([]);
  const glide = useCallback((from: Viewport, to: Viewport, ms: number, after?: () => void) => {
    animating.current = true;
    /* with reduced motion the map jumps to where it is going instead of gliding there */
    const quick = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    runViewportAnimation(from, to, quick ? 1 : ms, paintView, () => {
      animating.current = false;
      moving(false);
      setViewport(to);
      after?.();
    }, zoomAnimRafRef);
  }, [paintView, moving]);
  /* the user grabbing the map mid-glide stops it where it is and hands the view back to state */
  const settle = useCallback(() => {
    if (!animating.current) return;
    if (zoomAnimRafRef.current) cancelAnimationFrame(zoomAnimRafRef.current);
    zoomAnimRafRef.current = null;
    if (commitTimer.current) window.clearTimeout(commitTimer.current);
    commitTimer.current = null;
    animating.current = false;
    moving(false);
    setViewport(viewportRef.current);
  }, [moving]);
  /* drag, pinch and wheel: the same trick as a glide. Each event writes the transform straight onto the map group, and the state is brought
     up to date once, a moment after the last event (so a thousand seats are not re-processed per pointer move). Other pages keep plain state. */
  const commitTimer = useRef<number | null>(null);
  const sectionCoversEnabledRef = useRef(false);
  const seatUnitRef = useRef(0);
  const revealKey = useRef("");
  const setLive = useCallback((u: Viewport | ((p: Viewport) => Viewport)) => {
    if (!polish) { setViewport(u); return; }
    const next = typeof u === "function" ? u(viewportRef.current) : u;
    if (next === viewportRef.current) return;
    animating.current = true;
    paintView(next);
    /* the state normally catches up only after the gesture pauses, and the covers/seats swap is decided from that state: on a trackpad (a pinch with momentum hardly ever pauses) the swap
       would arrive late, after the zoom has long passed it. So when this step crosses the swap's zoom level the state is brought up to date right now, once. */
    if (sectionCoversEnabledRef.current && !flatRef.current && seatUnitRef.current > 0) {
      const px = seatUnitRef.current * next.scale;
      const on = revealKey.current === "all";
      if (on ? px < 7 : px >= 9) setViewport(next);
    }
    if (commitTimer.current) window.clearTimeout(commitTimer.current);
    commitTimer.current = window.setTimeout(() => {
      commitTimer.current = null;
      if (!animating.current || zoomAnimRafRef.current) return;
      animating.current = false;
      moving(false);
      setViewport(viewportRef.current);
    }, 140);
  }, [polish, paintView, moving]);
  maxScaleRef.current = maxScale;
  const [tooltip, setTooltip] = useState<SeatmapTooltipTarget>(null);
  /* a card a click opened (a locked offer, several offers, a general admission section) is pinned: hovering other seats, or leaving the seat, does not replace or
     take it away. It closes on a click on the map, a pan, Escape, or its own close; another click-opened card replaces it. */
  const showTip = useCallback((t: SeatmapTooltipTarget, force = false) => {
    setTooltip((prev) => {
      if (prev?.pinned && !(t && t.pinned) && !force) return prev;
      if (t?.pinned && prev && prev.kind === "seat" && t.kind === "seat" && prev.seatId === t.seatId) return { ...t, x: prev.x, y: prev.y };
      return t;
    });
  }, []);
  const unlockFromSeatTip = useCallback<NonNullable<Props["onUnlockOffer"]>>(
    (offer, code) => onUnlockOffer?.(offer, code),
    [onUnlockOffer],
  );
  useEffect(() => {
    if (!dismissUnlockTipRef) return;
    dismissUnlockTipRef.current = () => setTooltip(null);
    return () => { dismissUnlockTipRef.current = null; };
  }, [dismissUnlockTipRef]);
  useEffect(() => {
    if (!tooltip?.pinned) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); setTooltip(null); } };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [tooltip?.pinned]);
  const [focusedSectionId, setFocusedSectionId] = useState<string | null>(null);
  const [activeRowIds, setActiveRowIds] = useState<string[] | null>(null);
  /* sections whose seats are shown because the map is zoomed in far enough (not because one was tapped): every section on screen at once */
  const [revealIds, setRevealIds] = useState<Set<string>>(() => new Set());
  const secBoxes = useRef<Record<string, { x: number; y: number; w: number; h: number }> | null>(null);
  const [lookupsReady, setLookupsReady] = useState(lookupsMode === "external");

  // Build availability lookups when ticket groups change
  useEffect(() => {
    if (lookupsMode === "external") {
      setLookupsReady(true);
      return;
    }
    if (loadingTicketGroups) return;
    const sectionTable = createSectionLookupTable(ticketGroups);
    setSectionLookupTable(sectionTable);
    const { lookupTable, offersLookupTable } = createSeatLookupTables(
      ticketGroups,
      selectedOfferIds,
    );
    setSeatLookupTable(lookupTable);
    setSeatOffersLookupTable(offersLookupTable);
    setLookupsReady(true);
  }, [
    lookupsMode,
    ticketGroups,
    loadingTicketGroups,
    selectedOfferIds,
    setSeatLookupTable,
    setSeatOffersLookupTable,
    setSectionLookupTable,
  ]);

  // the drawn stadium's own bounds (the background image has uneven margins), used to fit and centre when the page reserves an inset
  const [content, setContent] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useEffect(() => {
    const sections = data?.sections;
    if (!inset || !sections) return;
    const raf = requestAnimationFrame(() => {
      const svg = svgRef.current;
      if (!svg) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const id of Object.keys(sections)) {
        const el = svg.querySelector<SVGGraphicsElement>(`path[id="${CSS.escape(id)}"]`);
        if (!el) continue;
        const b = el.getBBox();
        if (!b.width) continue;
        x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height);
      }
      if (x1 > x0 && y1 > y0) {
        /* the stadium (its ring, gate names and suites) is drawn centred on the background image, while the section shapes alone are lopsided (wings on one side), so
           their bounding box sits off to one side of what you see. Centre on the image's own middle when the sections are near it, and leave room each side for the ring. */
        let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        const bw = background?.width, bh = background?.height;
        if (bw && Math.abs(cx - bw / 2) < bw * 0.08) cx = bw / 2;
        if (bh && Math.abs(cy - bh / 2) < bh * 0.08) cy = bh / 2;
        const hw = Math.max(cx - x0, x1 - cx) + (x1 - x0) * 0.05, hh = Math.max(cy - y0, y1 - cy) + (y1 - y0) * 0.02;
        setContent({ x: cx - hw, y: cy - hh, w: hw * 2, h: hh * 2 });
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [inset, data?.sections, background]);

  // Fit map to container
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !background?.width || !background?.height) return;

    const fit = () => {
      const { clientWidth, clientHeight } = el;
      if (!clientWidth || !clientHeight) return;
      const resized = lastSize.current.w !== clientWidth || lastSize.current.h !== clientHeight;
      lastSize.current = { w: clientWidth, h: clientHeight };
      setSize({ width: clientWidth, height: clientHeight });

      const freeW = Math.max(clientWidth - inL - inR, 1);
      const freeH = Math.max(clientHeight - inT - inB, 1);
      const box = content ?? { x: 0, y: 0, w: background.width, h: background.height };
      const scale = Math.min(freeW / box.w, freeH / box.h) * (polish && clientWidth >= 768 ? 0.9375 : 1);
      const posX = inL + (freeW - box.w * scale) / 2 - box.x * scale;
      const posY = inT + (freeH - box.h * scale) / 2 - box.y * scale;
      const next = { scale, posX, posY };
      const prev = defaultViewRef.current;
      defaultViewRef.current = next;
      setScale(scale);
      /* a new resting fit (a list folding away, a panel opening) must not throw away where you are: zoomed in, the view stays; resting, it glides to the new fit; only a real resize
         (or the first fit) puts it straight there */
      const cur = viewportRef.current;
      const atRest = !prev || (Math.abs(cur.scale - prev.scale) < 1e-4 && Math.abs(cur.posX - prev.posX) < 1 && Math.abs(cur.posY - prev.posY) < 1);
      if (!prev || resized || !polish || Date.now() - mountedAt.current < 1500) setViewport(next);
      else if (atRest) glide(cur, next, 380);
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [background, content, setScale, inT, inR, inB, inL, glide, polish]);

  useEffect(() => {
    setScale(viewport.scale);
  }, [viewport.scale, setScale]);

  const zoomBy = useCallback(
    (factor: number, cx?: number, cy?: number) => {
      setLive((prev) => {
        const minScale = defaultViewRef.current?.scale
          ? defaultViewRef.current.scale * (polish ? 1 : 0.8)
          : 0.2;
        const nextScale = Math.min(
          maxScale,
          Math.max(minScale, prev.scale * factor),
        );
        if (nextScale === prev.scale) return prev;
        const originX = cx ?? size.width / 2;
        const originY = cy ?? size.height / 2;
        const worldX = (originX - prev.posX) / prev.scale;
        const worldY = (originY - prev.posY) / prev.scale;
        return {
          scale: nextScale,
          posX: originX - worldX * nextScale,
          posY: originY - worldY * nextScale,
        };
      });
    },
    [maxScale, size.height, size.width, polish, setLive],
  );

  /* an eased zoom step (buttons, double-click): glides to the new scale around a point instead of jumping */
  const glideZoom = useCallback(
    (factor: number, cx?: number, cy?: number) => {
      const from = viewportRef.current;
      const min = defaultViewRef.current?.scale ?? 0.2;
      const nextScale = Math.min(maxScale, Math.max(min, from.scale * factor));
      if (nextScale === from.scale) return;
      const ox = cx ?? size.width / 2, oy = cy ?? size.height / 2;
      const wx = (ox - from.posX) / from.scale, wy = (oy - from.posY) / from.scale;
      glide(from, { scale: nextScale, posX: ox - wx * nextScale, posY: oy - wy * nextScale }, 260);
    },
    [maxScale, size.height, size.width, glide],
  );

  const resetView = useCallback(() => {
    if (!defaultViewRef.current) return;
    setFocusedSectionId(null);
    onSectionCleared?.();
    setActiveRowIds(null);
    if (seatTimer.current) { window.clearTimeout(seatTimer.current); seatTimer.current = null; }
    setSeatsOn(false);
    if (polish) { glide(viewportRef.current, defaultViewRef.current, 320); return; }
    runViewportAnimation(
      viewport,
      defaultViewRef.current,
      280,
      setViewport,
      undefined,
      zoomAnimRafRef,
    );
  }, [viewport, polish, glide, onSectionCleared]);

  const focusSection = useCallback(
    (sectionId: string, bounds: DOMRect, byVisitor = true, seatIds?: string[]) => {
      if (!size.width || !size.height) return;
      if (byVisitor) useSeatmapStore.getState().noteSectionTap(sectionId);
      /* the room that is free right now (a sheet over the map changes it), not the resting fit's */
      const freeW = size.width - fiL - fiR;
      const freeH = size.height - fiT - fiB;
      const section = data?.sections?.[sectionId];

      let box = bounds;
      let rowIds: string[] | null = section?.rows ? [...section.rows] : null;
      let cap = maxScale;
      if (polish && data) {
        /* polished: zoom to where the seats are, not to the section's outline (which is much bigger). Given seats (a listing's), their box; otherwise the seats that can still be
           bought in this section (the filtered seat table), so a section with a few open seats is not framed by the sold ones; the whole section only when nothing is open. */
        let seatW = 0;
        const rect = (ids: Iterable<string | number>, only?: Record<string, unknown>) => {
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, n = 0;
          for (const id of ids) {
            if (only && !(String(id) in only)) continue;
            const st = data.seats?.[id as string] ?? data.seats?.[String(id)];
            if (!st) continue;
            seatW = seatW || st.w;
            x0 = Math.min(x0, st.cx - st.w / 2); y0 = Math.min(y0, st.cy - st.h / 2);
            x1 = Math.max(x1, st.cx + st.w / 2); y1 = Math.max(y1, st.cy + st.h / 2);
            n++;
          }
          return n && x1 > x0 && y1 > y0 ? new DOMRect(x0, y0, x1 - x0, y1 - y0) : null;
        };
        const all = (rows: string[]) => rows.flatMap((rid) => data.rows?.[rid]?.seats ?? []);
        const open = useSeatmapStore.getState().seatLookupTable as Record<string, unknown>;
        const own = seatIds?.length ? rect(seatIds) : rowIds ? (rect(all(rowIds), open) ?? rect(all(rowIds))) : null;
        if (own) {
          /* room around them: a few seats' worth, so the rows beside and above are in view and it reads as a place in a section */
          const pad = (seatW || 12) * (seatIds?.length ? 6 : 1.6);
          box = new DOMRect(own.x - pad, own.y - pad, own.width + pad * 2, own.height + pad * 2);
        }
        /* a seat never grows past about 56px on screen (36 when zooming to chosen seats, so the rows around them stay in view) */
        cap = seatW > 0 ? Math.min(40, (seatIds?.length ? 36 : 56) / seatW) : 40;
      }
      const fT = fiT, fB = fiB;
      const fH = size.height - fT - fB;
      const padX = polish ? 12 : 48, padY = polish ? 8 : 48;
      const fitScale = Math.min(
        (freeW - padX * 2) / Math.max(box.width, 1),
        (fH - padY * 2) / Math.max(box.height, 1),
      );
      /* a fit: the seats are all in the free space, never under the header, the filters or the list */
      const scale = Math.min(fitScale, cap);
      const posX = fiL + freeW / 2 - (box.x + box.width / 2) * scale;
      const posY = fT + fH / 2 - (box.y + box.height / 2) * scale;

      reachedFocus.current = false;
      setFocusedSectionId(sectionId);
      /* polished: the old seats fade out, the glide runs, and the new section's seats are put in a little way into it (a thousand shapes mounting is
         one heavy frame, so it is better spent while the view is already moving and slowing down) and fade in */
      if (polish) {
        if (seatTimer.current) window.clearTimeout(seatTimer.current);
        setSeatsOn(false);
        seatTimer.current = window.setTimeout(() => {
          seatTimer.current = null;
          setActiveRowIds(rowIds);
          requestAnimationFrame(() => requestAnimationFrame(() => setSeatsOn(true)));
        }, 150);
      } else setActiveRowIds(rowIds);

      if (polish) { glide(viewportRef.current, { scale, posX, posY }, 380); return; }
      runViewportAnimation(
        viewport,
        { scale, posX, posY },
        320,
        setViewport,
        undefined,
        zoomAnimRafRef,
      );
    },
    [data, maxScale, polish, glide, size.height, size.width, viewport, fiT, fiR, fiB, fiL],
  );

  /* the pins sit at the middle of their sections (read from the drawn outlines), and the pin size follows the zoom through --vs */
  useEffect(() => { setVs(viewport.scale); }, [viewport.scale, setVs, priceAt.length, pinAt.length]);
  useEffect(() => {
    if (!pins || pins.length === 0 || !data) { setPinAt([]); return; }
    const svg = svgRef.current;
    if (!svg) return;
    const next: { sid: string; x: number; y: number; box: DOMRect }[] = [];
    for (const sid of pins) {
      const el = svg.querySelector<SVGGraphicsElement>(`path[id="${CSS.escape(sid)}"]`);
      if (!el) continue;
      const b = el.getBBox();
      next.push({ sid, x: b.x + b.width / 2, y: b.y + b.height / 2, box: new DOMRect(b.x, b.y, b.width, b.height) });
    }
    setPinAt(next);
  }, [pins?.join("|"), data]); // eslint-disable-line react-hooks/exhaustive-deps

  /* the price tags sit at the middle of their sections too */
  const priceKey = (pricePins ?? []).map((p) => p.sid + p.label + (p.best ? "*" : "")).join("|");
  useEffect(() => {
    const svg = svgRef.current;
    if (!pricePins || pricePins.length === 0 || !data || !svg) { setPriceAt([]); return; }
    const next: typeof priceAt = [];
    for (const p of pricePins) {
      const el = svg.querySelector<SVGGraphicsElement>(`path[id="${CSS.escape(p.sid)}"]`);
      if (!el) continue;
      const b = el.getBBox();
      next.push({ ...p, x: b.x + b.width / 2, y: b.y + b.height / 2, box: new DOMRect(b.x, b.y, b.width, b.height) });
    }
    setPriceAt(next);
  }, [priceKey, data]); // eslint-disable-line react-hooks/exhaustive-deps

  /* tags that would sit on top of each other: the active one and the best match are kept first, then the rest in order; the others fade out until you zoom in far enough */
  const shownPins = useMemo(() => {
    const order = [...priceAt].sort((a, b) => Number(String(activeSection) === b.sid) - Number(String(activeSection) === a.sid) || Number(!!b.best) - Number(!!a.best));
    const kept: { x: number; y: number; w: number }[] = [];
    const ok = new Set<string>();
    for (const p of order) {
      const w = p.label.length * 9.4 + (p.best ? 34 : 24);
      const x = p.x * viewport.scale + viewport.posX, y = p.y * viewport.scale + viewport.posY;
      if (kept.some((k) => Math.abs(k.x - x) < (k.w + w) / 2 + 4 && Math.abs(k.y - y) < 28)) continue;
      kept.push({ x, y, w }); ok.add(p.sid);
    }
    return ok;
  }, [priceAt, viewport.scale, viewport.posX, viewport.posY, activeSection]);

  // A page can ask the map to zoom to exact seats (a listing's): their section's path gives the section, the seats give the box.
  const focusSeats = useSeatmapStore((s) => s.focusSeats);
  useEffect(() => {
    if (!focusSeats || !size.width) return;
    const el = svgRef.current?.querySelector<SVGGraphicsElement>(`path[id="${CSS.escape(focusSeats.sectionId)}"]`);
    if (el) focusSection(focusSeats.sectionId, el.getBBox() as unknown as DOMRect, false, focusSeats.seatIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new request should move the view
  }, [focusSeats]);

  // A page can ask the map to zoom to a section (for example to show seats it just found): the section's own path gives the bounds.
  const focusRequest = useSeatmapStore((s) => s.focusRequest);
  useEffect(() => {
    if (!focusRequest || !size.width) return;
    const el = svgRef.current?.querySelector<SVGGraphicsElement>(`path[id="${CSS.escape(focusRequest.sectionId)}"]`);
    if (el) focusSection(focusRequest.sectionId, el.getBBox() as unknown as DOMRect, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new request should move the view
  }, [focusRequest]);

  // Wheel zoom
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      settle();
      const rect = el.getBoundingClientRect();
      /* polished: the step follows how far the wheel or trackpad moved (a pinch on a trackpad arrives as ctrl+wheel), so slow is gentle and fast is quick */
      const factor = polish ? Math.min(1.25, Math.max(0.8, Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0018)))) : e.deltaY < 0 ? 1.12 : 1 / 1.12;
      zoomBy(factor, e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomBy, polish, settle]);

  // polished: zooming back out (wheel, pinch, buttons) hands the shapes back their fill and drops the seats, as Back to map does.
  // It only counts once the zoom-in has actually arrived, so a slow frame during the glide in is never mistaken for zooming out.
  useEffect(() => {
    if (!polish || !focusedSectionId || !defaultViewRef.current) { reachedFocus.current = false; return; }
    const limit = defaultViewRef.current.scale * 3;
    if (viewport.scale >= limit) { reachedFocus.current = true; return; }
    if (reachedFocus.current) {
      reachedFocus.current = false;
      setFocusedSectionId(null);
      setActiveRowIds(null);
    }
  }, [polish, focusedSectionId, viewport.scale]);

  // Escape steps back out of a focused section (polished)
  useEffect(() => {
    if (!polish || !focusedSectionId) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); resetView(); } };
    /* capture phase, so the page behind (whose Escape closes the whole seat screen) sees it already handled */
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [polish, focusedSectionId, resetView]);

  // Touch: pinch zoom + single-finger pan (native listeners so preventDefault works on iOS).
  // Pointer handlers below are mouse-only — dual pointer+touch streams fight on Safari.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !background?.url) return;

    const toLocal = (clientX: number, clientY: number): Point => {
      const rect = el.getBoundingClientRect();
      return { x: clientX - rect.left, y: clientY - rect.top };
    };

    const clearPan = () => {
      panRef.current = {
        candidate: false,
        active: false,
        pointerId: null,
        startX: 0,
        startY: 0,
        originX: 0,
        originY: 0,
      };
    };

    const minScale = () =>
      defaultViewRef.current?.scale
        ? defaultViewRef.current.scale * 0.8
        : 0.2;

    const beginTouchPan = (touch: Touch) => {
      const target = touch.target as Element | null;
      if (target?.closest?.("[data-interactive-seat]")) return;
      const v = viewportRef.current;
      panRef.current = {
        candidate: true,
        active: false,
        pointerId: touch.identifier,
        startX: touch.clientX,
        startY: touch.clientY,
        originX: v.posX,
        originY: v.posY,
      };
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        // Hand off from single-finger pan to pinch.
        e.preventDefault();
        if (zoomAnimRafRef.current) {
          cancelAnimationFrame(zoomAnimRafRef.current);
          zoomAnimRafRef.current = null;
        }
        pinchActiveRef.current = true;
        clearPan();
        dragStoppedRef.current = true;
        transitionTouchInfo.current = null;
        setTooltip(null);
        const p1 = toLocal(e.touches[0].clientX, e.touches[0].clientY);
        const p2 = toLocal(e.touches[1].clientX, e.touches[1].clientY);
        pinchRef.current = {
          lastCenter: getTouchCenter(p1, p2),
          lastDist: getTouchDistance(p1, p2),
        };
        return;
      }

      if (e.touches.length === 1 && !pinchActiveRef.current) {
        beginTouchPan(e.touches[0]);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const touches = e.touches;
      const touch1 = touches[0];
      const touch2 = touches[1];
      const v = viewportRef.current;

      // After lifting one finger from a pinch, resume single-finger pan smoothly
      if (
        touches.length === 1 &&
        dragStoppedRef.current &&
        transitionTouchInfo.current
      ) {
        e.preventDefault();
        const current = touches[0];
        const local = toLocal(current.clientX, current.clientY);
        const { stagePosOnLift, touchPosOnLift } = transitionTouchInfo.current;
        const newPos = {
          x: stagePosOnLift.x + (local.x - touchPosOnLift.x),
          y: stagePosOnLift.y + (local.y - touchPosOnLift.y),
        };
        setLive((vp) => ({ ...vp, posX: newPos.x, posY: newPos.y }));
        transitionTouchInfo.current = null;
        dragStoppedRef.current = false;
        pinchActiveRef.current = false;
        panRef.current = {
          candidate: false,
          active: true,
          pointerId: current.identifier,
          startX: current.clientX,
          startY: current.clientY,
          originX: newPos.x,
          originY: newPos.y,
        };
        return;
      }

      if (touch1 && touch2) {
        e.preventDefault();
        if (zoomAnimRafRef.current) {
          cancelAnimationFrame(zoomAnimRafRef.current);
          zoomAnimRafRef.current = null;
        }

        pinchActiveRef.current = true;
        if (panRef.current.active || panRef.current.candidate) {
          clearPan();
          dragStoppedRef.current = true;
        }

        const p1 = toLocal(touch1.clientX, touch1.clientY);
        const p2 = toLocal(touch2.clientX, touch2.clientY);
        const newCenter = getTouchCenter(p1, p2);
        const dist = getTouchDistance(p1, p2);

        const { lastCenter } = pinchRef.current;
        if (lastCenter == null || pinchRef.current.lastDist <= 0) {
          pinchRef.current = { lastCenter: newCenter, lastDist: dist };
          return;
        }

        const lastDist = pinchRef.current.lastDist;
        const oldScale = v.scale;
        const pointTo = {
          x: (lastCenter.x - v.posX) / oldScale,
          y: (lastCenter.y - v.posY) / oldScale,
        };

        const rawZoomRatio = dist / lastDist;
        const effectiveZoomRatio = 1 + (rawZoomRatio - 1) * PINCH_ZOOM_DAMPING;
        const nextScale = Math.min(
          maxScaleRef.current,
          Math.max(minScale(), oldScale * effectiveZoomRatio),
        );

        const dx = newCenter.x - lastCenter.x;
        const dy = newCenter.y - lastCenter.y;
        setLive({
          scale: nextScale,
          posX: newCenter.x - pointTo.x * nextScale + dx,
          posY: newCenter.y - pointTo.y * nextScale + dy,
        });
        pinchRef.current = { lastCenter: newCenter, lastDist: dist };
        return;
      }

      // Single-finger pan
      if (touches.length === 1 && panRef.current.candidate) {
        const pan = panRef.current;
        const touch = touches[0];
        if (pan.pointerId !== touch.identifier) return;
        const dx = touch.clientX - pan.startX;
        const dy = touch.clientY - pan.startY;
        if (!pan.active && Math.hypot(dx, dy) < PAN_THRESHOLD_PX) return;
        e.preventDefault();
        if (!pan.active) {
          pan.active = true;
          setTooltip(null);
        }
        setLive((prev) => ({
          ...prev,
          posX: pan.originX + dx,
          posY: pan.originY + dy,
        }));
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const touches = e.touches;

      if (touches.length === 1 && (dragStoppedRef.current || pinchActiveRef.current)) {
        const remaining = touches[0];
        const v = viewportRef.current;
        dragStoppedRef.current = true;
        transitionTouchInfo.current = {
          stagePosOnLift: { x: v.posX, y: v.posY },
          touchPosOnLift: toLocal(remaining.clientX, remaining.clientY),
        };
        pinchRef.current = { lastCenter: null, lastDist: 0 };
        return;
      }

      pinchRef.current = { lastCenter: null, lastDist: 0 };
      dragStoppedRef.current = false;
      transitionTouchInfo.current = null;
      pinchActiveRef.current = false;
      if (touches.length === 0) clearPan();
    };

    const opts: AddEventListenerOptions = { passive: false };
    el.addEventListener("touchstart", onTouchStart, opts);
    el.addEventListener("touchmove", onTouchMove, opts);
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [background?.url]);

  // Mouse pan (touch pan is handled above)
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    const target = e.target as Element | null;
    if (target?.closest?.("[data-interactive-seat]")) return;
    panRef.current = {
      candidate: true,
      active: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: viewportRef.current.posX,
      originY: viewportRef.current.posY,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    const pan = panRef.current;
    if (!pan.candidate || pan.pointerId !== e.pointerId) return;
    const dx = e.clientX - pan.startX;
    const dy = e.clientY - pan.startY;
    if (!pan.active && Math.hypot(dx, dy) < PAN_THRESHOLD_PX) return;
    if (!pan.active) {
      pan.active = true;
      setTooltip(null);
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    setLive((prev) => ({
      ...prev,
      posX: pan.originX + dx,
      posY: pan.originY + dy,
    }));
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    if (panRef.current.pointerId === e.pointerId) {
      panRef.current.candidate = false;
      panRef.current.active = false;
      panRef.current.pointerId = null;
    }
  };

  // Cover venues: seats only appear after clicking a section (or when that
  // focus is still active). Never dump every row at overview — that painted
  // seats on top of covers. Also clear seats if the user zooms back out
  // without using "Back to map".
  useEffect(() => {
    if (!sectionCoversEnabled || !defaultViewRef.current) return;
    if (focusedSectionId) return;
    const pct = calculateScalePercentage(
      viewport.scale,
      defaultViewRef.current.scale,
    );
    // Legacy zoom-reveal (viewport section at ~3.2×) is not ported yet; keep
    // seats hidden until a section is focused.
    if (pct < SEAT_HIDE_MAX_PERCENT) {
      setActiveRowIds(null);
    }
  }, [focusedSectionId, sectionCoversEnabled, viewport.scale]);


  /* Zoom reveal, as on Ticketmaster's map: one switch for the whole map. Once a seat is big enough on screen to be worth looking at, every cover is gone and every seat shows; below it, sections only. It is decided
     by the zoom alone, so panning costs nothing. Old note: Only the sections that are on screen (plus a margin) are drawn, the nearest dozen at most, so the number of shapes stays small however big the venue is. A little
     hysteresis (shows at 9px a seat, goes at 7px) keeps it from flickering at the edge. Of the seats in those sections only the ones on screen (plus a margin) are drawn, as one layer of plain shapes. */
  /* a section's seats are shown exactly when its cover is off (it is the focused section, or the zoom has opened it): the groups are switched directly, so nothing is rebuilt and a seat is never drawn over a cover */
  useLayoutEffect(() => {
    const root = baseSvgRef.current?.querySelector(".seats");
    if (!root) return;
    root.querySelectorAll<SVGGElement>("[data-sec]").forEach((g) => {
      const sid = g.dataset.sec ?? "";
      /* display, not visibility: visibility is inherited, so flipping it restyles every seat inside (about 120ms for 5,000 of them); display on the section group costs a few ms.
         No fade on the layer either: an opacity on a group of thousands of seats makes the browser paint them into an offscreen surface at the zoomed size (measured: 500 to 700ms stalls). */
      g.style.display = flatRef.current || !staticSeats || revealIds.has(sid) || focusedSectionId === sid ? "" : "none";
    });
  });

  const staticSeats = useMemo(() => polish && sectionCoversEnabled && !!data?.seats && Object.keys(data.seats).length <= 40000, [polish, sectionCoversEnabled, data?.seats]);
  const seatUnit = useMemo(() => { if (!data?.seats) return 0; for (const k in data.seats) return data.seats[k].w ?? 0; return 0; }, [data?.seats]);
  seatUnitRef.current = seatUnit;
  flatRef.current = FLAT_MAP && staticSeats;
  const flat = flatRef.current;
  useEffect(() => { syncZoom(viewport.scale); }, [viewport.scale, syncZoom, seatUnit, flat]);
  /* React may have redrawn the pins or covers since: put the zoomed state back on them */
  useLayoutEffect(() => { if (flatRef.current && zoomedRef.current) applyZoom(true); });
  sectionCoversEnabledRef.current = polish && sectionCoversEnabled;
  /* every zoomable section with seats: when the map is zoomed in far enough they all open at once */
  const allSectionIds = useMemo(() => new Set(Object.entries(data?.sections ?? {}).filter(([, sec]) => sec.zoomable && (sec.rows?.length ?? 0) > 0).map(([id]) => id)), [data?.sections]);
  useEffect(() => {
    if (!polish || !sectionCoversEnabled || !data?.sections || flatRef.current) return;
    const seatPx = seatUnit * viewport.scale;
    const on = revealKey.current === "all";
    if (seatPx < (on ? 7 : 9)) {
      if (on) {
        revealKey.current = "";
        setRevealIds(new Set());
        if (!focusedSectionId) setSeatsOn(false);
      }
      return;
    }
    if (on) return;
    revealKey.current = "all";
    setRevealIds(allSectionIds);
    setSeatsOn(true);
  }, [polish, sectionCoversEnabled, data?.sections, seatUnit, viewport.scale, focusedSectionId, allSectionIds]);

  /* the part of the map on screen, in map units with a margin, for the seats of a zoom reveal */
  const seatWindow = useMemo(() => {
    if (staticSeats || revealIds.size === 0 || viewport.scale <= 0) return null;
    const k = viewport.scale, mx = size.width * 0.3, my = size.height * 0.3;
    return { x0: (-viewport.posX - mx) / k, x1: (size.width - viewport.posX + mx) / k, y0: (-viewport.posY - my) / k, y1: (size.height - viewport.posY + my) / k };
  }, [staticSeats, revealIds, viewport.scale, viewport.posX, viewport.posY, size.width, size.height]);

  const rowsSource = useMemo(() => {
    if (!data?.rows) return [];
    /* the seats are mounted once, all of them, and shown or hidden by the zoom (Ticketmaster's map does the same with about 20,000): mounting and unmounting a thousand shapes on every zoom step is what stalled the map. A venue with too many seats falls back to mounting only what is asked for. */
    if (staticSeats) return Object.values(data.rows);
    if (sectionCoversEnabled && !activeRowIds) return [];
    if (sectionCoversEnabled && Array.isArray(activeRowIds)) {
      const seenRows = new Set<string>();
      return activeRowIds
        .map((id) => data.rows?.[id])
        .filter((row): row is NonNullable<typeof row> => {
          if (!row?.rowId) return false;
          const rid = String(row.rowId);
          if (seenRows.has(rid)) return false;
          seenRows.add(rid);
          return true;
        });
    }
    return Object.values(data.rows);
  }, [activeRowIds, data?.rows, sectionCoversEnabled, staticSeats]);

  const tipSeatId = tooltip?.kind === "seat" ? String(tooltip.seatId) : null;

  /* the background picture is a separate download from the seat data, so without this the sections draw first and the picture pops in behind them: nothing is shown until both can appear together */
  const bgReady = useImageReady(background?.url);
  const ready = Boolean(data && background?.url && lookupsReady && bgReady);
  /* paint the stand-in picture once the real one has loaded (a canvas shown from another host cannot be read back, and it does not need to be: it is only looked at) */
  useEffect(() => {
    const url = background?.url, cv = bgCanvasRef.current;
    bgRasterReady.current = false; bgOnRaster.current = false;
    if (!url || !cv || !bgReady || !background?.width || !background?.height) return;
    let live = true;
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    img.decode().then(() => {
      if (!live) return;
      /* a bigger stand-in on a computer (about 110MB of graphics memory), a smaller one on a phone */
      const cap = window.innerWidth >= 1024 ? 6144 : 4096;
      const k = Math.min(cap / Math.max(background.width, background.height), 2);
      cv.width = Math.round(background.width * k); cv.height = Math.round(background.height * k);
      cv.getContext("2d")?.drawImage(img, 0, 0, cv.width, cv.height);
      bgRasterReady.current = true;
    }).catch(() => { /* no stand-in: the vector picture stays, as before */ });
    return () => { live = false; };
  }, [background?.url, background?.width, background?.height, bgReady]);
  const showLoading =
    !ready || (lookupsMode === "auto" && loadingTicketGroups);

  if (!background?.url) {
    return (
      <div
        className={`flex items-center justify-center rounded-2xl border border-white/12 bg-card ${className}`}
      >
        <p className="text-[14px] text-ink2">Seat map unavailable</p>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-white/12 bg-card ${className}`}>
      <div
        ref={containerRef}
        data-seatmap=""
        className="relative h-full min-h-[420px] w-full touch-none select-none"
        onPointerDownCapture={(e) => { settle(); downRef.current = { x: e.clientX, y: e.clientY }; }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={(e) => {
          /* a click on the map away from the seats clears the hover and any card; the view stays where it is (the home button on the right puts it back) */
          setTooltip(null);
          if (polish) setHoverSec(null);
        }}
        onDoubleClick={polish ? (e) => {
          const t = e.target as Element;
          if (t.closest?.("[data-section-root],[data-interactive-seat]")) return;
          const r = e.currentTarget.getBoundingClientRect();
          glideZoom(2, e.clientX - r.left, e.clientY - r.top);
        } : undefined}
      >
        {showLoading ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/40">
            <Loader state="solving" label="Loading seat map" />
          </div>
        ) : null}

        <div
          ref={worldRef}
          className="absolute left-0 top-0 origin-top-left [will-change:transform,width,height]"
          style={{ width: (background?.width ?? 1000) * (layoutScale.current || viewport.scale), height: (background?.height ?? 1000) * (layoutScale.current || viewport.scale), transform: `translate3d(${viewport.posX}px, ${viewport.posY}px, 0) scale3d(${viewport.scale / (layoutScale.current || viewport.scale)}, ${viewport.scale / (layoutScale.current || viewport.scale)}, 1)`, opacity: ready ? 1 : 0, transition: "opacity 380ms cubic-bezier(0.23,1,0.32,1)" }}
        >
        <canvas ref={bgCanvasRef} aria-hidden className="pointer-events-none absolute left-0 top-0 h-full w-full" style={{ display: "none" }} />
        <svg
          ref={baseSvgRef}
          width="100%"
          height="100%"
          viewBox={`0 0 ${background?.width ?? 1000} ${background?.height ?? 1000}`}
          className="relative block overflow-visible"
          role="img"
          aria-label="Interactive seat map"
        >
          <g ref={gRef}>
            <image
              ref={bgImageRef}
              href={background.url}
              x={0}
              y={0}
              width={background.width}
              height={background.height}
              preserveAspectRatio="none"
            />
            {data ? (
              <>
                <g className="seats" style={polish && !flat ? { display: seatsOn ? undefined : "none" } : undefined}>
                  <SeatmapIcons />
                  <SeatLayer onPick={onSeatPick} accent={accent} selectedColor={selectedColor} hoverGroup={hoverGroup} pageOwnsChoices={pageOwnsChoices} onBlocked={onBlockedSeat} rows={rowsSource} seats={data.seats} window={seatWindow} focusedSectionId={focusedSectionId} unavailableFill={polish ? "#C6CBD6" : undefined} hoverGrow={polish} tipSeatId={tipSeatId} onTooltip={showTip} />
                </g>
              </>
            ) : null}
          </g>
        </svg>
        <svg
          ref={svgRef}
          width="100%"
          height="100%"
          viewBox={`0 0 ${background?.width ?? 1000} ${background?.height ?? 1000}`}
          className="pointer-events-none absolute left-0 top-0 block overflow-visible [will-change:opacity]"
        >
          <style>{"[data-fades]{transition:opacity 180ms ease-out,visibility 0s}svg[data-zoomed] [data-fades]{opacity:0!important;visibility:hidden;pointer-events:none!important;transition:opacity 180ms ease-out,visibility 0s linear 180ms}@media (prefers-reduced-motion:reduce){[data-fades],svg[data-zoomed] [data-fades]{transition:none}}"}</style>
          <g ref={overlayInnerRef} style={{ pointerEvents: "auto" }}>
            {data ? (
              <>
                <SeatmapSections
                  data={data}
                  sectionCoversEnabled={sectionCoversEnabled}
                  showCovers={polish ? true : !focusedSectionId}
                  onGaTap={pageOwnsChoices ? (sid) => useSeatmapStore.getState().noteSectionTap(sid) : undefined}
                  polish={polish}
                  accent={accent}
                  onHover={setHoverSec}
                  focusedSectionId={focusedSectionId}
                  revealIds={revealIds}
                  onZoomableSectionClick={focusSection}
                  onTooltip={showTip}
                />
                {priceAt.length > 0 ? (
                  <g className="price-pins" data-fades="true" style={{ opacity: focusedSectionId == null && revealIds.size === 0 ? 1 : 0, pointerEvents: focusedSectionId == null && revealIds.size === 0 ? "auto" : "none" }}>
                    {priceAt.map((p) => {
                      const on = activeSection != null && String(activeSection) === p.sid;
                      const w = p.label.length * 9.4 + (p.best ? 34 : 24);
                      return (
                        <g key={p.sid} transform={`translate(${p.x} ${p.y})`} style={{ opacity: shownPins.has(p.sid) ? 1 : 0, pointerEvents: shownPins.has(p.sid) ? "auto" : "none" }}>
                          <g style={{ transform: `scale(calc(${on ? 1.12 : 1} / var(--vs, 1)))`, transformOrigin: "0 0" }} className="cursor-pointer" role="button" tabIndex={0} data-pin={p.sid} aria-label={`${p.label} in section ${data?.sections?.[p.sid]?.sectionNumber ?? p.sid}, show these seats. Arrow keys move to the next section`}
                            onPointerEnter={(e) => { if (e.pointerType === "mouse") onPinHover?.(p.sid); }} onPointerLeave={(e) => { if (e.pointerType === "mouse") onPinHover?.(null); }} onFocus={() => onPinHover?.(p.sid)} onBlur={() => onPinHover?.(null)}
                            onClick={(e) => { e.stopPropagation(); tapPin(p.sid, p.box); }}
                            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPinSelect?.(p.sid); focusSection(p.sid, p.box); } else if (e.key.startsWith("Arrow")) { e.preventDefault(); focusNearPin(p.sid, e.key); } }}>
                            <rect x={-w / 2} y={-14} width={w} height={28} rx={14} fill={on ? "var(--t, #1F7A4D)" : "#ffffff"} stroke={on ? "#ffffff" : "none"} strokeWidth={2} style={{ filter: "drop-shadow(0 1px 2px rgb(0 0 0 / 0.14)) drop-shadow(0 6px 14px rgb(0 0 0 / 0.14))", transition: "fill 180ms" }} />
                            {p.best ? <circle cx={-w / 2 + 14} cy={0} r={4.5} fill="#2BB673" /> : null}
                            <text x={p.best ? 7 : 0} y={5.5} textAnchor="middle" fontSize={16} fontWeight={650} fill={on ? "#ffffff" : "#0B1220"} style={{ fontVariantNumeric: "tabular-nums", transition: "fill 180ms", pointerEvents: "none", userSelect: "none" }}>{p.label}</text>
                          </g>
                        </g>
                      );
                    })}
                  </g>
                ) : null}
                {pinAt.length > 0 ? (
                  <g className="pins" style={{ opacity: focusedSectionId == null ? 1 : 0, pointerEvents: focusedSectionId == null ? "auto" : "none", transition: "opacity 200ms cubic-bezier(0.2,0,0,1)" }}>
                    {pinAt.map((p) => (
                      <g key={p.sid} transform={`translate(${p.x} ${p.y})`}>
                        <g style={{ transform: "scale(calc(1 / var(--vs, 1)))", transformOrigin: "0 0" }} className="cursor-pointer" role="button" aria-label="Accessible seating, zoom to this section" tabIndex={0}
                          onClick={(e) => { e.stopPropagation(); focusSection(p.sid, p.box); }}
                          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); focusSection(p.sid, p.box); } }}>
                          <circle r={17} fill="#F4BC16" opacity={0.5} style={{ animation: "bt-ping 1.9s cubic-bezier(0,0,0.2,1) infinite", transformOrigin: "0 0" }} />
                          <circle r={26} fill="transparent" />
                          <circle r={17} fill="#0B1220" stroke="#ffffff" strokeWidth={2} />
                          <use href="#icon-accessible" x={-9} y={-9} width={18} height={18} pointerEvents="none" />
                        </g>
                      </g>
                    ))}
                  </g>
                ) : null}
              </>
            ) : null}
          </g>
        </svg>
        </div>

        {/* Seat key (from the map player): a small glass disclosure that says what the colours mean. On a screen too narrow to keep it beside the page's dock (a page that
            passes an inset has one) it rides just above the dock, so the dock never covers it, on a phone too. */}
        {glassChrome ? (
          <details className="group absolute left-4 z-10 rounded-[20px] glass glass-float [--glass-fill-float:color-mix(in_oklab,var(--h-overlay)_94%,transparent)] [:root[data-nt=light]_&]:[--glass-fill-float:rgb(255_255_255/0.94)] text-h-foreground max-md:left-3" style={{ bottom: polish && size.width < 1000 ? inB : 16 }}>
            <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-[20px] px-3 py-2 text-sm font-medium outline-none transition-colors hover:bg-h-default focus-visible:ring-2 focus-visible:ring-h-focus group-open:hover:bg-transparent [&::-webkit-details-marker]:hidden">
              <span className="flex"><i className="size-2.5 rounded-full" style={{ background: seatAvailableColor }} /><i className="-ml-1 size-2.5 rounded-full bg-[#C6CBD6]" /></span>Seat key
              <CaretDown weight="bold" className="ml-auto size-3 text-h-muted transition-transform duration-150 group-open:rotate-180" aria-hidden />
            </summary>
            <div className="flex flex-col gap-3 border-t border-h-separator px-3 pb-3 pt-2 text-sm text-h-muted">
              <div className="flex flex-col gap-1.5">
                <LegendSectionLabel>Seat status</LegendSectionLabel>
                <ul className="grid gap-2">
                  <li className="flex items-center gap-2">
                    <LegendSwatch color={seatAvailableColor} />
                    Available
                  </li>
                  <li className="flex items-center gap-2">
                    <LegendSwatch color="#C6CBD6" />
                    Unavailable
                  </li>
                  <li className="flex items-center gap-2">
                    <LegendSwatch color={seatSelectedColor}>
                      <svg viewBox="0 0 24 24" className="size-[7px]" aria-hidden>
                        <path fillRule="evenodd" clipRule="evenodd" d="M20.7071 6.29289C21.0976 6.68342 21.0976 7.31658 20.7071 7.70711L12.1213 16.2929C10.9497 17.4645 9.05025 17.4645 7.87868 16.2929L4.29289 12.7071C3.90237 12.3166 3.90237 11.6834 4.29289 11.2929C4.68342 10.9024 5.31658 10.9024 5.70711 11.2929L9.29289 14.8787C9.68342 15.2692 10.3166 15.2692 10.7071 14.8787L19.2929 6.29289C19.6834 5.90237 20.3166 5.90237 20.7071 6.29289Z" fill="#FCFCFD" />
                      </svg>
                    </LegendSwatch>
                    Selected
                  </li>
                  {legendPresence.locked ? (
                    <li className="flex items-center gap-2">
                      <LegendSwatch color={LOCKED_SEAT_COLOR}>
                        <Lock weight="bold" className="size-[7px] text-[#FCFCFD]" aria-hidden />
                      </LegendSwatch>
                      Locked
                    </li>
                  ) : null}
                </ul>
              </div>
              {legendHasTypes ? (
                <div className="flex flex-col gap-1.5">
                  <LegendSectionLabel>Seat type</LegendSectionLabel>
                  <ul className="grid gap-2">
                    {legendPresence.exclusive ? (
                      <li className="flex items-center gap-2">
                        <LegendSwatch color={EXCLUSIVE_SEAT_COLOR}>
                          <Star weight="bold" className="size-[7px] text-[#FCFCFD]" aria-hidden />
                        </LegendSwatch>
                        Exclusive
                      </li>
                    ) : null}
                    {legendPresence.accessible ? (
                      <li className="flex items-center gap-2">
                        <LegendSwatch color={ACCESSIBLE_SEAT_COLOR}>
                          <Wheelchair weight="bold" className="size-[7px] text-[#FCFCFD]" aria-hidden />
                        </LegendSwatch>
                        Accessible
                      </li>
                    ) : null}
                    {legendPresence.resale ? (
                      <li className="flex items-center gap-2">
                        <LegendSwatch color={RESALE_SEAT_COLOR}>
                          <ArrowsClockwise weight="bold" className="size-[7px] text-[#FCFCFD]" aria-hidden />
                        </LegendSwatch>
                        Verified resale
                      </li>
                    ) : null}
                    {legendPresence.accessibleResale ? (
                      <li className="flex items-center gap-2">
                        <LegendSwatch color={ACCESSIBLE_SEAT_COLOR}>
                          <ArrowsClockwise weight="bold" className="size-[7px] text-[#FCFCFD]" aria-hidden />
                        </LegendSwatch>
                        Accessible resale
                      </li>
                    ) : null}
                  </ul>
                </div>
              ) : null}
            </div>
          </details>
        ) : null}

        {/* Zoom chrome */}
        {glassChrome ? (
          /* one glass pill, vertical, middle right (the player's control rail): home, find my seat, full screen, zoom in, zoom out */
          (() => {
            const away = Boolean(focusedSectionId) || Boolean(defaultViewRef.current && Math.abs(viewport.scale - defaultViewRef.current.scale) > 0.01);
            const btn = "grid h-10 w-11 place-items-center rounded-full text-foreground transition-colors hover:bg-foreground/10 active:scale-95 disabled:pointer-events-none disabled:opacity-35";
            const mine = [...picked].reverse().find((g) => g.sectionId != null);
            const locate = () => {
              if (!mine) return;
              const sid = String(mine.sectionId);
              const el = svgRef.current?.querySelector<SVGGraphicsElement>(`path[id="${CSS.escape(sid)}"]`);
              if (el) focusSection(sid, el.getBBox() as unknown as DOMRect, false);
            };
            const canFull = typeof document !== "undefined" && document.fullscreenEnabled;
            const toggleFull = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.(); };
            return (
              <>
                <div role="group" aria-label="Map controls" className={`absolute right-4 top-1/2 flex -translate-y-1/2 flex-col items-center gap-0.5 rounded-full glass glass-float p-1 max-md:right-3 ${mine ? "" : "max-md:hidden"}`}>
                  <button type="button" aria-label="Find my seats" title="My seats" className={btn} disabled={!mine} onClick={locate}><Crosshair weight="bold" className="size-[18px]" aria-hidden /></button>
                  <span aria-hidden className="my-0.5 h-px w-5 bg-foreground/15 max-md:hidden" />
                  <button type="button" aria-label="Zoom in" className={`${btn} max-md:hidden`} onClick={() => glideZoom(1.4)}><Plus weight="bold" className="size-[18px]" aria-hidden /></button>
                  <button type="button" aria-label="Zoom out" className={`${btn} max-md:hidden`} onClick={() => glideZoom(1 / 1.4)}><Minus weight="bold" className="size-[18px]" aria-hidden /></button>
                </div>
                {/* the way back to the whole map: only there while the map is zoomed or a section is open, on its own; it goes away once it has been used */}
                <button type="button" aria-label="Back to the whole map" title="Whole map" tabIndex={away ? 0 : -1} aria-hidden={!away || undefined} onClick={resetView}
                  className={`absolute right-4 top-[calc(50%+7.25rem)] grid size-[52px] place-items-center rounded-full glass glass-float text-foreground transition-[opacity,transform] duration-200 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] active:scale-95 max-md:right-3 max-md:top-3 ${away ? "scale-100 opacity-100" : "pointer-events-none scale-90 opacity-0"}`}>
                  <ArrowCounterClockwise weight="bold" className="size-5" aria-hidden />
                </button>
                {/* the player's minimap: the whole venue in a small glass card, with where you are; click it to go there. Only once you are zoomed in. */}
                {SHOW_MINIMAP && away && background?.url ? (
                  <button
                    type="button"
                    aria-label="Full venue, click to move there"
                    className="absolute bottom-16 left-4 z-10 hidden w-40 overflow-hidden rounded-[18px] glass glass-float p-1.5 text-left md:block"
                    onClick={(e) => {
                      const r = e.currentTarget.getBoundingClientRect();
                      const pad = 6, w = r.width - pad * 2, h = w * (background.height / background.width);
                      const wx = ((e.clientX - r.left - pad) / w) * background.width;
                      const wy = ((e.clientY - r.top - pad) / h) * background.height;
                      const v = viewportRef.current;
                      glide(v, { scale: v.scale, posX: size.width / 2 - wx * v.scale, posY: size.height / 2 - wy * v.scale }, 360);
                    }}
                  >
                    <span className="mb-1 block px-1 text-[13px] font-medium leading-4 text-h-muted">Full venue</span>
                    <svg viewBox={`0 0 ${background.width} ${background.height}`} className="block w-full rounded-[12px] bg-white" aria-hidden>
                      <image href={background.url} width={background.width} height={background.height} preserveAspectRatio="none" />
                      <rect
                        x={-viewport.posX / viewport.scale}
                        y={-viewport.posY / viewport.scale}
                        width={size.width / viewport.scale}
                        height={size.height / viewport.scale}
                        fill="rgb(62 139 247 / 0.18)"
                        stroke="#3E8BF7"
                        strokeWidth={Math.max(background.width / 90, 4)}
                        rx={background.width / 120}
                      />
                    </svg>
                  </button>
                ) : null}
              </>
            );
          })()
        ) : (
          <div className="absolute bottom-4 left-4 flex items-center gap-2">
            <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.25)} className="flex h-9 w-9 items-center justify-center rounded-xl border border-foreground/15 bg-background/90 text-foreground backdrop-blur hover:bg-foreground/10">−</button>
            <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.25)} className="flex h-9 w-9 items-center justify-center rounded-xl border border-foreground/15 bg-background/90 text-foreground backdrop-blur hover:bg-foreground/10">+</button>
            {focusedSectionId ||
            (defaultViewRef.current &&
              Math.abs(viewport.scale - defaultViewRef.current.scale) > 0.01) ? (
              <Button variant="outline" size="sm" className="!h-9 backdrop-blur" onClick={resetView}>
                Back to map
              </Button>
            ) : null}
          </div>
        )}

      </div>

      {polish && !focusedSectionId && revealIds.size === 0 && !tooltip && !animating.current ? <SeatmapSectionTip target={hoverSec} preview={sectionPreview} /> : null}

      <SeatmapTooltip
        target={tooltip}
        onClose={() => setTooltip(null)}
        onPick={onSeatPick}
        onUnlock={unlockFromSeatTip}
        onUnlockApplied={onUnlockOfferApplied}
        glass={glassChrome}
        pictures={seatPictures}
        hoverGroup={hoverGroup}
        viewSrc={sectionPreview}
      />
    </div>
  );
}

export const InteractiveSeatmapMemo = memo(InteractiveSeatmap);
