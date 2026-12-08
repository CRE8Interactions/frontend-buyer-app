/* The extractor: a reference SVG becomes the venue's seat map (venue-map.json), once. After that the JSON is the source of truth, not the SVG.

     node scripts/maps/extract-venue.mjs <art.svg> <out.json> [--name "Venue name"] [--keep-ids <existing venue-map.json>]
         [--section-selector <css>] [--seat-selector <css>] [--row-selector <css>] [--landmark-selector <css>]
         [--ids names [--id-prefix <p>] [--id-sep - . : /]]

   It runs the player's own importer (runtime/svg-import.js) in headless Chrome, so the SVG is read exactly as the player would read it. Seats are found as
   - a shape with data-seat-id, data-role="seat" or a class like sec-101-row-A-seat-12, inside a section group (data-role="section", data-section, or a class sec-101);
   - rows are groups with data-role="row", data-row or a class sec-101-row-A; sections need one outline each (data-role="boundary", path.overlay, or a polygon/path in the group).
   Where the SVG already carries data-section-id / data-row-id / data-seat-id those are kept as they are, in whatever format (UUID, S-101-A-12, 88231: see isValidId in runtime/venue-state.js); anything else gets a new UUID, assigned here once and never
   derived again. If the structure is ambiguous the importer says so; pass a selector to settle it.

   --keep-ids  for an SVG that was redrawn: seats are matched to the existing map by section name, row and seat number, and keep their ids (so do their rows and
               sections, and the map's id). Seats the old map had that the new SVG does not are listed and the command refuses to write unless --allow-removed is given.
               Seat ids never change for a map that is on sale: inventory, orders and tickets are keyed by them.

   What comes out has no decks, elevations or 3D data: the importer reads none from an SVG. The 3D view gets its plain default until the venue's recipe is tuned. */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, readJson, withPlayerPage, playerRoot } from "./lib.mjs";

/** ids the SVG states that the player's id rule (venue-state.js isValidId) does not allow, by kind. The importer would swap each for a new random UUID without a
    word, cutting the seat off from whatever is keyed by its id. Ids in any other format (S-101-A-12, 88231) are fine and are kept as they are. */
export async function foreignIds(svgText) {
  const { isValidId } = await import(pathToFileURL(path.join(playerRoot, "runtime/venue-state.js")).href), found = new Map();
  for (const m of svgText.matchAll(/\sdata-(section|row|seat)-id="([^"]*)"/g)) if (!isValidId(m[2])) (found.get(m[1]) || found.set(m[1], []).get(m[1])).push(m[2]);
  return found;
}

export async function extractMap(svgText, options) {
  const result = await withPlayerPage((page) => page.evaluate(async ({ svgText, options }) => {
    const { parseSVG } = await import("/runtime/svg-import.js");
    try { const r = parseSVG(svgText, options); return { map: r.map, warnings: r.warnings }; } catch (e) { return { error: String(e.message || e) }; }
  }, { svgText, options }));
  if (result.error) throw new Error(result.error);
  return result;
}

/** Ids built from the names: section "101" -> 101, row "A" -> 101-A, seat 12 -> 101-A-12 (readable, and the same every time the same map is read).
    Pieces keep letters and digits; anything else in a name becomes "_" so the separator is never ambiguous. A prefix (--id-prefix) goes in front of all three,
    for when two venues' ids must differ (they need not: seat ids are unique within a map only). Everything that points at a section, row or seat id (keys,
    references, the 3D data) is rewritten with it. Only for a map that is not on sale: a seat's id never changes after that. */
export function nameIds(map, { prefix = "", sep = "-" } = {}) {
  if (!["-", ".", ":", "/"].includes(sep)) throw new Error('the id separator is one of - . : /');
  const piece = (v, what) => { const t = String(v).trim().replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, ""); if (!t) throw new Error(`${what} "${v}" has no letters or digits to build an id from`); return t; };
  const head = prefix ? piece(prefix, "the id prefix") + sep : "", idMap = new Map(), made = new Map(), clashes = [];
  const set = (oldId, newId, what) => { if (newId.length > 128) throw new Error(`the id for ${what} is longer than 128 characters`); if (made.has(newId)) clashes.push(`${what} and ${made.get(newId)} would both be "${newId}"`); else made.set(newId, what); idMap.set(oldId, newId); };
  for (const s of Object.values(map.sections)) {
    const sp = piece(s.name, "section name"), sid = head + sp; set(s.id, sid, `section ${s.name}`);
    for (const r of Object.values(s.rows)) { const rid = sid + sep + piece(r.rowNumber, "row name"); set(r.id, rid, `section ${s.name} row ${r.rowNumber}`); for (const q of r.seats) set(q.id, rid + sep + q.number, `section ${s.name} row ${r.rowNumber} seat ${q.number}`); }
  }
  if (clashes.length) throw new Error("names alone do not give every section, row and seat its own id:\n  " + clashes.slice(0, 8).join("\n  "));
  const walk = (v) => { if (typeof v === "string") return idMap.get(v) ?? v; if (Array.isArray(v)) return v.map(walk); if (v && typeof v === "object") { const o = {}; for (const [k, x] of Object.entries(v)) o[idMap.get(k) ?? k] = walk(x); return o; } return v; };
  return { map: walk(map), idMap };
}

/** the same renaming for the ids an SVG states in its data attributes */
export const renameSvgIds = (svgText, idMap) => svgText.replace(/(\sdata-(?:section|row|seat)-id=")([^"]*)(")/g, (m, a, id, c) => (idMap.has(id) ? a + idMap.get(id) + c : m));

/** give the new map the ids of an older one wherever a seat, row or section is the same one. A thing that already carries an id the old map has is that thing;
    otherwise it is matched by name (section: ignoring case, spaces and punctuation), row name and seat number. */
export function keepIds(map, old) {
  const norm = (n) => String(n).toLowerCase().replace(/[^a-z0-9]+/g, ""), report = { sections: 0, rows: 0, seats: 0, added: 0, removed: [] };
  const oldById = old.sections, oldByName = new Map(Object.values(old.sections).map((s) => [norm(s.name), s])), sections = {}, taken = new Set(), seen = new Set();
  const lookup = (s) => { const o = oldById[s.id] || oldByName.get(norm(s.name)); return o && !taken.has(o.id) ? o : null; };
  for (const s of Object.values(map.sections)) {
    const o = lookup(s); if (o) { taken.add(o.id); seen.add(o.id); report.sections++; }
    const sid = o ? o.id : s.id, oldRows = o ? Object.values(o.rows) : [], rowTaken = new Set(), rows = {};
    for (const r of Object.values(s.rows)) {
      const or = oldRows.find((x) => x.id === r.id && !rowTaken.has(x.id)) || oldRows.find((x) => x.rowNumber === r.rowNumber && !rowTaken.has(x.id));
      if (or) { rowTaken.add(or.id); report.rows++; }
      const rid = or ? or.id : r.id, oldSeats = new Map((or?.seats || []).map((q) => [q.number, q])), byId = new Map((or?.seats || []).map((q) => [q.id, q]));
      const seats = r.seats.map((q) => { const oq = byId.get(q.id) || oldSeats.get(q.number); if (oq && byId.has(oq.id)) { byId.delete(oq.id); oldSeats.delete(oq.number); report.seats++; return { ...q, id: oq.id, row: rid, key: oq.key || q.key }; } report.added++; return { ...q, row: rid }; });
      for (const oq of byId.values()) report.removed.push(`${s.name} row ${r.rowNumber} seat ${oq.number}`);
      rows[rid] = { ...r, id: rid, sectionId: sid, seats };
    }
    for (const or of oldRows) if (!rowTaken.has(or.id)) for (const oq of or.seats) report.removed.push(`${s.name} row ${or.rowNumber} seat ${oq.number}`);
    sections[sid] = { ...s, id: sid, rows };
  }
  for (const o of Object.values(old.sections)) if (!seen.has(o.id)) for (const r of Object.values(o.rows)) for (const q of r.seats) report.removed.push(`${o.name} row ${r.rowNumber} seat ${q.number}`);
  return { map: { ...map, id: old.id, sections }, report };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { positional, flags } = parseArgs(process.argv.slice(2), ["ids", "id-prefix", "id-sep", "name", "keep-ids", "section-selector", "seat-selector", "row-selector", "landmark-selector"]);
  const [svgFile, outFile] = positional;
  if (!svgFile || !outFile) { console.error('usage: node scripts/maps/extract-venue.mjs <art.svg> <out.json> [--name "Venue"] [--keep-ids old-map.json] [--section-selector css] [--seat-selector css] [--row-selector css]'); process.exit(1); }
  const options = { name: flags.name, sectionSelector: flags["section-selector"], seatSelector: flags["seat-selector"], rowSelector: flags["row-selector"], landmarkSelector: flags["landmark-selector"] };
  for (const k of Object.keys(options)) if (options[k] === undefined) delete options[k];
  try {
    const foreign = await foreignIds(fs.readFileSync(svgFile, "utf8"));
    if (foreign.size && !flags["new-ids"]) { for (const [kind, list] of foreign) console.error(`FAIL ${list.length} ${kind} id(s) in the SVG are not usable ids (for example "${list[0]}"): ids are 1 to 128 of letters, digits and _ . : ~ @ + / -. The importer would replace them with new random ids.`); console.error("Pass --new-ids to accept new ids for those, only if nothing is keyed by the old ones."); process.exit(1); }
    let { map, warnings } = await extractMap(fs.readFileSync(svgFile, "utf8"), options);
    if (flags["keep-ids"]) {
      const kept = keepIds(map, readJson(flags["keep-ids"])); map = kept.map; const r = kept.report;
      console.log(`kept ids: ${r.sections} section(s), ${r.rows} row(s), ${r.seats} seat(s); ${r.added} new seat(s); ${r.removed.length} seat(s) of the old map are not in the SVG`);
      if (r.removed.length && !flags["allow-removed"]) { console.error("FAIL these seats would disappear from a map that may be on sale:\n  " + r.removed.slice(0, 20).join("\n  ") + (r.removed.length > 20 ? `\n  … and ${r.removed.length - 20} more` : "") + "\nFix the SVG, or pass --allow-removed if they were never on sale."); process.exit(1); }
    }
    if (flags.ids) { if (flags.ids !== "names") throw new Error('--ids takes "names"'); if (flags["keep-ids"]) throw new Error("--ids names and --keep-ids cannot be used together: a redrawn venue keeps the ids it has"); map = nameIds(map, { prefix: flags["id-prefix"], sep: flags["id-sep"] || "-" }).map; }
    fs.writeFileSync(outFile, JSON.stringify(map));
    const seats = Object.values(map.sections).reduce((n, s) => n + Object.values(s.rows).reduce((m, r) => m + r.seats.length, 0), 0);
    warnings.slice(0, 15).forEach((w) => console.warn("warn " + w)); if (warnings.length > 15) console.warn(`warn … and ${warnings.length - 15} more`);
    console.log(`${outFile}: ${Object.keys(map.sections).length} sections, ${seats} seats, map id ${map.id}`);
  } catch (e) { console.error("FAIL " + e.message); process.exit(1); }
}
