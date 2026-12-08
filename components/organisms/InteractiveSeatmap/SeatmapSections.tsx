"use client";

import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  type SeatmapMapping,
  type SeatmapSection,
  zoomableCoverPathD,
} from "@/lib/seatmapLookups";
import useSeatmapStore from "@/stores/seatmapStore";
import type { SeatmapTooltipTarget } from "./SeatmapTooltip";

function isWheelchairCompanionSection(section: SeatmapSection) {
  const compact = String(section.sectionNumber ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  return /^WC[A-Z]$/.test(compact);
}

/* the hover wash must show on any team colour: a dark one is lightened, a light one darkened (a dark wash on dark blue was invisible) */
function washFor(hex?: string): { fill: string; opacity: number } {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return { fill: "#FFFFFF", opacity: 0.18 };
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const light = (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
  return light ? { fill: "#0B1220", opacity: 0.2 } : { fill: "#FFFFFF", opacity: 0.2 };
}

function computeLabelLayout(
  rect: DOMRect | SVGRect | null,
  label?: string | number,
) {
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
  const rawText = String(label ?? "").trim();
  if (!rawText) return null;
  const upper = rawText.toUpperCase();
  const isNumeric = /^\d+$/.test(upper);
  const text =
    upper.includes(" ") && rect.height >= 1.4 * rect.width
      ? upper.replace(/\s+/, "\n")
      : upper;
  const longestLine = text
    .split("\n")
    .reduce((max, line) => Math.max(max, line.length), 1);
  const maxByHeight = rect.height * (isNumeric ? 0.32 : 0.24);
  const maxByWidth = rect.width / (longestLine * 0.72);
  return {
    text,
    x: rect.x + rect.width / 2,
    y: rect.y + rect.height * 0.5,
    fontSize: Math.max(10, Math.min(isNumeric ? 68 : 40, maxByHeight, maxByWidth * 0.95)),
  };
}

type Props = {
  data: SeatmapMapping;
  sectionCoversEnabled?: boolean;
  showCovers?: boolean;
  /** a click on a general-admission area is handed to the page (its side sheet opens the listing) instead of the small card over the map */
  onGaTap?: (sectionId: string) => void;
  focusedSectionId?: string | null;
  /** sections shown open because the map is zoomed in (their covers fade like the focused one's) */
  revealIds?: Set<string>;
  onZoomableSectionClick?: (sectionId: string, bounds: DOMRect) => void;
  onTooltip: (target: SeatmapTooltipTarget | null, force?: boolean) => void;
  /** polished focus: the section you zoom into stays a tinted shape behind its seats and the others step back, instead of every cover going blank white */
  polish?: boolean;
  /** flat map: sections are a faint tint under the seats and never swap with them (no change at any zoom) */
  flat?: boolean;
  /** the team colour: open sections wear it */
  accent?: string;
  /** polished: the section under the pointer (null when it leaves), for the price tip */
  onHover?: (t: { sectionId: string; x: number; y: number } | null) => void;
};

const SeatmapSections = memo(function SeatmapSections({
  data,
  sectionCoversEnabled = false,
  showCovers = true,
  onGaTap,
  focusedSectionId = null,
  revealIds,
  onZoomableSectionClick,
  onTooltip,
  polish = false,
  flat = false,
  accent,
  onHover,
}: Props) {
  const sectionLookupTable = useSeatmapStore((s) => s.sectionLookupTable);
  const seatLookupTable = useSeatmapStore((s) => s.seatLookupTable);
  const sectionFilter = useSeatmapStore((s) => s.sectionFilter);
  /* a general-admission area the buyer opened (its tickets are picked) wears a light wash and a white edge: the same blue as its neighbours told nothing before */
  const picks = useSeatmapStore((s) => s.selectedFromMap);
  const gaPicked = useMemo(() => new Set(picks.filter((g) => g.GA === true).map((g) => String(g.sectionId))), [picks]);
  /* polished: a section with seats but none you can buy (sold out, or held back) is drawn as a faint grey cover instead of a blue one */
  const { soldOut, few } = useMemo(() => {
    const out = new Set<string>();
    const low = new Set<string>();
    if (!polish || !data.sections) return { soldOut: out, few: low };
    for (const sec of Object.values(data.sections)) {
      const rowIds = sec.rows ?? [];
      if (!rowIds.length) continue;
      let left = 0;
      for (const rid of rowIds) for (const id of data.rows?.[rid]?.seats ?? []) if (seatLookupTable[String(id)]) left += 1;
      if (left === 0) out.add(String(sec.sectionId));
      else if (left <= 8) low.add(String(sec.sectionId));
    }
    return { soldOut: out, few: low };
  }, [polish, data.sections, data.rows, seatLookupTable]);
  /* polished: the name under the pointer is underlined (as in the player) */
  const [hoverId, setHoverId] = useState<string | null>(null);
  const hoverTip = (t: { sectionId: string; x: number; y: number } | null) => { setHoverId(t ? t.sectionId : null); onHover?.(t); };
  const pathRefs = useRef<Record<string, SVGPathElement | null>>({});
  const idRefs = useRef<Record<string, SVGPathElement | null>>({});
  /* polished: where the status dot goes, to the left of a section's drawn name (the names of most sections are artwork, not text) */
  const [dots, setDots] = useState<Record<string, { cx: number; cy: number; r: number }>>({});
  const [labels, setLabels] = useState<
    Record<string, { text: string; x: number; y: number; fontSize: number }>
  >({});

  const sectionsList = useMemo(() => {
    if (!data.sections) return [];
    const seen = new Set<string>();
    return Object.values(data.sections).filter((section) => {
      const sid = String(section.sectionId ?? "");
      if (!sid || seen.has(sid)) return false;
      seen.add(sid);
      return true;
    });
  }, [data.sections]);

  useLayoutEffect(() => {
    const next: typeof labels = {};
    sectionsList.forEach((section) => {
      const el = pathRefs.current[String(section.sectionId)];
      if (!el) return;
      const layout = computeLabelLayout(el.getBBox(), section.sectionNumber);
      if (layout) next[String(section.sectionId)] = layout;
    });
    setLabels(next);
    if (polish) {
      const d: typeof dots = {};
      for (const [sid, el] of Object.entries(idRefs.current)) {
        if (!el) continue;
        const b = el.getBBox();
        if (b.width && b.height) d[sid] = { cx: b.x - b.height * 0.32, cy: b.y + b.height / 2, r: Math.max(b.height * 0.13, 1.5) };
      }
      setDots(d);
    }
  }, [sectionsList, showCovers, focusedSectionId, sectionCoversEnabled, polish]);

  return (
    <g className="polygons">
      {sectionsList.map((section) => {
        const sid = String(section.sectionId);
        const isZoomable = Boolean(section.zoomable);

        if (isZoomable && !sectionCoversEnabled) return null;

        if (isZoomable) {
          const uncovered = !flat &&
            ((focusedSectionId != null && focusedSectionId === sid) || Boolean(revealIds?.has(sid)));
          const overlayVisible = showCovers && !uncovered;
          const coverD = zoomableCoverPathD(section);
          const pathD = overlayVisible || polish ? coverD : section.path || coverD;
          const gone = soldOut.has(sid);
          /* a sold-out cover is the faint grey, but solid (the grey already mixed with the white floor): the seats under it only show once the cover opens, like any other section */
          const tint = gone ? (polish ? "#B2B6C1" : "#7F8697") : accent ?? section.coverFill ?? section.fill ?? "#3E8BF7";
          /* the section you are in carries no hue (it is the ground for its seats): a plain light fill and a neutral outline */
          const fill = overlayVisible
            ? tint
            : polish ? "#FFFFFF" : section.uncoveredFill ?? "#FFFFFF";
          /* a sold-out cover is drawn exactly like a sold-out general-admission area: the same grey, the same fine outline */
          /* a section open only because the map is zoomed in has no outline of its own: its edges are the venue picture's (aisles, rails), not a line drawn over them */
          const revealedOnly = Boolean(revealIds && revealIds.size > 0 && uncovered);
          const stroke = flat ? (gone ? "rgba(127,134,151,0.45)" : tint) : overlayVisible
            ? polish && gone ? section.stroke || "rgba(255,255,255,0.4)" : section.coverStroke ?? section.stroke ?? "rgba(255,255,255,0.95)"
            : revealedOnly ? "rgba(0,0,0,0)" : polish ? "#8F95A3" : "rgba(0,0,0,0)";
          const strokeWidth = flat ? 1.5 : overlayVisible
            ? polish && gone ? Number(section.strokeWidth ?? 1) : Number(section.coverStrokeWidth ?? section.strokeWidth ?? 2)
            : revealedOnly ? 0 : polish ? 2 : 0;
          /* polished: the focused section is a soft tint under its seats, the rest step back to a quarter strength (a transition, not a cut) */
          /* neighbours keep their own colour (blue if they have seats, grey if sold out); only the focused section changes */
          const stepBack = false;

          return (
            <g key={sid} data-zoomable-section="true" data-section-root="true" data-fades="true">
              <path
                ref={(el) => {
                  pathRefs.current[sid] = el;
                }}
                id={sid}
                d={pathD}
                stroke={stroke}
                strokeWidth={strokeWidth}
                fill={stepBack ? "#7F8697" : fill}
                fillOpacity={flat ? (gone ? 0.16 : 0.2) : polish ? (uncovered ? (revealIds && revealIds.size > 0 ? 0 : 0.85) : stepBack ? 0.45 : undefined) : undefined}
                strokeOpacity={flat ? 0.5 : polish && uncovered ? 0.55 : undefined}
                opacity={stepBack ? 0.55 : 1}
                /* nothing inside the big drawing animates: an animation there repaints the whole picture, thousands of seats with it, on every frame */
                className={polish && gone ? "cursor-default" : "cursor-pointer"}
                aria-disabled={polish && gone ? true : undefined}
                onMouseEnter={polish && !gone ? (e) => hoverTip({ sectionId: sid, x: e.clientX, y: e.clientY }) : undefined}
                onMouseMove={polish && !gone ? (e) => hoverTip({ sectionId: sid, x: e.clientX, y: e.clientY }) : undefined}
                onMouseLeave={polish && !gone ? () => hoverTip(null) : undefined}
                onClick={(e) => {
                  e.stopPropagation();
                  /* a sold-out section cannot be opened: nothing to see, nothing to pick */
                  if (polish && gone) return;
                  /* the section already zoomed to: a click on it only clears the hover and any card, it does not move the view again */
                  if (polish && (focusedSectionId === sid || revealIds?.has(sid))) { onTooltip(null, true); hoverTip(null); return; }
                  const el = pathRefs.current[sid];
                  if (!el || !onZoomableSectionClick) return;
                  onZoomableSectionClick(sid, el.getBBox() as unknown as DOMRect);
                }}
              />
              {section.identifier?.path && (overlayVisible || polish) ? (
                <path
                  ref={(el) => { idRefs.current[sid] = el; }}
                  d={section.identifier.path}
                  fill={flat ? "#1B2433" : section.identifier.fill || "white"}
                  opacity={flat ? 0.7 : (section.identifier.opacity ?? 1) * (polish && uncovered ? 0 : 1)}
                  fillRule={section.identifier.evenodd ? "evenodd" : undefined}
                  pointerEvents="none"
                  
                />
              ) : null}
            </g>
          );
        }

        // GA / non-zoomable section
        const gaGroups = sectionLookupTable[sid] || [];
        /* an area the picked ticket type is not sold in is grey and shut, like a sold-out one; one that sells it stays lit */
        const hasInventory = gaGroups.length > 0 && !(polish && sectionFilter?.hidden?.[sid]);
        const hideIdentifierArt = isWheelchairCompanionSection(section);
        return (
          <g key={sid} data-section-root="true">
            <path
              ref={(el) => {
                pathRefs.current[sid] = el;
              }}
              id={sid}
              d={section.path || ""}
              fill={polish ? (hasInventory ? accent ?? section.fill ?? "#3E8BF7" : "#7F8697") : section.fill || (hasInventory ? "#3E8BF7" : "#9DA2B3")}
              stroke={section.stroke || "rgba(255,255,255,0.4)"}
              strokeWidth={Number(section.strokeWidth ?? 1)}
              className={hasInventory ? (polish ? "cursor-pointer" : "cursor-pointer") : undefined}
              onMouseEnter={polish && hasInventory ? (e) => hoverTip({ sectionId: sid, x: e.clientX, y: e.clientY }) : undefined}
              onMouseMove={polish && hasInventory ? (e) => hoverTip({ sectionId: sid, x: e.clientX, y: e.clientY }) : undefined}
              onMouseLeave={polish && hasInventory ? () => hoverTip(null) : undefined}
              opacity={polish ? 1 : hasInventory ? 1 : 0.45}
              fillOpacity={polish && !hasInventory ? 0.6 : undefined}
              
              onClick={
                hasInventory
                  ? (e) => {
                      e.stopPropagation();
                      if (onGaTap) { onTooltip(null, true); onGaTap(sid); return; }
                      onTooltip({
                        kind: "section",
                        sectionId: sid,
                        x: e.clientX,
                        y: e.clientY,
                        pinned: true,
                      });
                    }
                  : undefined
              }
            />
            {gaPicked.has(sid) && hasInventory ? <path d={section.path || ""} fill="#FFFFFF" fillOpacity={0.3} stroke="#FFFFFF" strokeWidth={6} pointerEvents="none" /> : null}
            {!hideIdentifierArt && section.identifier?.path ? (
              <path
                d={section.identifier.path}
                fill={section.identifier.fill || "white"}
                opacity={section.identifier.opacity ?? 1}
                fillRule={section.identifier.evenodd ? "evenodd" : "nonzero"}
                clipRule={section.identifier.evenodd ? "evenodd" : "nonzero"}
                pointerEvents="none"
              />
            ) : null}
          </g>
        );
      })}

      {polish && hoverId && focusedSectionId == null && !revealIds?.has(hoverId) ? (() => {
        const hs = sectionsList.find((x) => String(x.sectionId) === hoverId);
        const d = hs ? (hs.zoomable ? zoomableCoverPathD(hs) : hs.path) : null;
        const wash = washFor(accent ?? (hs?.zoomable ? hs.coverFill : undefined) ?? hs?.fill);
        return d ? (
          /* the section under the pointer: its colour steps a little lighter (darker on a light colour), no outline */
          <path d={d} fill={wash.fill} fillOpacity={wash.opacity} pointerEvents="none" />
        ) : null;
      })() : null}

      <g className="section-number-labels" pointerEvents="none">
        {sectionsList.map((section) => {
          const sid = String(section.sectionId);
          if (isWheelchairCompanionSection(section)) return null;
          if (section.identifier?.path) return null;
          if (section.zoomable && sectionCoversEnabled) {
            const uncovered =
              (focusedSectionId != null && focusedSectionId === sid) || Boolean(revealIds?.has(sid));
            if (!polish && (!showCovers || uncovered)) return null;
          }
          const layout = labels[sid];
          if (!layout) return null;
          const faint = soldOut.has(sid);
          const lines = layout.text.split("\n");
          return (
            <text
              key={`label-${sid}`}
              data-fades={section.zoomable ? "true" : undefined}
              x={layout.x}
              y={layout.y}
              fill="white"
              opacity={polish && section.zoomable && (focusedSectionId === sid || revealIds?.has(sid)) ? 0 : polish && faint ? 0.75 : 1}
              fontSize={layout.fontSize}
              fontWeight="700"
              fontFamily="Inter, system-ui, sans-serif"
              textAnchor="middle"
              dominantBaseline="middle"
              textDecoration={polish && hoverId === sid ? "underline" : undefined}
            >
              {lines.map((line, index) => (
                <tspan
                  key={`${line}-${index}`}
                  x={layout.x}
                  dy={index === 0 ? 0 : layout.fontSize * 0.9}
                >
                  {line}
                </tspan>
              ))}
            </text>
          );
        })}
      </g>
    </g>
  );
});

export default SeatmapSections;
