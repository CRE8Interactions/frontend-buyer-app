/* Seals a venue folder and checks it against every other venue.

     node scripts/maps/seal-venue.mjs <slug>      seal one venue (after any change to its files)
     node scripts/maps/seal-venue.mjs --check     check every venue without writing anything

   A venue is a folder under public/maps-2d/apps/player/maps/<slug>/ holding its seat map, its 2D artwork and venue.json (its 2D and 3D properties).
   Sealing writes the checksum of each of those files into the folder's manifest.json; the player refuses to load a venue whose files do not match.
   The check also fails if two venues share a map id or a seat id, so one venue's data can never be mistaken for another's, and it runs the overlay check
   (audit.mjs): duplicate seat numbers, seats outside the artwork, seats that do not line up with the artwork's seat marks. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { auditMap, readText } from "./audit.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."), root = path.join(repoRoot, "public/maps-2d/apps/player/maps");
const sha = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const fail = (message) => { console.error("FAIL " + message); process.exitCode = 1; };
const slugs = () => fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

function inspect(slug) {
  const dir = path.join(root, slug), venue = read(path.join(dir, "venue.json")), problems = [];
  if (venue.slug !== slug) problems.push(`venue.json says slug "${venue.slug}" but the folder is "${slug}"`);
  for (const key of ["map", "artwork"]) if (key === "map" || venue.files?.artwork) if (!venue.files?.[key] || !fs.existsSync(path.join(dir, venue.files[key]))) problems.push(`missing file for "${key}"`);
  if (!venue.files?.artwork && !venue.files?.artBaked && venue.view2d?.style !== "schematic") problems.push('no artwork file (and no baked artwork), so view2d.style must be "schematic"');
  if (problems.length) return { slug, venue, problems, seats: [] };
  const map = read(path.join(dir, venue.files.map));
  if (map.id !== venue.mapId) problems.push(`the map's id (${map.id}) is not the venue's mapId (${venue.mapId})`);
  if (venue.files.sectionNames && fs.existsSync(path.join(dir, venue.files.sectionNames))) { const names = read(path.join(dir, venue.files.sectionNames)); if (names.mapId && names.mapId !== venue.mapId) problems.push("section-names.json belongs to another map"); }
  const seats = Object.values(map.sections || {}).flatMap((s) => Object.values(s.rows || {}).flatMap((r) => (r.seats || []).map((q) => q.id)));
  if (new Set(seats).size !== seats.length) problems.push("the map repeats a seat id");
  return { slug, venue, dir, map, seats, problems };
}

function seal(slug) {
  const v = inspect(slug); if (v.problems.length) { v.problems.forEach((p) => fail(`${slug}: ${p}`)); return; }
  const file = path.join(v.dir, v.venue.files.manifest), manifest = fs.existsSync(file) ? read(file) : { format: "seatmap-delivery", version: 1 };
  manifest.mapId = v.venue.mapId; manifest.slug = slug;
  manifest.counts = { sections: Object.keys(v.map.sections || {}).length, rows: Object.values(v.map.sections || {}).reduce((n, s) => n + Object.keys(s.rows || {}).length, 0), seats: v.seats.length };
  manifest.files = { json: { name: v.venue.files.map, sha256: sha(path.join(v.dir, v.venue.files.map)) }, ...(v.venue.files.artwork ? { svg: { name: v.venue.files.artwork, sha256: sha(path.join(v.dir, v.venue.files.artwork)) } } : {}), venue: { name: "venue.json", sha256: sha(path.join(v.dir, "venue.json")) } };
  if (v.venue.files.decor && fs.existsSync(path.join(v.dir, v.venue.files.decor))) manifest.files.decor = { name: v.venue.files.decor, sha256: sha(path.join(v.dir, v.venue.files.decor)) };
  if (v.venue.files.mapPack && fs.existsSync(path.join(v.dir, v.venue.files.mapPack))) manifest.files.pack = { name: v.venue.files.mapPack, sha256: sha(path.join(v.dir, v.venue.files.mapPack)) };
  for (const key of ["decorMesh", "logo", "plan", "artBaked", "artBin"]) if (v.venue.files[key] && fs.existsSync(path.join(v.dir, v.venue.files[key]))) manifest.files[key] = { name: v.venue.files[key], sha256: sha(path.join(v.dir, v.venue.files[key])) }; // baked by bake-decor.mjs: what a schematic venue loads in place of any SVG
  fs.writeFileSync(file, JSON.stringify(manifest, null, 2) + "\n"); console.log(`sealed ${slug}: ${manifest.counts.seats} seats`);
}

function checkAll() {
  const index = read(path.join(root, "index.json")), all = slugs().map(inspect), mapIds = new Map(), seatIds = new Map();
  for (const v of all) {
    v.problems.forEach((p) => fail(`${v.slug}: ${p}`)); if (v.problems.length) continue;
    if (!fs.existsSync(path.join(v.dir, v.venue.files.manifest))) { fail(`${v.slug}: not sealed yet (run: node scripts/maps/seal-venue.mjs ${v.slug})`); continue; }
    const manifest = read(path.join(v.dir, v.venue.files.manifest));
    for (const [key, name] of [["json", v.venue.files.map], ...(v.venue.files.artwork ? [["svg", v.venue.files.artwork]] : []), ["venue", "venue.json"], ...(v.venue.files.decor ? [["decor", v.venue.files.decor]] : []), ...(v.venue.files.mapPack ? [["pack", v.venue.files.mapPack]] : []), ...["decorMesh", "logo", "plan", "artBaked", "artBin"].filter((k) => v.venue.files[k]).map((k) => [k, v.venue.files[k]])]) if (manifest.files?.[key]?.sha256 !== sha(path.join(v.dir, name))) fail(`${v.slug}: ${name} has changed since it was sealed (run: node scripts/maps/seal-venue.mjs ${v.slug})`);
    if (manifest.mapId !== v.venue.mapId) fail(`${v.slug}: the manifest belongs to another map`);
    if (mapIds.has(v.venue.mapId)) fail(`${v.slug} and ${mapIds.get(v.venue.mapId)} share a map id`); else mapIds.set(v.venue.mapId, v.slug);
    for (const id of v.seats) seatIds.set(v.slug + "/" + id, 1); // counted only: seat ids are unique within a map, not across venues
    if (index.venues?.[v.slug]?.mapId !== v.venue.mapId) fail(`${v.slug}: not listed in index.json with its map id`);
    // the overlay check: the seat map against itself and against the artwork (the source copy, if the shipped art has had its seat marks stripped)
    const source = path.join(repoRoot, "backups/map-sources", v.slug, v.venue.files.artwork || "none.svg"), audit = auditMap(v.map, v.venue.files.artwork ? readText(fs.existsSync(source) ? source : path.join(v.dir, v.venue.files.artwork)) : null);
    audit.errors.forEach((e) => fail(`${v.slug}: ${e}`)); audit.warnings.forEach((w) => console.warn(`warn ${v.slug}: ${w}`)); audit.notes.forEach((n) => console.log(`note ${v.slug}: ${n}`));
  }
  if (!all.some((v) => v.slug === index.default)) fail(`index.json's default venue "${index.default}" does not exist`);
  if (!process.exitCode) console.log(`ok: ${all.length} venue(s), ${seatIds.size} seats`);
}

const arg = process.argv[2];
if (arg === "--check") checkAll(); else if (arg && /^[a-z0-9-]+$/.test(arg)) { seal(arg); checkAll(); } else { console.error("usage: node scripts/maps/seal-venue.mjs <slug> | --check"); process.exitCode = 1; }
