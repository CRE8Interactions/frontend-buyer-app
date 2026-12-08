/* Bakes a venue's 2D artwork into plain WebGL data, so the player needs no SVG at all.

     node scripts/maps/bake-art.mjs <slug> [--keep-svg]

   It opens the venue's seat map and artwork in the player's own code (headless Chrome, the same steps the player takes at load), lets the player tessellate the
   artwork and the section covers exactly as it would for a buyer, and writes what came out: venue-art.json (the presentation, the words, where each section's
   triangles are) and venue-art.bin (positions and colours; read by runtime/art-bake.js). Then the venue's files.artwork is dropped and the SVG file is removed
   (--keep-svg keeps it): the original stays in backups/map-sources/<slug>, so a bake can be redone from it.
   Light and dark colours are both stored, so the theme switch needs nothing computed. Seal afterwards (npm run map:seal <slug>); new-venue.mjs --bake does both. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mapsRoot, readJson, writeJson, withPlayerPage, parseArgs } from "./lib.mjs";

const b64 = (u8) => Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength).toString("base64");

/** { json, bin } for a map (text) and its artwork (text); view2d is the venue's view2d block (artLabels live there) */
export async function bakeArt(mapText, svgText, view2d = {}) {
  const r = await withPlayerPage((page) => page.evaluate(async ({ mapText, svgText, view2d }) => {
    const importMap = document.createElement("script"); importMap.type = "importmap"; importMap.textContent = JSON.stringify({ imports: { three: "/runtime/vendor/three.module.min.js" } }); document.head.append(importMap);
    window.maps2d = { venue: { artBaked: null, view2d } };
    const THREE = await import("three"), { prepareMapRevision } = await import("/runtime/map-cache.js"), { normalizeMap } = await import("/runtime/model.js"), { createFlatArtwork } = await import("/runtime/flat-artwork.js"), { createArtLabels } = await import("/runtime/art-labels.js");
    const before = new Map(normalizeMap(JSON.parse(mapText)).seats.map((s) => [s.id, [!!s.da, !!s.accessible]]));
    const rev = await prepareMapRevision(mapText, svgText, { seatSource: "auto" }), map = rev.map, p = rev.presentation;
    // the loader's own step (buyer-map-loader.js): the player's badges replace every section's authored lettering, so only each section's cover stays in its identifier
    for (const s of map.sections) for (const group of rev.info.root.querySelectorAll(`[data-section-id="${CSS.escape(s.id)}"]`)) {
      if (group.hasAttribute("data-seat-id")) continue;
      const identifier = group.matches("g.identifier") ? group : group.querySelector("g.identifier"); if (!identifier) continue;
      const cover = identifier.querySelector("[data-admin-section-cover]") || identifier.querySelector("path");
      for (const child of [...identifier.children]) if (child !== cover) child.remove();
    }
    const rootAttrs = Object.fromEntries([...rev.info.root.attributes].map((a) => [a.name, a.value]));
    const al = p.coordinateAlignment || { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, transform = `matrix(${al.a} ${al.b} ${al.c} ${al.d} ${al.e} ${al.f})`, scene = new THREE.Scene(), world = (x, y) => new THREE.Vector3(x, 0, y), nothing = () => {};
    const width = Number(map.raw?.rendering?.seatWidth) || 10;
    // the player's own order: the artwork, then the words taken out of it, then the rest baked to one mesh. Scale 1 and no offset keep every position in the map's units.
    const art = await createFlatArtwork({ root: rev.info.root, map, presentation: p, scene, scale: 1, cx: 0, cy: 0, seatWidth: width, invalidate: nothing, cacheRevision: "bake" });
    if (!art) throw new Error("the artwork has nothing to bake");
    const words = view2d.artLabels?.length ? createArtLabels({ root: art.element, labels: view2d.artLabels, alignment: transform, world, scale: 1, scene, invalidate: nothing }) : null;
    art.bakeStatic(false);
    const snap = art.snapshot(), enc = (a) => { let s = ""; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    return {
      mapId: map.raw?.id || map.id, rootAttrs, presentation: p, sectionLevels: p.sectionLevels, labels: words?.specs || [],
      seatFlags: map.seats.filter((s) => before.get(s.id)[0] !== !!s.da || before.get(s.id)[1] !== !!s.accessible).map((s) => [s.id, !!s.da, !!s.accessible]),
      sectionStrokes: map.sections.filter((s) => s.boundaryStroke).map((s) => [s.id, s.boundaryStroke.width]),
      stat: { n: snap.stat.n, ga: snap.stat.ga, surface: snap.stat.surface, pos: enc(snap.stat.pos), light: enc(snap.stat.light), dark: enc(snap.stat.dark) },
      covers: { n: snap.covers.n, ranges: snap.covers.ranges, ga: snap.covers.ga, covered: snap.covers.covered, pos: enc(snap.covers.pos), col: enc(snap.covers.col) },
    };
  }, { mapText, svgText, view2d }));
  // Format 2 (art-bake.js reads it): positions as 16-bit steps inside the mesh's own box (about 0.05 map units at most, a fraction of a pixel at the closest zoom), colours as
  // runs of equal vertices (a shape is one colour), so the file is about a quarter of the size and compresses further. Every array starts on a multiple of 4 bytes.
  const parts = []; let size = 0;
  const put = (typed) => { const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength), pad = (4 - (size % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); size += pad; } const at = size; parts.push(buf); size += buf.length; return [at, typed.length]; };
  const floats = (b64text) => { const b = Buffer.from(b64text, "base64"); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }, bytes = (b64text) => new Uint8Array(Buffer.from(b64text, "base64"));
  const quantize = (pos) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let i = 0; i < pos.length; i += 2) { x0 = Math.min(x0, pos[i]); x1 = Math.max(x1, pos[i]); y0 = Math.min(y0, pos[i + 1]); y1 = Math.max(y1, pos[i + 1]); }
    const sx = (x1 - x0) / 65535 || 1, sy = (y1 - y0) / 65535 || 1, q = new Uint16Array(pos.length); for (let i = 0; i < pos.length; i += 2) { q[i] = Math.round((pos[i] - x0) / sx); q[i + 1] = Math.round((pos[i + 1] - y0) / sy); } return { q, box: [x0, y0, sx, sy] }; };
  // runs: [count, then the colours of that run] for each stretch of vertices that share them; counts as uint32, colours as bytes, side by side
  const runs = (n, ...channels) => { const counts = [], cols = channels.map(() => []); let at = 0; while (at < n) { let k = at + 1; const same = (a, b) => channels.every(([arr, w]) => { for (let c = 0; c < w; c++) if (arr[a * w + c] !== arr[b * w + c]) return false; return true; }); while (k < n && same(at, k)) k++; counts.push(k - at); channels.forEach(([arr, w], ci) => { for (let c = 0; c < w; c++) cols[ci].push(arr[at * w + c]); }); at = k; } return { counts: Uint32Array.from(counts), cols: cols.map((c) => Uint8Array.from(c)) }; };
  const sp = quantize(floats(r.stat.pos)), light = bytes(r.stat.light), dark = bytes(r.stat.dark), sr = runs(r.stat.n, [light, 4], [dark, 4]);
  const cp = quantize(floats(r.covers.pos)), ccol = bytes(r.covers.col), cr = runs(r.covers.n, [ccol, 3]);
  const stat = { n: r.stat.n, ga: r.stat.ga, surface: r.stat.surface, box: sp.box, pos: put(sp.q), runs: put(sr.counts), light: put(sr.cols[0]), dark: put(sr.cols[1]) };
  const covers = { n: r.covers.n, ranges: r.covers.ranges, ga: r.covers.ga, covered: r.covers.covered, box: cp.box, pos: put(cp.q), runs: put(cr.counts), col: put(cr.cols[0]) };
  // Every section's deck carries the same long reference line (the playing surface's ring), which was most of this file: each distinct line is written once and the decks point at it (art-bake.js puts them back).
  const deckLines = [], seen = new Map();
  for (const deck of Object.values(r.presentation.authoredDecks || {})) { if (!Array.isArray(deck.line)) continue; const key = JSON.stringify(deck.line); if (!seen.has(key)) { seen.set(key, deckLines.length); deckLines.push(deck.line); } deck.line = seen.get(key); }
  const json = { format: "seatmap-art-baked", version: 2, mapId: r.mapId, rootAttrs: r.rootAttrs, deckLines, presentation: r.presentation, sectionLevels: r.sectionLevels, seatFlags: r.seatFlags, sectionStrokes: r.sectionStrokes, labels: r.labels, stat, covers };
  return { json, bin: Buffer.concat(parts) };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { positional, flags } = parseArgs(process.argv.slice(2), ["svg"]), slug = positional[0];
  if (!slug) { console.error("usage: node scripts/maps/bake-art.mjs <slug> [--svg <file>] [--keep-svg]"); process.exit(1); }
  const dir = path.join(mapsRoot, slug), venueFile = path.join(dir, "venue.json"), venue = readJson(venueFile);
  // --svg <file> bakes from a source copy (a venue that is already baked has no SVG of its own: backups/map-sources/<slug>/venue-map.svg)
  const source = flags.svg ? path.resolve(flags.svg) : venue.files.artwork ? path.join(dir, venue.files.artwork) : null;
  if (!source) { console.error(`${slug} has no artwork file to bake; give one with --svg <file>`); process.exit(1); }
  const { json, bin } = await bakeArt(fs.readFileSync(path.join(dir, venue.files.map), "utf8"), fs.readFileSync(source, "utf8"), venue.view2d);
  const names = venue.files.sectionNames && fs.existsSync(path.join(dir, venue.files.sectionNames)) ? readJson(path.join(dir, venue.files.sectionNames)) : {};
  if (Object.keys(names.killed || {}).length || Object.keys(names.ga || {}).length) { console.error("this venue has killed or standing-area overrides in section-names.json; the bake does not apply them yet"); process.exit(1); }
  if (json.mapId !== venue.mapId) { console.error("the baked map id is not the venue's"); process.exit(1); }
  fs.writeFileSync(path.join(dir, "venue-art.json"), JSON.stringify(json)); fs.writeFileSync(path.join(dir, "venue-art.bin"), bin);
  const svg = flags.svg ? null : venue.files.artwork;
  venue.files.artBaked = "venue-art.json"; venue.files.artBin = "venue-art.bin";
  if (!flags["keep-svg"] && svg) { delete venue.files.artwork; fs.rmSync(path.join(dir, svg), { force: true }); }
  writeJson(venueFile, venue);
  console.log(`baked ${slug}: ${json.stat.n.toLocaleString()} artwork vertices, ${json.covers.n.toLocaleString()} cover vertices, ${(bin.length / 1024).toFixed(0)} KB${flags["keep-svg"] ? "" : "; the SVG is no longer in the venue folder"}`);
}
