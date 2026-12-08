/* Writes the files a venue needs at run time, and nothing else, into a folder to hand over (to developers, to a database):

     node scripts/maps/export-venue.mjs <slug> [out dir]        default: exports/maps/<slug>/

   Only for a venue whose 2D map is the schematic one with its artwork parts baked (npm run map:bake <slug>): such a venue loads no SVG at all.
   Left out on purpose: the SVG artwork and venue-decor.svg (source files, needed again only to re-bake) and the full venue-map.json (the player loads the pack).
   The exported venue.json no longer names the SVG files, and the exported manifest.json is sealed for exactly the files in the folder, so the folder can
   replace the venue's folder under apps/player/maps/ as it is. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { mapsRoot, repoRoot, readJson, writeJson, slugOk } from "./lib.mjs";

const [slug, outArg] = process.argv.slice(2); if (!slugOk(slug)) { console.error("usage: node scripts/maps/export-venue.mjs <slug> [out dir]"); process.exit(1); }
const dir = path.join(mapsRoot, slug), venue = readJson(path.join(dir, "venue.json")), out = path.resolve(outArg || path.join(repoRoot, "exports/maps", slug));
const stop = (why) => { console.error(`${slug}: ${why}`); process.exit(1); };
if (venue.view2d?.style !== "schematic") stop('its 2D map is its own SVG artwork (view2d.style is not "schematic"), which the player still reads as SVG. Nothing was exported.');
if (!venue.files.mapPack || !fs.existsSync(path.join(dir, venue.files.mapPack))) stop("it has no packed seat map (npm run map:pack).");
if (venue.files.decor && !venue.files.decorMesh) stop("it keeps artwork parts in venue-decor.svg that are not baked yet (npm run map:bake).");

const sha = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"), sealed = readJson(path.join(dir, venue.files.manifest));
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const { artwork, decor, ...files } = venue.files, slim = { ...venue, files }; // the SVG files are not named any more
writeJson(path.join(out, "venue.json"), slim);
const manifest = { format: sealed.format || "seatmap-delivery", version: sealed.version || 1, mapId: venue.mapId, slug, counts: sealed.counts, files: { venue: { name: "venue.json", sha256: sha(path.join(out, "venue.json")) } } }, copied = ["venue.json"];
for (const [key, name] of [["pack", files.mapPack], ["decorMesh", files.decorMesh], ["logo", files.logo], ["plan", files.plan], ["sectionNames", files.sectionNames]]) {
  if (!name || !fs.existsSync(path.join(dir, name))) continue;
  fs.copyFileSync(path.join(dir, name), path.join(out, name)); copied.push(name); if (key !== "sectionNames") manifest.files[key] = { name, sha256: sha(path.join(out, name)) };
}
writeJson(path.join(out, files.manifest), manifest); copied.push(files.manifest);
const left = fs.readdirSync(out).filter((f) => /\.svg$/i.test(f)); if (left.length) stop(`an SVG ended up in the export (${left.join(", ")}).`);
console.log(`${slug}: exported to ${out}`); for (const f of copied) console.log(`  ${f.padEnd(24)} ${(fs.statSync(path.join(out, f)).size / 1024).toFixed(0)} KB`);
