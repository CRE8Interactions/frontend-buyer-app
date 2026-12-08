/* The stripped art build step: the SVG shipped to buyers is art only.

     node scripts/maps/strip-art.mjs <slug> [--row-paths]

   An SVG exported from the editor carries a rectangle for every seat (5,150 of them, most of the file in Meridian Centre's case), with ids that tie it to
   inventory. The player never draws them: it removes them on load and draws its own seats from the seat map. This takes them out of the file buyers download,
   along with the second copy of each seat the art draws as a plain path, the white shape drawn under each row (class sec-101-row-A-path), the row groups they leave empty, and the seat and row ids.
   --row-paths takes out only the row shapes and leaves the rest (the seat marks too) as it is. Everything else stays (section groups and their ids, outlines, labels, the playing
   surface, the logo), because the player finds a section's artwork by those.

   The untouched original is kept at backups/map-sources/<slug>/<artwork file>, outside the served folder. It is never overwritten, and it is what the
   overlay check (npm run map:check, npm run map:overlay) compares the seat map against. Re-seal afterwards: npm run map:seal <slug>. */
import fs from "node:fs";
import path from "node:path";
import { mapsRoot, sourcesRoot, readJson, slugOk } from "./lib.mjs";

const SEAT = /[ \t]*<(rect|circle)\b[^>]*\sdata-seat-id="[^"]*"[^>]*?(?:\/>|>\s*<\/\1>)[ \t]*\r?\n?/g;
// the same seat drawn a second time, as a path or shape that only carries the seat's class (sec-103-row-B-seat-9). The player reads any such shape as part of a
// seat layer, and refuses art whose layer is only partly there, so they go too.
const SEAT_CLASS = /[ \t]*<(rect|circle|path|ellipse|polygon)\b[^>]*\sclass="[^"]*\bsec-[^"\s]+-row-[^"\s]+-seat-\d+\b[^"]*"[^>]*?(?:\/>|>\s*<\/\1>)[ \t]*\r?\n?/g;
// the shape the editor draws under each row (class sec-101-row-A-path): a white strip behind the seats. The player draws its own seats and has no use for it, so it goes too.
const ROW_PATH = /[ \t]*<path\b[^>]*\sclass="[^"]*\bsec-[^"\s]+-row-[^"\s]+-path\b[^"]*"[^>]*?(?:\/>|>\s*<\/path>)[ \t]*\r?\n?/g;
const EMPTY_ROW = /[ \t]*<g\b(?=[^>]*(?:\sdata-row-id=|\sclass="(?:rows|[^"]*-row-[^"]*)"))[^>]*>\s*<\/g>[ \t]*\r?\n?/g;

/** `rowPathsOnly` takes out the row shapes and leaves everything else (the seat marks too) as it is */
export function stripArt(text, { rowPathsOnly = false } = {}) {
  let out = text.replace(ROW_PATH, ""), before;
  if (rowPathsOnly) return out;
  out = out.replace(SEAT, "").replace(SEAT_CLASS, "");
  do { before = out; out = out.replace(EMPTY_ROW, ""); } while (out !== before);
  out = out.replace(/\sdata-(?:row|seat)-id="[^"]*"/g, "");
  return out;
}

export function stripVenue(slug, log = console.log, { rowPathsOnly = false } = {}) {
  const dir = path.join(mapsRoot, slug), venue = readJson(path.join(dir, "venue.json"));
  if (!venue.files.artwork) { log(`${slug}: no artwork file; nothing to strip`); return false; }
  const file = path.join(dir, venue.files.artwork), text = fs.readFileSync(file, "utf8");
  const source = path.join(sourcesRoot, slug, venue.files.artwork);
  const hasRowPaths = new RegExp(ROW_PATH.source).test(text), hasSeats = /\sdata-seat-id="/.test(text);
  if (!(rowPathsOnly ? hasRowPaths : hasRowPaths || hasSeats)) { log(`${slug}: the artwork has no ${rowPathsOnly ? "row paths" : "seat marks or row paths"}; nothing to strip`); return false; }
  if (!fs.existsSync(source)) { fs.mkdirSync(path.dirname(source), { recursive: true }); fs.writeFileSync(source, text); }
  const out = stripArt(text, { rowPathsOnly });
  if (!rowPathsOnly && /\sdata-(?:seat|row)-id=|-row-[^"\s]+-seat-\d+/.test(out.replace(/<g\b[^>]*>/g, ""))) throw new Error("seat marks remain after stripping");
  fs.writeFileSync(file, out);
  log(`${slug}: artwork ${(text.length / 1024).toFixed(0)} KB -> ${(out.length / 1024).toFixed(0)} KB (${(100 - (out.length / text.length) * 100).toFixed(0)}% smaller); original kept at ${path.relative(process.cwd(), source)}`);
  return true;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const slug = process.argv[2], rowPathsOnly = process.argv.includes("--row-paths");
  if (!slugOk(slug)) { console.error("usage: node scripts/maps/strip-art.mjs <slug> [--row-paths]"); process.exit(1); }
  try { if (stripVenue(slug, console.log, { rowPathsOnly })) console.log(`Now seal: npm run map:seal ${slug}`); } catch (e) { console.error("FAIL " + e.message); process.exit(1); }
}
