/* The overlay check: does a venue's seat map agree with itself and with its artwork?

   Used by `npm run map:check` (every venue) and by `npm run map:overlay <slug>` (one venue, with a picture). It reads files only; nothing is written.

   Errors (the check fails):
     - two seats with the same number in one row, or two rows with the same name in one section
     - two seats with the same key
     - a seat that lies outside the artwork's viewBox
     - against artwork that still carries its seat marks: a seat with no mark, a mark with no seat, or a mark more than 1 map unit from its seat
   Warnings (reported, the check still passes):
     - a seat well outside the outline of its own section
     - two seats of one row drawn on top of each other
     - a row with no seats, or a reserved section with no rows

   Artwork shipped to buyers has its seat marks stripped (npm run map:strip), so the mark comparison only runs when the artwork still has them: the
   venue's source copy under backups/map-sources/<slug>/ is used when it exists. */
import fs from "node:fs";

const MARK = /<(rect|circle)\b[^>]*\bdata-seat-id="([^"]+)"[^>]*>/g;
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? Number(m[1]) : NaN; };

/** seat marks in an SVG text, by seat id: centre of each. Marks inside a transformed group are not read (reported as `transformed`). */
export function readMarks(svgText) {
  const marks = new Map(); let transformed = false;
  for (const m of svgText.matchAll(MARK)) {
    const tag = m[0];
    if (m[1] === "rect") { const x = attr(tag, "x"), y = attr(tag, "y"), w = attr(tag, "width"), h = attr(tag, "height"); if ([x, y, w, h].every(Number.isFinite)) marks.set(m[2], { x: x + w / 2, y: y + h / 2 }); }
    else { const x = attr(tag, "cx"), y = attr(tag, "cy"); if ([x, y].every(Number.isFinite)) marks.set(m[2], { x, y }); }
    if (/\stransform="/.test(tag)) transformed = true;
  }
  return { marks, transformed };
}

const inRing = (ring, x, y) => { let inside = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside; } return inside; };
const edgeDistance = (rings, x, y) => { let best = Infinity; for (const ring of rings) for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy, t = len ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len)) : 0; best = Math.min(best, Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy))); } return best; };

/** @returns {{errors:string[], warnings:string[], notes:string[], stats:object, outside:object[], misplaced:object[]}} */
export function auditMap(map, artText) {
  const errors = [], warnings = [], notes = [], outside = [], misplaced = [];
  const seatSize = Math.max(map.rendering?.seatWidth || 0, map.rendering?.seatHeight || 0) || 10;
  const sections = Object.values(map.sections || {});
  const keys = new Map(), all = [];
  let seats = 0;

  for (const s of sections) {
    const rowNames = new Map(), rings = s.boundary || [];
    const rows = Object.values(s.rows || {});
    if (s.type === "reserved" && !rows.length) warnings.push(`section ${s.name} has no rows`);
    for (const r of rows) {
      if (rowNames.has(r.rowNumber)) errors.push(`section ${s.name} has two rows named "${r.rowNumber}"`); else rowNames.set(r.rowNumber, r.id);
      if (!r.seats.length) warnings.push(`section ${s.name} row ${r.rowNumber} has no seats`);
      const numbers = new Map();
      for (const q of r.seats) {
        seats++; all.push({ q, s, r });
        if (numbers.has(q.number)) errors.push(`section ${s.name} row ${r.rowNumber}: seat number ${q.number} appears twice`); else numbers.set(q.number, q.id);
        if (keys.has(q.key)) errors.push(`seat key ${q.key} is used twice (sections ${keys.get(q.key)} and ${s.name})`); else keys.set(q.key, s.name);
      }
    }
  }

  // seats against their section's outline
  const looseBy = new Map();
  for (const { q, s, r } of all) {
    const rings = s.boundary || []; if (!rings.length) continue;
    if (rings.reduce((n, ring) => n + (inRing(ring, q.x, q.y) ? 1 : 0), 0) % 2 === 1) continue;
    const d = edgeDistance(rings, q.x, q.y);
    if (d > seatSize * 1.5) { outside.push({ section: s.name, row: r.rowNumber, number: q.number, x: q.x, y: q.y, distance: d }); looseBy.set(s.name, (looseBy.get(s.name) || 0) + 1); }
  }
  for (const [name, n] of looseBy) warnings.push(`section ${name}: ${n} seat(s) lie more than ${(seatSize * 1.5).toFixed(0)} map units outside its outline`);

  // seats drawn on top of each other (one row), found with a grid
  const cell = seatSize, grid = new Map();
  for (const { q, r, s } of all) { const k = Math.floor(q.x / cell) + "," + Math.floor(q.y / cell); (grid.get(k) || grid.set(k, []).get(k)).push({ q, r, s }); }
  const stacked = new Map();
  for (const items of grid.values()) for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const a = items[i], b = items[j]; if (a.r.id === b.r.id && Math.hypot(a.q.x - b.q.x, a.q.y - b.q.y) < seatSize * 0.4) stacked.set(a.s.name, (stacked.get(a.s.name) || 0) + 1); }
  for (const [name, n] of stacked) warnings.push(`section ${name}: ${n} pair(s) of seats in one row sit on top of each other`);

  // the artwork
  let marksChecked = false;
  if (artText) {
    const vb = (artText.match(/<svg\b[^>]*\sviewBox="([^"]+)"/) || [])[1]?.trim().split(/[\s,]+/).map(Number);
    if (vb?.length === 4 && vb.every(Number.isFinite)) {
      const [x0, y0, w, h] = vb; let out = 0;
      for (const { q } of all) if (q.x < x0 || q.y < y0 || q.x > x0 + w || q.y > y0 + h) out++;
      if (out) errors.push(`${out} seat(s) lie outside the artwork's viewBox (${vb.join(" ")}); the artwork and the seat map must share coordinates`);
    } else warnings.push("the artwork has no viewBox, so its coordinates cannot be compared with the seat map");
    const { marks, transformed } = readMarks(artText);
    if (!marks.size) notes.push("the artwork carries no seat marks (stripped), so seats were not compared with it");
    else {
      marksChecked = true;
      if (transformed) notes.push("some seat marks sit in a transformed group; their positions were not corrected for it");
      let missed = 0, off = 0, worst = 0; const byId = new Map(all.map(({ q, s, r }) => [q.id, { q, s, r }]));
      for (const { q, s, r } of all) { const m = marks.get(q.id); if (!m) { missed++; misplaced.push({ section: s.name, row: r.rowNumber, number: q.number, x: q.x, y: q.y, kind: "no mark" }); continue; } const d = Math.hypot(m.x - q.x, m.y - q.y); if (d > 1) { off++; worst = Math.max(worst, d); misplaced.push({ section: s.name, row: r.rowNumber, number: q.number, x: q.x, y: q.y, kind: `mark ${d.toFixed(1)} away` }); } }
      let unknown = 0; for (const [id, m] of marks) if (!byId.has(id)) { unknown++; misplaced.push({ section: "?", row: "?", number: "?", x: m.x, y: m.y, kind: "mark with no seat" }); }
      if (missed) errors.push(`${missed} seat(s) have no mark in the artwork`);
      if (unknown) errors.push(`${unknown} mark(s) in the artwork have no seat`);
      if (off) errors.push(`${off} seat(s) are more than 1 map unit from their mark in the artwork (worst ${worst.toFixed(1)})`);
    }
  }
  return { errors, warnings, notes, outside, misplaced, stats: { sections: sections.length, seats, marksChecked } };
}

export const readText = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null);
