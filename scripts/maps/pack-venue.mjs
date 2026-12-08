/* Packs a venue's seat map into the compact file the player runs (venue-map.pack.json), and proves the pack loses nothing but outline detail.

     node scripts/maps/pack-venue.mjs <slug>

   The full venue-map.json stays in the folder as the source you edit; buyers download only the pack. Re-run this after any change to the seat map,
   then seal: npm run map:seal <slug>. */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), slug = process.argv[2];
if (!slug || !/^[a-z0-9-]+$/.test(slug)) { console.error("usage: node scripts/maps/pack-venue.mjs <slug>"); process.exit(1); }
const { packMap, unpackMap } = await import(pathToFileURL(path.resolve(here, "../../public/maps-2d/apps/experience/runtime/map-pack.js")));
const dir = path.resolve(here, "../../public/maps-2d/apps/player/maps", slug), venueFile = path.join(dir, "venue.json"), venue = JSON.parse(fs.readFileSync(venueFile, "utf8"));
const sourceText = fs.readFileSync(path.join(dir, venue.files.map), "utf8"), raw = JSON.parse(sourceText), pack = packMap(raw), text = JSON.stringify(pack), back = unpackMap(JSON.parse(text));

// the proof: everything but outlines must come back exactly, and outlines must stay within a hair of the source
const problems = [], strip = (o) => { const c = {}; for (const [k, v] of Object.entries(o)) if (k !== "boundary" && k !== "pathString" && k !== "rows") c[k] = v; return c; };
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) problems.push(what); };
for (const k of Object.keys(raw)) if (k !== "sections" && k !== "shapes") eq(raw[k], back[k], `top-level "${k}"`);
eq(Object.keys(raw.sections), Object.keys(back.sections), "section ids and order"); eq(Object.keys(raw.shapes || {}), Object.keys(back.shapes), "shape ids and order");
let seats = 0, drift = 0;
const stray = (ring, packed) => { let worst = 0; for (const p of ring) { let best = Infinity; for (let i = 0; i < packed.length; i++) { const a = packed[i], b = packed[(i + 1) % packed.length], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t)); } worst = Math.max(worst, best); } return worst; };
for (const [id, s] of Object.entries(raw.sections)) { const t = back.sections[id]; eq(strip(s), strip(t), `section ${s.name}: fields`); eq(Object.keys(s.rows || {}), Object.keys(t.rows || {}), `section ${s.name}: rows`); eq(!!s.pathString, !!t.pathString, `section ${s.name}: path`);
  for (const [rid, r] of Object.entries(s.rows || {})) { eq(r, t.rows[rid], `section ${s.name} row ${r.rowNumber}: seats and fields`); seats += r.seats.length; }
  (s.boundary || []).forEach((ring, i) => { drift = Math.max(drift, stray(ring, t.boundary[i])); }); }
for (const [id, s] of Object.entries(raw.shapes || {})) { const t = back.shapes[id]; eq(strip(s), strip(t), `shape ${s.name}: fields`); eq((s.boundary || []).length, t.boundary.length, `shape ${s.name}: rings`); (s.boundary || []).forEach((ring, i) => { if (t.boundary[i]?.length > 1) drift = Math.max(drift, stray(ring, t.boundary[i])); }); }
if (drift > 0.6) problems.push(`an outline strays ${drift.toFixed(2)} map units from the source`);
if (problems.length) { console.error(`FAIL ${slug}: the pack does not reproduce the seat map:\n  ` + problems.slice(0, 12).join("\n  ")); process.exit(1); }

fs.writeFileSync(path.join(dir, "venue-map.pack.json"), text); venue.files.mapPack = "venue-map.pack.json"; fs.writeFileSync(venueFile, JSON.stringify(venue, null, 2) + "\n");
const kb = (b) => (b.length / 1024).toFixed(0), gz = (s) => zlib.gzipSync(Buffer.from(s), { level: 6 });
console.log(`${slug}: ${seats} seats, every field identical; outlines within ${drift.toFixed(2)} map units.`);
console.log(`  seat map ${kb(Buffer.from(sourceText))} KB (${kb(gz(sourceText))} KB compressed)  ->  pack ${kb(Buffer.from(text))} KB (${kb(gz(text))} KB compressed)`);
console.log(`Now seal: npm run map:seal ${slug}`);
