"use client";

import { createContext, memo, useContext, useEffect, useId, useState, useSyncExternalStore } from "react";
import { apiSeatmap } from "./SeasonSeatmap";

/* which way the buyer is looking in the open 3D view (radians in the map's plane), or null when it is closed: a locator marked `live` turns its beam with it */
let look: number | null = null; const lookSubs = new Set<() => void>();
export const setLocatorLook = (a: number | null) => { if (a !== look) { look = a; lookSubs.forEach((f) => f()); } };
const subLook = (f: () => void) => { lookSubs.add(f); return () => { lookSubs.delete(f); }; };

/* The section preview, always generated (never a picture file): a small plan of the whole venue from the map player's own drawing, every section a quiet grey, this one in
   the team colour, the playing surface as the map draws it, a beam from the section toward the middle of the surface showing which way you look, and a soft light pulsing
   where you sit. It is the same drawing as the player's seat card locator (public/maps-2d/apps/experience/runtime/seat-locator.js), read from the venue's map file, so it
   lines up with the map exactly. One file per venue, read and measured once. */

type Plan = { /** the event map's own artwork (the ticketing API's background file: the playing surface and the building), drawn under the sections */ back?: string | null; surface?: string | null; marks?: { lines: [number, number, number, number, string, number][]; circles: [number, number, number, string, number, string][] } | null; logo?: { href: string; box: [number, number, number, number] } | null; frame: [number, number, number, number]; box: [number, number, number, number]; sections: { name: string; alias?: string; d: string }[]; spots: Map<string, [number, number]>; rink: string | null; centre: [number, number] };
const plans = new Map<string, Promise<Plan | null>>();

/** the map player's venue (its folder under public/maps-2d/apps/player/maps), set once by the page around the listings */
export const MapVenue = createContext<string | undefined>(undefined);
/** in place of a folder: the event's own SVG map from the ticketing API has no venue folder, so its plan is made from the API's section outlines (loadApi) */
const API_PLAN = "@api:";
/** the MapVenue value for the event's own SVG map (undefined until the API's map is here); it carries the map's id, so another event's map gets its own plan */
export const apiPlanKey = () => { const m = apiSeatmap() as { uuid?: string; mapping?: unknown } | null; return m?.mapping ? `${API_PLAN}${m.uuid ?? ""}` : undefined; };

/* over the event map's own artwork the other sections are one plain light grey, not see-through: a see-through grey took the shade of whatever the artwork has under it and the sections came out uneven */
const SOLID = "fill-[color-mix(in_oklab,var(--h-foreground)_18%,var(--h-surface,#fff))] stroke-[var(--h-surface,#fff)] [:root[data-nt=light]_&]:fill-[color-mix(in_oklab,var(--h-foreground)_10%,var(--h-surface,#fff))]";
const norm = (s: string) => s.toLowerCase().replace(/^(section|sec)\s+/, "").replace(/[^a-z0-9]+/g, "");

/* measure in a hidden copy: the bounds of the whole bowl, each section's spot (a point inside it, nearest its middle), the middle of the surface (else of the bowl), and a 16:9 frame round the building */
function measure(sections: { name: string; alias?: string; d: string }[], vb: number[], surface?: Element | null) {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", vb.join(" "));
  svg.setAttribute("style", "position:absolute;left:-9999px;top:0;width:600px;height:450px;visibility:hidden");
  const all = document.createElementNS(ns, "g");
  const paths = sections.map((s) => { const el = document.createElementNS(ns, "path"); el.setAttribute("d", s.d); all.append(el); return el; });
  svg.append(all);
  let ice: SVGGraphicsElement | null = null;
  if (surface) { ice = document.importNode(surface, true) as unknown as SVGGraphicsElement; svg.append(ice); }
  document.body.append(svg);
  const b = all.getBBox(), spots = new Map<string, [number, number]>();
  sections.forEach((s, i) => {
    const el = paths[i], r = el.getBBox(), cx = r.x + r.width / 2, cy = r.y + r.height / 2, pt = svg.createSVGPoint();
    const inside = (x: number, y: number) => { pt.x = x; pt.y = y; return el.isPointInFill(pt); };
    let best: [number, number] | null = inside(cx, cy) ? [cx, cy] : null;
    if (!best) { let near = Infinity; for (let gx = 0; gx <= 16; gx++) for (let gy = 0; gy <= 16; gy++) { const x = r.x + (r.width * gx) / 16, y = r.y + (r.height * gy) / 16; if (inside(x, y)) { const dd = (x - cx) ** 2 + (y - cy) ** 2; if (dd < near) { near = dd; best = [x, y]; } } } }
    if (!spots.has(s.name)) spots.set(s.name, best ?? [cx, cy]);
    if (s.alias && !spots.has(s.alias)) spots.set(s.alias, best ?? [cx, cy]);
  });
  let centre: [number, number] = [b.x + b.width / 2, b.y + b.height / 2];
  if (ice) { try { const r = ice.getBBox(); if (r.width > 0) centre = [r.x + r.width / 2, r.y + r.height / 2]; } catch {} }
  svg.remove();
  /* a 16:9 frame round the whole building, with a little air (as the player's locator) */
  const h = b.height * 1.12, w = Math.max(b.width * 1.08, (h * 16) / 9), hh = Math.max(h, (w * 9) / 16), mx = b.x + b.width / 2, my = b.y + b.height / 2;
  return { frame: [mx - w / 2, my - hh / 2, w, hh] as [number, number, number, number], spots, centre };
}

/* The event's own SVG map (the ticketing API's sections, as it draws them): every section's outline, and a spot inside each. The API names no playing surface, so the beam
   points at the middle of the seating bowl; a venue folder (which names the real middle) is better where there is one. */
async function loadApi(): Promise<Plan | null> {
  const m = apiSeatmap() as { mapping?: { sections?: Record<string, { path?: string; sectionNumber?: unknown; sectionName?: unknown }> } } | null;
  if (!m?.mapping?.sections || typeof document === "undefined") return null;
  const sections: { name: string; alias?: string; d: string }[] = [];
  for (const s of Object.values(m.mapping.sections)) {
    const name = norm(String(s.sectionName ?? s.sectionNumber ?? "")), alias = norm(String(s.sectionNumber ?? ""));
    if (name && s.path) sections.push({ name, alias: alias && alias !== name ? alias : undefined, d: s.path });
  }
  if (!sections.length) return null;
  const bg = (m as { background?: { url?: string; width?: number; height?: number } | string | null }).background;
  const back = typeof bg === "string" ? bg : bg?.url ?? null;
  /* the sections and the artwork share the artwork file's own pixel space (Pan American Center's is 4000 x 3000), so the frame is that size, not a fixed 3000 x 2250 */
  const w = (typeof bg === "object" && Number(bg?.width)) || 3000, h = (typeof bg === "object" && Number(bg?.height)) || 2250, box: [number, number, number, number] = [0, 0, w, h];
  return { ...measure(sections, box), box, sections, rink: null, back };
}

const ready = new Map<string, Plan>(); // plans that finished loading, readable without waiting a tick

function load(slug: string): Promise<Plan | null> {
  let p = plans.get(slug);
  if (p) return p;
  if (slug.startsWith(API_PLAN)) { p = loadApi(); plans.set(slug, p); return p; }
  p = (async () => {
    /* the plan baked ahead of time (scripts/maps/bake-decor.mjs): outlines, spots and the playing surface as plain data, so no SVG file is fetched or measured */
    const baked = await fetch(`/maps-2d/apps/player/maps/${encodeURIComponent(slug)}/venue-plan.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (baked?.sections?.length && baked.frame && baked.spots) return { frame: baked.frame, box: baked.box, sections: baked.sections, spots: new Map(Object.entries(baked.spots) as [string, [number, number]][]), rink: null, centre: baked.centre, surface: baked.surface ?? null, marks: baked.marks ?? null, logo: baked.logo?.box ? { href: `/maps-2d/apps/player/maps/${encodeURIComponent(slug)}/${baked.logo.file}`, box: baked.logo.box } : null };
    const text = await fetch(`/maps-2d/apps/player/maps/${encodeURIComponent(slug)}/venue-map.svg`).then((r) => (r.ok ? r.text() : null)).catch(() => null);
    if (!text || typeof document === "undefined") return null;
    const doc = new DOMParser().parseFromString(text, "image/svg+xml"), root = doc.documentElement;
    const vb = (root.getAttribute("viewBox") || "0 0 3000 2250").split(/[\s,]+/).map(Number) as [number, number, number, number];
    /* each section: its name from its group's class (sec-101, sec-lounge) and every piece of its outline */
    const sections: { name: string; d: string }[] = [];
    for (const g of doc.querySelectorAll("g[data-section-id]")) {
      const cls = [...g.classList].find((c) => c.startsWith("sec-"));
      const d = [...g.querySelectorAll("[data-section-boundary]")].map((el) => el.getAttribute("d") || "").join(" ").trim();
      if (cls && d) sections.push({ name: norm(cls.slice(4)), d });
    }
    if (!sections.length) return null;
    /* the playing surface as the map draws it, with the definitions it may refer to; drawn as its own picture so its names never meet the page's */
    const surface = doc.querySelector('[class*="surface_type_"]');
    const rink = surface ? URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(" ")}" fill="none">${[...doc.querySelectorAll("defs")].map((d) => d.outerHTML).join("")}${surface.outerHTML}</svg>`], { type: "image/svg+xml" })) : null;
    const m = measure(sections, vb, surface);
    return { ...m, box: vb, sections, rink };
  })();
  plans.set(slug, p);
  return p;
}

function usePlan() {
  const slug = useContext(MapVenue);
  /* a plan already loaded is used on the first render and never blanked: resetting to null on every mount made the preview disappear and pop back (flashing) */
  const [plan, setPlan] = useState<Plan | null>(() => (slug ? ready.get(slug) ?? null : null));
  useEffect(() => {
    let live = true;
    if (!slug) { setPlan(null); return; }
    setPlan(ready.get(slug) ?? null);
    void load(slug).then((p) => { if (p) ready.set(slug, p); if (live) setPlan(p); });
    return () => { live = false; };
  }, [slug]);
  return plan;
}

/* the page and the map can name an area a little differently ("Standing Room Only" on the event's seat map, "standingroom" on the venue map; "Carlsberg Lounge" and
   "lounge"), so a name with no exact match takes the longest map name it holds or that holds it, as the map player's bridge does */
function keyIn(plan: Plan, section: string): string | null {
  const want = norm(section);
  if (!want) return null;
  if (plan.spots.has(want)) return want;
  let best: string | null = null;
  for (const k of plan.spots.keys()) if (k.length >= 4 && (want.includes(k) || k.includes(want)) && (!best || k.length > best.length)) best = k;
  return best;
}

/** does the venue's map know this section (so its preview can be drawn) */
export function useHasSectionLocator(section: string) {
  const plan = usePlan();
  return !!plan && keyIn(plan, section) != null;
}

/* memoised: a list of cards each holds one, and a card re-rendering (hover, a new count) must not redraw its preview */
export const SectionLocator = memo(function SectionLocator({ section, className, live }: { section: string; className?: string; live?: boolean }) {
  const plan = usePlan(), turned = useSyncExternalStore(subLook, () => (live ? look : null), () => null);
  const gid = useId().replace(/:/g, "");
  /* a direction heard from the 3D view belongs to the place it was looking from: when this locator is given another section, the old direction is dropped and the beam points at the surface again
     (2026-12-02: a listing opened in another section showed the beam of the last 3D visit, pointing out of the building). An open view sends its direction again as soon as it turns or moves seat. */
  useEffect(() => { if (live) setLocatorLook(null); }, [section, live]);
  if (!plan) return null;
  const want = keyIn(plan, section) ?? norm(section), spot = plan.spots.get(want);
  const [vx, vy, vw, vh] = plan.frame, unit = vw / 100;
  let beam = "", grad = { x1: 0, y1: 0, x2: 0, y2: 0 };
  if (spot) {
    /* the beam: from the seat toward the middle of the playing surface, widening as it goes and fading out */
    const [sx, sy] = spot, dx = plan.centre[0] - sx, dy = plan.centre[1] - sy, far = Math.hypot(dx, dy) || 1, len = Math.max(unit * 14, Math.min(far * 1.15, unit * 42)), a = turned ?? Math.atan2(dy, dx), spread = 0.4;
    const at = (ang: number, r: number) => `${(sx + Math.cos(ang) * r).toFixed(0)} ${(sy + Math.sin(ang) * r).toFixed(0)}`;
    beam = `M${sx.toFixed(0)} ${sy.toFixed(0)}L${at(a - spread, len)}A${len.toFixed(0)} ${len.toFixed(0)} 0 0 1 ${at(a + spread, len)}Z`;
    grad = { x1: sx, y1: sy, x2: sx + Math.cos(a) * len, y2: sy + Math.sin(a) * len };
  }
  const HALO = "fill-[var(--t,var(--green))] opacity-0 [transform-box:fill-box] [transform-origin:center] animate-[sl-pulse_2.4s_cubic-bezier(.22,1,.36,1)_infinite] motion-reduce:animate-none";
  return (
    <svg viewBox={`${vx.toFixed(0)} ${vy.toFixed(0)} ${vw.toFixed(0)} ${vh.toFixed(0)}`} preserveAspectRatio="xMidYMid meet" className={className ?? "size-full"} role="img" aria-label={`${/^\d/.test(section.trim()) ? `Sec ${section.trim()}` : section.trim()} on the venue map`}>
      <style>{"@keyframes sl-pulse{0%{scale:.35;opacity:0}12%{opacity:.7}100%{scale:1.2;opacity:0}}"}</style>
      <defs>
        <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1={grad.x1} y1={grad.y1} x2={grad.x2} y2={grad.y2}>
          {/* a little softer where it leaves the seat (the pulsing light is there already), as strong as before further out, then fading */}
          <stop offset="0" style={{ stopColor: "var(--t,var(--green))", stopOpacity: 0.55 }} />
          <stop offset="0.3" style={{ stopColor: "var(--t,var(--green))", stopOpacity: 0.6 }} />
          <stop offset="1" style={{ stopColor: "var(--t,var(--green))", stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      {plan.back ? <image href={plan.back} x={plan.box[0]} y={plan.box[1]} width={plan.box[2]} height={plan.box[3]} preserveAspectRatio="none" /> : null}
      {plan.sections.map((s, i) => (
        <path key={i} d={s.d} className={s.name === want || s.alias === want ? "fill-[var(--t,var(--green))] stroke-[var(--h-surface,#fff)]" : plan.back ? SOLID : "fill-[color-mix(in_oklab,var(--h-foreground)_26%,transparent)] stroke-[color-mix(in_oklab,var(--h-foreground)_6%,var(--h-background,#fff))] [:root[data-nt=light]_&]:fill-[color-mix(in_oklab,var(--h-foreground)_13%,transparent)] [:root[data-nt=light]_&]:stroke-[color-mix(in_oklab,var(--h-foreground)_4%,var(--h-background,#fff))]"} style={{ strokeWidth: unit * 0.35 }} />
      ))}
      {!plan.rink && plan.surface ? (
        /* the playing surface from the baked plan: its outline, the markings the map draws on it, and the team mark, all clipped to the outline. Hairlines are thickened so they survive at thumbnail size */
        <g>
          <clipPath id={`${gid}s`}><path d={plan.surface} /></clipPath>
          <path d={plan.surface} fill="#fff" stroke="#c9ced6" strokeWidth={unit * 0.3} />
          <g clipPath={`url(#${gid}s)`}>
            {plan.marks?.lines.map((l, i) => <line key={`l${i}`} x1={l[0]} y1={l[1]} x2={l[2]} y2={l[3]} stroke={l[4]} strokeWidth={Math.max(l[5], unit * 0.22)} />)}
            {plan.marks?.circles.map((c, i) => <circle key={`c${i}`} cx={c[0]} cy={c[1]} r={c[5] === "none" ? c[2] : Math.max(c[2], unit * 0.35)} stroke={c[5] === "none" ? c[3] : "none"} strokeWidth={Math.max(c[4], unit * 0.18)} fill={c[5]} />)}
            {plan.logo ? <image href={plan.logo.href} x={plan.logo.box[0]} y={plan.logo.box[1]} width={plan.logo.box[2]} height={plan.logo.box[3]} preserveAspectRatio="xMidYMid meet" /> : null}
          </g>
        </g>
      ) : null}
      {plan.rink ? <image href={plan.rink} x={plan.box[0]} y={plan.box[1]} width={plan.box[2]} height={plan.box[3]} preserveAspectRatio="none" /> : null}
      {spot ? (
        <>
          <path d={beam} fill={`url(#${gid})`} />
          <circle className={HALO} cx={spot[0]} cy={spot[1]} r={unit * 4.2} />
          <circle className={HALO} style={{ animationDelay: "1.2s" }} cx={spot[0]} cy={spot[1]} r={unit * 4.2} />
          <circle className="fill-h-foreground stroke-[var(--h-background,#fff)]" cx={spot[0]} cy={spot[1]} r={unit * 1.5} strokeWidth={unit * 0.7} />
        </>
      ) : null}
    </svg>
  );
});
