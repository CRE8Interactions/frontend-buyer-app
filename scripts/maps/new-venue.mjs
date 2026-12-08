/* Starts a new venue from a file you drop in: makes the folder, reads the seat map, writes a starter venue.json, lists it in index.json, then strips the
   artwork, packs, seals and checks.

     node scripts/maps/new-venue.mjs <slug> --svg <art.svg> [--name "Venue"] [--team "Team"] [--currency CAD] [--locale en-CA] [--style artwork|schematic] [--default]
         [--ids names [--id-prefix <p>] [--id-sep - . : /]] [--section-selector <css>] [--seat-selector <css>] [--row-selector <css>] [--no-strip] [--force]
     node scripts/maps/new-venue.mjs <slug> --json <venue-map.json> --svg <art.svg> [same options]

   --svg alone     the seat map is extracted from the SVG (extract-venue.mjs). The map gets a new id and any seat or row without a UUID in the SVG gets one now.
   --json + --svg  the seat map is a version 3 map from the editor or the API; its ids are kept as they are, and the SVG is the artwork that goes with it.
   --json alone    no artwork at all: the venue's 2D map is the schematic one, drawn from the seat map (view2d.style "schematic"). No overlay comparison with art is possible,
                   and the 3D view has no team logo until the venue keeps one (npm run map:decor needs artwork; add a venue-decor.svg by hand).
   --ids names     give every section, row and seat an id built from its names (101, 101-A, 101-A-12) instead of the ids in the file. --id-prefix <p> goes in front of
                   each (use one whenever another venue might share the names), --id-sep picks the separator. Only for a map that is not on sale.
   The slug is lower-case words joined by hyphens, for example meridian-centre. Nothing is written until the seat map has been read and the overlay check has
   passed (--force writes anyway, with the problems listed). An existing venue is never touched: use extract-venue.mjs --keep-ids to redraw one. */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mapsRoot, playerRoot, readJson, writeJson, parseArgs, slugOk } from "./lib.mjs";
import { auditMap } from "./audit.mjs";
import { extractMap, foreignIds, nameIds, renameSvgIds } from "./extract-venue.mjs";
import { stripVenue } from "./strip-art.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const { positional, flags } = parseArgs(process.argv.slice(2), ["svg", "json", "ids", "id-prefix", "id-sep", "name", "team", "currency", "locale", "style", "section-selector", "seat-selector", "row-selector"]);
const slug = positional[0], die = (m) => { console.error("FAIL " + m); process.exit(1); };
if (!slugOk(slug) || !(flags.svg || flags.json)) die('usage: node scripts/maps/new-venue.mjs <slug> --svg <art.svg> | --json <venue-map.json> [--svg <art.svg>] [--name "Venue"] [--team "Team"] [--currency CAD] [--locale en-CA] [--style artwork|schematic] [--default] [--no-strip] [--force]\n  slug: lower-case words joined by hyphens, e.g. meridian-centre');
if (flags.style && !["artwork", "schematic"].includes(flags.style)) die("--style is artwork or schematic");
const dir = path.join(mapsRoot, slug), indexFile = path.join(mapsRoot, "index.json"), index = readJson(indexFile);
if (fs.existsSync(dir) || index.venues?.[slug]) die(`${slug} already exists. A venue that exists is never overwritten; to redraw it use extract-venue.mjs --keep-ids.`);
if (flags.svg && !fs.existsSync(flags.svg)) die(`no such file: ${flags.svg}`);
if (flags.json && !fs.existsSync(flags.json)) die(`no such file: ${flags.json}`);
if (flags.style === "artwork" && !flags.svg) die("--style artwork needs --svg");
const svgText0 = flags.svg ? fs.readFileSync(flags.svg, "utf8") : null;

let map, warnings = [];
try {
  if (flags.json) {
    map = readJson(flags.json);
    const { validateVenueMap } = await import(pathToFileURL(path.join(playerRoot, "runtime/venue-state.js")));
    validateVenueMap(map);
  } else {
    const options = { name: flags.name, sectionSelector: flags["section-selector"], seatSelector: flags["seat-selector"], rowSelector: flags["row-selector"] };
    for (const k of Object.keys(options)) if (options[k] === undefined) delete options[k];
    const foreign = await foreignIds(svgText0);
    if (foreign.size && !flags["new-ids"]) { const list = [...foreign].map(([k, l]) => `${l.length} ${k} id(s), e.g. "${l[0]}"`).join("; "); die(`the SVG states ids the player cannot use (${list}); ids are 1 to 128 of letters, digits and _ . : ~ @ + / -. The importer would replace them with new random ids. Pass --new-ids only if nothing is keyed by the old ones.`); }
    ({ map, warnings } = await extractMap(svgText0, options));
  }
} catch (e) { die("could not read the seat map: " + e.message); }
let svgText = svgText0;
if (flags.ids) {
  if (flags.ids !== "names") die('--ids takes "names" (ids built from section, row and seat names, like 101-A-12)');
  try { const r = nameIds(map, { prefix: flags["id-prefix"], sep: flags["id-sep"] || "-" }); map = r.map; if (svgText) svgText = renameSvgIds(svgText, r.idMap); const q = Object.values(map.sections)[0]; const row = Object.values(q.rows)[0]; console.log(`ids from names: section ${q.id}, row ${row.id}, seat ${row.seats[0]?.id}`); } catch (e) { die(e.message); }
}
// seat ids are unique within a map only (the map validator sees to that): every map stands alone, so two venues, or two configurations of one building, may use the same ids
for (const v of Object.values(index.venues || {})) if (v.mapId === map.id) die(`the map's id ${map.id} already belongs to venue "${v.name}"`);

const audit = auditMap(map, svgText), seats = audit.stats.seats;
warnings.slice(0, 10).forEach((w) => console.warn("warn " + w)); audit.warnings.forEach((w) => console.warn("warn " + w)); audit.notes.forEach((n) => console.log("note " + n));
if (audit.errors.length) { audit.errors.forEach((e) => console.error("ERROR " + e)); if (!flags.force) die("the overlay check found problems, so nothing was written. Fix the SVG (or the JSON), or pass --force."); }
if (!seats) die("the map has no seats");

const name = flags.name || map.name || slug;
const venue = { format: "seatmap-venue", version: 1, slug, mapId: map.id, name, ...(flags.team ? { team: flags.team } : {}), files: { map: "venue-map.json", ...(svgText ? { artwork: "venue-map.svg" } : {}), sectionNames: "section-names.json", manifest: "manifest.json" },
  view2d: { currency: flags.currency || "CAD", ...(flags.locale ? { locale: flags.locale } : {}), ...(flags.style || !svgText ? { style: flags.style || "schematic" } : {}) }, view3d: {} };
fs.mkdirSync(dir);
fs.writeFileSync(path.join(dir, "venue-map.json"), JSON.stringify(map));
if (svgText) fs.writeFileSync(path.join(dir, "venue-map.svg"), svgText);
writeJson(path.join(dir, "section-names.json"), { mapId: map.id, names: {}, killed: {}, ga: {} });
writeJson(path.join(dir, "venue.json"), venue);
index.venues = { ...(index.venues || {}), [slug]: { mapId: map.id, name } }; if (flags.default || !index.default) index.default = slug; writeJson(indexFile, index);
console.log(`${slug}: ${Object.keys(map.sections).length} sections, ${seats} seats written to ${path.relative(process.cwd(), dir)}`);

const run = (script, ...args) => execFileSync(process.execPath, [path.join(here, script), ...args], { stdio: "inherit" });
try {
  if (svgText && !flags["no-strip"]) stripVenue(slug);
  if (svgText && flags.bake) run("bake-art.mjs", slug); // the artwork as WebGL data, no SVG left in the venue (bake-art.mjs)
  run("pack-venue.mjs", slug);
  run("seal-venue.mjs", slug);
} catch { die(`the folder ${slug} was written but a later step failed; fix it and run pack, seal and check by hand`); }
console.log(`\nDone. Open it: apps/experience/index.html?venue=${slug}`);
console.log("Next, by hand: venue.json (team, theme colours, section label pins) and the 3D recipe (view3d). Seal again after any edit: npm run map:seal " + slug);
