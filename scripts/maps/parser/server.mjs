/* The map parser as one page: node scripts/maps/parser/server.mjs  (npm run map:parser), then open http://localhost:3300
   Drop a venue SVG, check what was read, rename sections, give general admission sections a capacity, look at the result in the real map player, then save it as a venue.
   The artwork is baked to WebGL data on the way in (bake-art.mjs), so the saved venue has no SVG file: the player draws it from triangles.
   It uses the same code as `npm run map:new` (extract-venue.mjs, audit.mjs, new-venue.mjs), so a venue saved here is exactly what the command line would have made.
   Ids are always built from names (101, 101-A, 101-A-12): a seat has no id of its own.
   The preview is written as the venue "parser-preview" and removed again on the next preview, on save and when the server stops.
   shortcut: one person at a time (the parsed map is kept in memory, not per visitor). */
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mapsRoot, repoRoot, readJson, writeJson, slugOk } from "../lib.mjs";
import { extractMap, foreignIds, nameIds, renameSvgIds } from "../extract-venue.mjs";
import { auditMap } from "../audit.mjs";
import { applySeatInfo, restoreSeatInfo, seatAttributes } from "./seat-info.mjs";
import { updateMap } from "./update-venue.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), webRoot = path.join(repoRoot, "public/maps-2d"), PORT = Number(process.env.PORT) || 3300, PREVIEW = PORT === 3300 ? "parser-preview" : "parser-preview-" + PORT; // a second copy on another port keeps its own preview, so it never removes the first one's
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".txt": "text/plain" };
let session = null, lastMap = null;

const spaced = (name) => String(name).replace(/_+/g, " ").trim();
const countSeats = (s) => Object.values(s.rows).reduce((n, r) => n + r.seats.length, 0);
function removeVenue(slug) {
  const dir = path.join(mapsRoot, slug); if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  const src = path.join(repoRoot, "backups/map-sources", slug); if (fs.existsSync(src)) fs.rmSync(src, { recursive: true, force: true });
  const file = path.join(mapsRoot, "index.json"), index = readJson(file); if (index.venues?.[slug]) { delete index.venues[slug]; if (index.default === slug) index.default = Object.keys(index.venues)[0]; writeJson(file, index); }
}
removeVenue(PREVIEW); // a leftover from a stopped server
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { removeVenue(PREVIEW); process.exit(0); });

async function parse({ svg }) {
  if (!/<svg[\s>]/i.test(svg || "")) throw new Error("that does not look like an SVG file");
  const foreign = await foreignIds(svg), { map, warnings } = await extractMap(svg, {});
  session = { svg, raw: map, name: map.name || "" };
  const problems = [...warnings];
  if (foreign.size) problems.unshift("The SVG states ids the player cannot use (" + [...foreign].map(([k, l]) => `${l.length} ${k}`).join(", ") + "). They are replaced here, so its seat marks will not match the map and the check below may report that.");
  return { name: session.name, sections: Object.values(map.sections).map((s) => ({ id: s.id, name: spaced(s.name), type: s.type, rows: Object.keys(s.rows).length, seats: countSeats(s), firstRow: Object.values(s.rows)[0]?.rowNumber ?? null, firstSeat: Object.values(s.rows)[0]?.seats[0]?.number ?? null })), warnings: problems };
}

// the edited map with ids built from the names; edits: { sectionId: { name, standing, capacity } }
function build(edits = {}, venueName) {
  if (!session) throw new Error("parse an SVG first");
  const raw = structuredClone(session.raw), standingNeedsCapacity = [];
  for (const s of Object.values(raw.sections)) {
    s.name = spaced(s.name); // an underscore in a layer name stands for a space (ICE_LEVEL_CLUB is shown as ICE LEVEL CLUB); the id still comes out Ice_Level_Club
    const e = edits[s.id]; if (!e) continue;
    if (e.name && e.name.trim()) s.name = e.name.trim();
    if (e.standing) {
      if (Object.keys(s.rows).length) throw new Error(`${s.name} has seats, so it cannot be general admission`);
      if (!/^\d+$/.test(String(e.capacity ?? "").trim()) || Number(e.capacity) < 1) { standingNeedsCapacity.push(s.name); continue; }
      s.type = "general_admission"; s.gaConfig = { ...(s.gaConfig || {}), capacity: Number(e.capacity), renderStyle: "stepped_terraces", benches: false, caption: "Non Reserved Seating" };
    }
  }
  if (standingNeedsCapacity.length) throw new Error("General admission sections need a whole-number capacity: " + standingNeedsCapacity.join(", "));
  const { map, idMap } = nameIds(raw, {});
  return { map, svg: renameSvgIds(session.svg, idMap), name: (venueName || session.name || "New venue").trim() };
}

function writeVenue(slug, { map, svg, name }, force) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "map-parser-")), json = path.join(tmp, "venue-map.json"), art = path.join(tmp, "art.svg");
  fs.writeFileSync(json, JSON.stringify(map)); fs.writeFileSync(art, svg);
  try {
    const out = execFileSync(process.execPath, [path.join(here, "../new-venue.mjs"), slug, "--json", json, "--svg", art, "--name", name, "--bake", ...(force ? ["--force"] : [])], { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return out;
  } catch (e) { throw new Error(String(e.stderr || e.stdout || e.message).trim()); }
  finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// Seat info for a venue that already exists: accessibility, obstructed view and notes. Only the seats' attributes change: ids, positions and artwork are untouched,
// so nothing is re-drawn or re-baked. The map file is read again at every save (it may have been edited elsewhere since the page opened).
const venueFiles = (slug) => {
  if (!slugOk(slug) || slug === PREVIEW) throw new Error("unknown venue");
  const dir = path.join(mapsRoot, slug); if (!fs.existsSync(path.join(dir, "venue.json"))) throw new Error("unknown venue");
  const venue = readJson(path.join(dir, "venue.json")); return { dir, venue, mapFile: path.join(dir, venue.files.map) };
};
const historyFile = (slug) => path.join(here, "history", slug + ".jsonl");
const seatHistory = (slug) => { venueFiles(slug); try { return fs.readFileSync(historyFile(slug), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).reverse(); } catch { return []; } };
// writes the changed map, then packs and seals the venue; if either fails the venue is put back exactly as it was
function commit(slug, mapFile, before, map) {
  fs.writeFileSync(mapFile, JSON.stringify(map));
  try { for (const script of ["pack-venue.mjs", "seal-venue.mjs"]) execFileSync(process.execPath, [path.join(here, "..", script), slug], { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); }
  catch (e) { fs.writeFileSync(mapFile, before); try { execFileSync(process.execPath, [path.join(here, "../pack-venue.mjs"), slug], { cwd: repoRoot, stdio: "ignore" }); execFileSync(process.execPath, [path.join(here, "../seal-venue.mjs"), slug], { cwd: repoRoot, stdio: "ignore" }); } catch { /* reported below */ } throw new Error("the venue was put back as it was: " + String(e.stderr || e.stdout || e.message).trim()); }
}
// the baked section pictures (map:views) are keyed to the packed map, so any seat change makes them out of date
const viewsStale = (slug, venue) => fs.existsSync(path.join(webRoot, "views", slug, "index.json")) && Object.keys(venue.view3d || {}).length > 0;
function saveSeatInfo({ slug, seats, info }) {
  const { venue, mapFile } = venueFiles(slug), before = fs.readFileSync(mapFile, "utf8"), map = JSON.parse(before), ids = Array.isArray(seats) ? seats.map(String) : [];
  const was = seatAttributes(map, ids), changed = applySeatInfo(map, ids, info || {});
  if (changed) {
    commit(slug, mapFile, before, map);
    // every save that changed something is kept, with what each seat carried before it, so the Seat info page can list what was done and undo it all. It lives beside the parser, not in the venue folder: that one is sealed and shipped
    fs.mkdirSync(path.join(here, "history"), { recursive: true }); fs.appendFileSync(historyFile(slug), JSON.stringify({ at: new Date().toISOString(), seats: ids, info, changed, before: was }) + "\n");
  }
  return { changed, viewsStale: changed > 0 && viewsStale(slug, venue) };
}
// Reset: every seat in the history goes back to what it carried before its first recorded save, and the history starts again
function resetSeatInfo({ slug }) {
  const { venue, mapFile } = venueFiles(slug), before = fs.readFileSync(mapFile, "utf8"), map = JSON.parse(before), first = {};
  for (const h of seatHistory(slug).reverse()) for (const [id, a] of Object.entries(h.before || {})) if (!Object.hasOwn(first, id)) first[id] = a;
  const changed = restoreSeatInfo(map, first);
  if (changed) commit(slug, mapFile, before, map);
  fs.rmSync(historyFile(slug), { force: true });
  return { changed, viewsStale: changed > 0 && viewsStale(slug, venue) };
}

// Updating a saved venue from a re-drawn SVG. Its ids stay (update-venue.mjs), and so does everything the SVG does not carry: the settings in venue.json (team,
// colours, the 3D recipe), section overrides, seat info, and files made by hand (a logo). The old folder is moved to backups/map-venues first and put back if any step fails.
const saved = (slug) => slugOk(slug) && slug !== PREVIEW && fs.existsSync(path.join(mapsRoot, slug, "venue.json"));
function updateVenue(slug, built) {
  const { dir, venue, mapFile } = venueFiles(slug), { map, report } = updateMap(built.map, readJson(mapFile));
  const indexFile = path.join(mapsRoot, "index.json"), indexText = fs.readFileSync(indexFile, "utf8"), index = JSON.parse(indexText);
  const bak = path.join(repoRoot, "backups/map-venues", slug + "-" + new Date().toISOString().replace(/[:.]/g, "-"));
  fs.mkdirSync(path.dirname(bak), { recursive: true }); fs.renameSync(dir, bak);
  try {
    const without = structuredClone(index); delete without.venues[slug]; writeJson(indexFile, without); // new-venue.mjs writes only a venue that is not there
    const log = writeVenue(slug, { ...built, map }, false), made = readJson(path.join(dir, "venue.json"));
    for (const f of fs.readdirSync(bak)) if (f === "section-names.json" || (!fs.existsSync(path.join(dir, f)) && !f.endsWith(".svg") && f !== ".DS_Store")) fs.copyFileSync(path.join(bak, f), path.join(dir, f));
    writeJson(path.join(dir, "venue.json"), { ...venue, name: made.name, mapId: made.mapId, files: { ...Object.fromEntries(Object.entries(venue.files).filter(([, name]) => fs.existsSync(path.join(dir, name)))), ...made.files }, view2d: { ...made.view2d, ...venue.view2d }, view3d: venue.view3d ?? made.view3d });
    const now = readJson(indexFile); now.default = index.default; writeJson(indexFile, now);
    execFileSync(process.execPath, [path.join(here, "../seal-venue.mjs"), slug], { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return { log, report, backup: path.relative(repoRoot, bak), viewsStale: viewsStale(slug, venue) };
  } catch (e) { fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(bak, dir); fs.writeFileSync(indexFile, indexText); throw new Error("the venue was put back as it was: " + String(e.stderr || e.stdout || e.message).trim()); }
}

const send = (res, code, body, type = "application/json") => { res.writeHead(code, { "content-type": type, "cache-control": "no-store" }); res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
const readBody = (req) => new Promise((ok, no) => { const parts = []; let size = 0; req.on("data", (c) => { size += c.length; if (size > 80e6) { no(new Error("file too large")); req.destroy(); } else parts.push(c); }); req.on("end", () => ok(Buffer.concat(parts).toString("utf8"))); req.on("error", no); });

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (req.method === "POST" && url.pathname === "/api/parse") return send(res, 200, await parse(JSON.parse(await readBody(req))));
    if (req.method === "POST" && url.pathname === "/api/preview") {
      const { edits, name } = JSON.parse(await readBody(req)), built = build(edits, name);
      removeVenue(PREVIEW); writeVenue(PREVIEW, built, true); lastMap = built.map;
      const seats = Object.values(built.map.sections).reduce((n, s) => n + countSeats(s), 0), audit = auditMap(built.map, built.svg);
      return send(res, 200, { url: `/apps/experience/index.html?venue=${PREVIEW}&t=${Date.now()}`, seats, errors: audit.errors, warnings: audit.warnings, example: Object.values(Object.values(Object.values(built.map.sections).find((s) => Object.keys(s.rows).length).rows)[0].seats)[0]?.id });
    }
    // what Save would do with this folder name: make a new venue, or update a saved one (and then what would change)
    if (req.method === "POST" && url.pathname === "/api/save-check") {
      const { edits, name, slug } = JSON.parse(await readBody(req)); if (!saved(slug)) return send(res, 200, { exists: false });
      const { venue, mapFile } = venueFiles(slug); return send(res, 200, { exists: true, name: venue.name, has3d: Object.keys(venue.view3d || {}).length > 0, report: updateMap(build(edits, name).map, readJson(mapFile)).report });
    }
    if (req.method === "POST" && url.pathname === "/api/save") {
      const { edits, name, slug, update } = JSON.parse(await readBody(req));
      if (!slugOk(slug)) throw new Error("the folder name is lower-case words joined by hyphens, for example meridian-centre");
      if (slug === PREVIEW) throw new Error("choose another name");
      const built = build(edits, name), exists = saved(slug);
      if (exists && !update) throw new Error(`${slug} is already a saved venue`);
      removeVenue(PREVIEW); const done = exists ? updateVenue(slug, built) : { log: writeVenue(slug, built, false) }; lastMap = built.map;
      return send(res, 200, { slug, updated: exists, ...done, open: `/apps/experience/index.html?venue=${slug}` });
    }
    if (url.pathname === "/api/map.json") return lastMap ? (res.writeHead(200, { "content-type": "application/json", "content-disposition": 'attachment; filename="venue-map.json"' }), res.end(JSON.stringify(lastMap))) : send(res, 404, { error: "nothing built yet" });
    if (url.pathname === "/api/venues") return send(res, 200, { venues: Object.entries(readJson(path.join(mapsRoot, "index.json")).venues || {}).filter(([slug]) => slug !== PREVIEW).map(([slug, v]) => ({ slug, name: v?.name || slug })) });
    if (url.pathname === "/api/seat-history") return send(res, 200, { history: seatHistory(url.searchParams.get("slug")) });
    if (req.method === "POST" && url.pathname === "/api/seat-reset") return send(res, 200, resetSeatInfo(JSON.parse(await readBody(req))));
    if (req.method === "POST" && url.pathname === "/api/seat-info") return send(res, 200, saveSeatInfo(JSON.parse(await readBody(req))));
    if (url.pathname === "/host.js") return send(res, 200, fs.readFileSync(path.join(here, "host.js")), "text/javascript");
    if (url.pathname === "/seats") return send(res, 200, fs.readFileSync(path.join(here, "seats.html")), "text/html");
    if (url.pathname === "/parser.css") return send(res, 200, fs.readFileSync(path.join(here, "index.html"), "utf8").match(/<style>([\s\S]*?)<\/style>/)[1], "text/css"); // one look for both pages
    if (url.pathname === "/" || url.pathname === "/parser") return send(res, 200, fs.readFileSync(path.join(here, "index.html")), "text/html");
    // everything else is the map player's own files, so the preview runs the real player
    const file = path.normalize(path.join(webRoot, decodeURIComponent(url.pathname)));
    if (!file.startsWith(webRoot) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, "not found", "text/plain");
    return send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] || "application/octet-stream");
  } catch (e) { return send(res, 400, { error: String(e.message || e) }); }
}).listen(PORT, "127.0.0.1", () => console.log(`Map parser: http://localhost:${PORT}`));
