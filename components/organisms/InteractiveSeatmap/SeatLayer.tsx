"use client";

import { memo, useCallback, useMemo, useRef } from "react";
import type { SeatmapRow, SeatmapSeat } from "@/lib/seatmapLookups";
import useSeatmapStore from "@/stores/seatmapStore";
import type { SeatmapTooltipTarget } from "./SeatmapTooltip";
import {
  hoverShade,
  isHoverShadeableFill,
  seatMapIsDark,
} from "@/lib/seatMapHover";

/* All the seats on screen as one layer of plain shapes. A seat used to be a component of its own with five store subscriptions and four handlers, which is fine for a few hundred seats and slow
   for a few thousand; here a seat is one <rect> (and a small icon when it has a state) built in a single pass, and the pointer is handled once for the whole layer by looking at which seat it is
   on. The look and the behaviour are the same as the seat component's: its colours, the grow under the pointer, the hover card after a short wait, a click that picks, takes off or opens the
   choice of offers. */

const TOOLTIP_DELAY = 60;
const SEAT_SCALE = 0.95;
const HOVER_RING_OPACITY = 0.25;

function clearSeatHover(el: Element) {
  el.removeAttribute("data-hov");
  const base = el.getAttribute("data-base-fill");
  if (base) el.setAttribute("fill", base);
  el.removeAttribute("stroke");
  el.removeAttribute("stroke-opacity");
  el.removeAttribute("stroke-width");
  el.removeAttribute("vector-effect");
}

function applySeatHover(el: Element, darkMap: boolean) {
  const base = el.getAttribute("data-base-fill");
  if (!base || !isHoverShadeableFill(base)) return;
  el.setAttribute("data-hov", "true");
  el.setAttribute("fill", hoverShade(base, darkMap));
  const w = Number(el.getAttribute("width")) || 0;
  el.setAttribute("stroke", base);
  el.setAttribute("stroke-opacity", String(HOVER_RING_OPACITY));
  el.setAttribute(
    "stroke-width",
    String(Math.max(1, Math.min(4, w * 0.12))),
  );
  el.setAttribute("vector-effect", "non-scaling-stroke");
}

const accessibleColor = (t?: string) => (t === "DA" ? "#2DEDB4" : "#F4BC16");

type Group = { offer?: { accessCode?: string; unlocked?: boolean; inventoryType?: string }; resale?: boolean; accessible?: boolean; accessibleType?: string; accessiblityType?: string; accessibilityType?: string } | undefined;

type Props = {
  rows: SeatmapRow[];
  seats: Record<string, SeatmapSeat> | undefined;
  /** the part of the map on screen, in map units (null: every seat of the rows given) */
  window: { x0: number; x1: number; y0: number; y1: number } | null;
  /** the section whose seats are always drawn, window or not */
  focusedSectionId: string | null;
  unavailableFill?: string;
  accent?: string;
  /** the colour of a picked seat (default: dark with an accent, else the team/brand colour) */
  selectedColor?: string;
  /** the seats a pick at this seat would take (the page knows the party size and the listings): they light up together under the pointer */
  hoverGroup?: (seatId: string) => string[] | null;
  /** a seat sold as several ticket types is picked as usual; the page lets the buyer choose each seat's type (no card over the map) */
  pageOwnsChoices?: boolean;
  /** a tap on a seat that is not on offer now (taken, or in a row too short for the party): the page may say why */
  onBlocked?: (seatId: string) => void;
  onPick?: (seatId: string) => void;
  hoverGrow?: boolean;
  /** the seat the hover or click card is on right now */
  tipSeatId: string | null;
  onTooltip: (target: SeatmapTooltipTarget | null, force?: boolean) => void;
  /** flat map: true while the map is zoomed out, when a seat is too small to aim at and the pointer belongs to its section instead */
  lowZoom?: () => boolean;
  onSection?: (kind: "hover" | "leave" | "click", sectionId: string, e: React.MouseEvent) => void;
};

function SeatLayer({ rows, seats, window: win, focusedSectionId, unavailableFill, accent, selectedColor, hoverGroup, pageOwnsChoices, onBlocked, onPick, hoverGrow, tipSeatId, onTooltip, lowZoom, onSection }: Props) {
  const lookup = useSeatmapStore((s) => s.seatLookupTable) as Record<string, Group>;
  const offers = useSeatmapStore((s) => s.seatOffersLookupTable) as Record<string, unknown[] | undefined>;
  const radiusRaw = useSeatmapStore((s) => s.seatBorderRadius);
  const selectSpecificSeat = useSeatmapStore((s) => s.selectSpecificSeat);
  const unselectSeat = useSeatmapStore((s) => s.unselectSeat);
  const radius = typeof radiusRaw === "number" ? radiusRaw * SEAT_SCALE : Number(radiusRaw) * SEAT_SCALE || 0;

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hovered = useRef<string | null>(null);
  const coords = useRef({ x: 0, y: 0 });
  const layer = useRef<SVGGElement | null>(null);
  const lit = useRef<Element[]>([]);
  /* the seats a pick here would take light up together (set on the shapes directly: a hover must not redraw thousands of seats) */
  const light = useCallback((sid: string | null) => {
    for (const el of lit.current) clearSeatHover(el);
    lit.current = [];
    const ids = sid && hoverGroup ? hoverGroup(sid) : null;
    if (!ids || !layer.current) return;
    const dark = seatMapIsDark();
    for (const id of ids) {
      const el = layer.current.querySelector(`rect[id="${CSS.escape(id)}"]`);
      if (!el) continue;
      applySeatHover(el, dark);
      lit.current.push(el);
    }
  }, [hoverGroup]);

  const shapes = useMemo(() => {
    if (!seats) return null;
    /* a seat is a bare shape: its fill is a presentation attribute and everything else (the pointer, the grow under it) is one shared rule in the stylesheet, so five thousand of them cost one style, not five thousand */
    const bySec = new Map<string, React.ReactNode[]>();
    const seen = new Set<string>();
    for (const row of rows) {
      for (const id of row.seats) {
        const sid = String(id);
        if (seen.has(sid)) continue;
        seen.add(sid);
        const seat = seats[sid];
        if (!seat) continue;
        if (win && focusedSectionId !== String(seat.sectionId) && (seat.cx < win.x0 || seat.cx > win.x1 || seat.cy < win.y0 || seat.cy > win.y1)) continue;
        const g = lookup[sid];
        const accType = seat.accessibleType || seat.accessiblityType || seat.accessibilityType || g?.accessibleType || g?.accessiblityType || g?.accessibilityType;
        const acc = Boolean(accType) || Boolean(seat.accessible || g?.accessible);
        const exclusive = g?.offer?.inventoryType === "exclusive";
        const color = seat.selected ? (selectedColor ?? (accent ? "#0B1220" : "var(--t, var(--green))")) : !g ? (unavailableFill ?? "#E6E8EC") : acc ? accessibleColor(accType) : g.offer?.accessCode && !g.offer?.unlocked ? "#353945" : g.resale ? "#E06C35" : exclusive ? "#9757D7" : (accent ?? "#3E8BF7");
        const icon = seat.selected ? "icon-selected" : g?.resale ? "icon-resale" : acc ? "icon-accessible" : g?.offer?.unlocked ? "icon-unlocked" : g?.offer?.accessCode ? "icon-locked" : exclusive ? "icon-vip" : null;
        const w = seat.w * SEAT_SCALE, h = seat.h * SEAT_SCALE;
        /* the map's cx and cy are the seat's top-left corner (the seat component always put its shape there, shrunk a little about its middle), not its centre */
        const x = seat.cx - (w - seat.w) / 2, y = seat.cy - (h - seat.h) / 2;
        const secKey = String(seat.sectionId ?? "");
        const list = bySec.get(secKey) ?? [];
        bySec.set(secKey, list);
        list.push(
          <g key={sid}>
            <rect data-sid={g ? sid : undefined} data-base-fill={g && isHoverShadeableFill(color) ? color : undefined} data-active={g && tipSeatId === sid ? "true" : undefined} id={sid} x={x} y={y} rx={radius} ry={radius} width={w} height={h} fill={color} />
            {icon ? <use href={`#${icon}`} x={x + w * 0.2} y={y + h * 0.2} width={w * 0.6} height={h * 0.6} pointerEvents="none" fill="white" /> : null}
          </g>,
        );
      }
    }
    /* one group per section: the map shows a section's seats exactly when it has taken that section's cover off, so a seat is never drawn over a cover */
    const out: React.ReactNode[] = [];
    bySec.forEach((list, key) => out.push(<g key={key} data-sec={key} style={{ display: "none" }}>{list}</g>));
    return out;
  }, [rows, seats, win, focusedSectionId, lookup, unavailableFill, selectedColor, hoverGrow, tipSeatId, radius]);

  const idOf = (e: React.SyntheticEvent): string | null => {
    const t = e.target as Element;
    return t && "getAttribute" in t ? t.getAttribute("data-sid") : null;
  };
  /* zoomed out (flat map) the seats are specks over their section: the section gets the hover and the click */
  const sectionOf = (e: React.SyntheticEvent): string | null => {
    if (!onSection || !lowZoom?.()) return null;
    const t = e.target as Element;
    const id = t && "getAttribute" in t ? t.getAttribute("id") : null;
    const sec = id ? seats?.[id]?.sectionId : null;
    return sec != null ? String(sec) : null;
  };
  const clear = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };

  const onClick = useCallback((e: React.MouseEvent) => {
    const sec = sectionOf(e);
    if (sec) { e.stopPropagation(); onSection?.("click", sec, e); return; }
    const sid = idOf(e);
    if (!sid) {
      const raw = (e.target as Element).getAttribute?.("id");
      if (raw && onBlocked && seats?.[raw]) { e.stopPropagation(); onBlocked(raw); }
      return;
    }
    e.stopPropagation();
    clear();
    const g = lookup[sid];
    const seat = seats?.[sid];
    if (!g || !seat) return;
    if (seat.selected) { unselectSeat(sid, g as never); return; }
    const locked = Boolean(g.offer?.accessCode && !g.offer?.unlocked);
    const multiple = (offers[sid]?.length ?? 0) > 1;
    if (locked || (multiple && !pageOwnsChoices)) { onTooltip({ kind: "seat", seatId: sid, x: e.clientX, y: e.clientY, pinned: true }); return; }
    onTooltip(null, true);
    selectSpecificSeat(sid, g as never);
    onPick?.(sid);
  }, [lookup, offers, seats, onTooltip, selectSpecificSeat, unselectSeat, onPick, onBlocked, onSection, lowZoom]);

  const onOver = useCallback((e: React.MouseEvent) => {
    const sec = sectionOf(e);
    if (sec) { onSection?.("hover", sec, e); return; }
    const sid = idOf(e);
    if (!sid || sid === hovered.current) return;
    hovered.current = sid;
    light(sid);
    if (window.innerWidth <= 768) return;
    coords.current = { x: e.clientX, y: e.clientY };
    clear();
    timer.current = setTimeout(() => { onTooltip({ kind: "seat", seatId: sid, x: coords.current.x, y: coords.current.y }); }, hoverGrow ? TOOLTIP_DELAY : 500);
  }, [onTooltip, hoverGrow, onSection, lowZoom, seats, light]);

  const onMove = useCallback((e: React.MouseEvent) => {
    const sec = sectionOf(e);
    if (sec) { onSection?.("hover", sec, e); return; }
    const sid = idOf(e);
    coords.current = { x: e.clientX, y: e.clientY };
    if (!sid || window.innerWidth <= 768 || tipSeatId !== sid) return;
    onTooltip({ kind: "seat", seatId: sid, x: e.clientX, y: e.clientY });
  }, [onTooltip, tipSeatId, onSection, lowZoom, seats]);

  const onOut = useCallback((e: React.MouseEvent) => {
    if (sectionOf(e)) { onSection?.("leave", "", e); return; }
    const to = e.relatedTarget as Element | null;
    const next = to && "getAttribute" in to ? to.getAttribute("data-sid") : null;
    if (next && next === idOf(e)) return;
    if (!idOf(e)) return;
    hovered.current = null;
    light(null);
    if (window.innerWidth <= 768) return;
    clear();
    onTooltip(null);
  }, [onTooltip, onSection, lowZoom, seats, light]);

  return (
    <g ref={layer} data-seat-layer="true" onClick={onClick} onMouseOver={onOver} onMouseMove={onMove} onMouseOut={onOut}>
      {shapes}
    </g>
  );
}

export default memo(SeatLayer);
