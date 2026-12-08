"use client";

import { useEffect, useMemo, useState } from "react";
import useSeatmapStore from "@/stores/seatmapStore";

/* The section on the venue map, drawn by us from the map's own section shapes (no picture file): every section a quiet grey, the one asked for in the team colour.
   It is the last picture a section can have: the 3D view first (when the map has one), then the team's own photo, then this. The frame is the venue's outline; the
   bounds are measured once per map in a hidden SVG and kept. */

type Shape = { id: string; d: string; name: string };
let cache: { key: string; shapes: Shape[]; box: [number, number, number, number] } | null = null;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

function measure(shapes: Shape[]): [number, number, number, number] | null {
  if (typeof document === "undefined" || !shapes.length) return null;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("style", "position:absolute;width:0;height:0;visibility:hidden");
  const g = document.createElementNS(svg.namespaceURI, "g");
  for (const s of shapes) { const p = document.createElementNS(svg.namespaceURI, "path"); p.setAttribute("d", s.d); g.append(p); }
  svg.append(g); document.body.append(svg);
  const b = (g as SVGGElement).getBBox(); svg.remove();
  return b.width > 0 ? [b.x, b.y, b.width, b.height] : null;
}

function useShapes() {
  const data = useSeatmapStore((st) => st.data);
  const [state, setState] = useState(cache);
  const key = useMemo(() => Object.keys(data?.sections ?? {}).length + ":" + Object.keys(data?.sections ?? {})[0], [data]);
  useEffect(() => {
    if (!data?.sections || cache?.key === key) { setState(cache); return; }
    const shapes = Object.entries(data.sections).map(([id, s]) => { const x = s as { path?: string; sectionName?: string; sectionNumber?: string }; return { id, d: x.path ?? "", name: String(x.sectionName ?? x.sectionNumber ?? "") }; }).filter((s) => s.d);
    const box = measure(shapes);
    if (box) { cache = { key, shapes, box }; setState(cache); }
  }, [data, key]);
  return state;
}

export function SectionMap({ section, className }: { section: string; className?: string }) {
  const m = useShapes();
  if (!m) return null;
  const want = norm(section);
  const [x, y, w, h] = m.box, pad = Math.max(w, h) * 0.04;
  return (
    <svg viewBox={`${x - pad} ${y - pad} ${w + pad * 2} ${h + pad * 2}`} preserveAspectRatio="xMidYMid meet" className={className ?? "size-full"} role="img" aria-label={`Section ${section} on the venue map`}>
      {m.shapes.map((s) => {
        const on = norm(s.name) === want;
        return on ? null : <path key={s.id} d={s.d} className="fill-[color-mix(in_oklab,var(--h-foreground)_14%,transparent)] stroke-[var(--h-surface,#fff)] [stroke-width:3]" />;
      })}
      {m.shapes.filter((s) => norm(s.name) === want).map((s) => <path key={s.id} d={s.d} className="fill-[var(--t,#c8102e)] stroke-[var(--h-surface,#fff)] [stroke-width:3]" />)}
    </svg>
  );
}

/* does the map know this section's shape (so the generated picture can stand in) */
export function useHasSectionShape(section: string) {
  const m = useShapes();
  const want = norm(section);
  return !!m?.shapes.some((s) => norm(s.name) === want);
}
