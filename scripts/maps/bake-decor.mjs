/* Bakes what a schematic venue still took from SVG into plain data, so the player and the page load no SVG file for it:

     node scripts/maps/bake-decor.mjs <slug>

   venue-decor.json  the kept artwork parts (a logo on the playing surface), as triangles: the player draws them as one WebGL mesh
   team-logo.png     the team mark as a picture, for the 3D view (boards, scoreboard, centre ice)
   venue-plan.json   every section's outline, a spot inside it and the playing surface, for the page's section preview

   It reads venue-decor.svg (made by extract-decor.mjs from view2d.schematic.keep) and the seat map. The SVG stays a source file: it is needed again only
   to re-bake when the drawing changes. Re-seal afterwards: npm run map:seal <slug>. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { mapsRoot, readJson, writeJson, slugOk, withPlayerPage } from "./lib.mjs";

const slug = process.argv[2]; if (!slugOk(slug)) { console.error("usage: node scripts/maps/bake-decor.mjs <slug>"); process.exit(1); }
const dir = path.join(mapsRoot, slug), venueFile = path.join(dir, "venue.json"), venue = readJson(venueFile), map = readJson(path.join(dir, venue.files.map));
const decorFile = venue.files.decor && path.join(dir, venue.files.decor), decor = decorFile && fs.existsSync(decorFile) ? fs.readFileSync(decorFile, "utf8") : "";

/* ---- the kept artwork parts, as triangles, and the team mark as a picture ---- */
let logoBox = null; // where the team mark sits on the map, for the page's section preview
if (decor) {
  const Q = 10; // coordinates are stored as whole tenths of a map unit
  const baked = await withPlayerPage((page) => page.evaluate(async ({ decor, Q }) => {
    const im = document.createElement("script"); im.type = "importmap"; im.textContent = JSON.stringify({ imports: { three: "/runtime/vendor/three.module.min.js" } }); document.head.append(im);
    const THREE = await import("three"), { SVGLoader } = await import("/runtime/vendor/SVGLoader.js");
    const doc = new DOMParser().parseFromString(decor, "image/svg+xml"), root = doc.documentElement;
    // the team mark, drawn once by the browser at the frame its own mask gives (as the player used to do on every load)
    let logo = null, logoBox = null; const g = root.querySelector("g.logo"), m = g?.querySelector("mask");
    if (m) { const [x, y, w, h] = ["x", "y", "width", "height"].map((k) => Number(m.getAttribute(k))), img = new Image();
      { // the same frame in map units: measured on a copy drawn one pixel to the unit, so any transform round the mark is counted
        const vb = (root.getAttribute("viewBox") || "0 0 3000 2250").split(/[\s,]+/).map(Number), live = document.importNode(root, true); live.setAttribute("width", vb[2]); live.setAttribute("height", vb[3]); live.style.cssText = "position:absolute;left:0;top:0"; document.body.append(live);
        const probe = document.createElementNS("http://www.w3.org/2000/svg", "rect"); for (const [k, v] of [["x", x], ["y", y], ["width", w], ["height", h]]) probe.setAttribute(k, v); live.querySelector("g.logo").append(probe);
        const r = probe.getBoundingClientRect(), o = live.getBoundingClientRect(); logoBox = [r.left - o.left + vb[0], r.top - o.top + vb[1], r.width, r.height].map((v) => +v.toFixed(1)); live.remove(); }
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="${[x, y, w, h].join(" ")}">${new XMLSerializer().serializeToString(g)}</svg>`);
      await img.decode(); const c = document.createElement("canvas"); c.width = c.height = 512; c.getContext("2d").drawImage(img, 0, 0, 512, 512); logo = c.toDataURL("image/png"); }
    // triangles: masks, clip paths and filters cannot be expressed and are dropped, as the player's own bake drops them
    for (const el of root.querySelectorAll("defs,mask,clipPath,style")) el.remove();
    const meshes = []; let tris = 0;
    const push = (geo, color, alpha) => { const n = geo.index ? geo.toNonIndexed() : geo, a = n.getAttribute("position"), hex = "#" + new THREE.Color(color).getHexString(); let last = meshes[meshes.length - 1];
      if (!last || last.color !== hex || last.alpha !== alpha) meshes.push(last = { color: hex, alpha, pts: [] }); // draw order is kept: only neighbours of one colour are joined
      for (let i = 0; i < a.count; i++) last.pts.push(Math.round(a.getX(i) * Q), Math.round(a.getY(i) * Q)); tris += a.count / 3; };
    for (const p of new SVGLoader().parse(new XMLSerializer().serializeToString(root)).paths) { const s = p.userData.style; if (s.visibility === "hidden" || s.display === "none") continue; const op = s.opacity ?? 1;
      if (s.fill && s.fill !== "none") for (const shape of SVGLoader.createShapes(p)) push(new THREE.ShapeGeometry(shape, 8), s.fill, +((s.fillOpacity ?? 1) * op).toFixed(3));
      if (s.stroke && s.stroke !== "none") for (const sub of p.subPaths) { const geo = SVGLoader.pointsToStroke(sub.getPoints(8), s); if (geo) push(geo, s.stroke, +((s.strokeOpacity ?? 1) * op).toFixed(3)); } }
    const b64 = (pts) => { const bytes = new Uint8Array(Int16Array.from(pts).buffer); let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
    return { logo, logoBox, tris, meshes: meshes.map((x) => ({ color: x.color, alpha: x.alpha, xy: b64(x.pts) })) };
  }, { decor, Q }));
  writeJson(path.join(dir, "venue-decor.json"), { format: "seatmap-decor-mesh", version: 1, mapId: venue.mapId, source: { file: venue.files.decor, sha256: crypto.createHash("sha256").update(decor).digest("hex") }, q: Q, meshes: baked.meshes });
  venue.files.decorMesh = "venue-decor.json";
  if (baked.logo) { fs.writeFileSync(path.join(dir, "team-logo.png"), Buffer.from(baked.logo.split(",")[1], "base64")); venue.files.logo = "team-logo.png"; logoBox = baked.logoBox; }
  console.log(`${slug}: decor baked to ${Math.round(baked.tris)} triangles in ${baked.meshes.length} run(s), ${(fs.statSync(path.join(dir, "venue-decor.json")).size / 1024).toFixed(0)} KB${baked.logo ? "; team-logo.png written" : "; no g.logo with a mask, so no team mark"}`);
} else console.log(`${slug}: no venue-decor.svg, so no decor mesh and no team mark (run map:decor first if the venue keeps parts of its artwork)`);

/* ---- the section plan for the page's preview: outlines, a spot inside each, the playing surface ---- */
{
  const norm = (s) => String(s).toLowerCase().replace(/^(section|sec)\s+/, "").replace(/[^a-z0-9]+/g, "");
  const simplify = (ring, eps) => { if (ring.length < 5) return ring; const keep = new Uint8Array(ring.length); keep[0] = keep[ring.length - 1] = 1; const stack = [[0, ring.length - 1]];
    while (stack.length) { const [a, b] = stack.pop(), ax = ring[a].x, ay = ring[a].y, bx = ring[b].x - ax, by = ring[b].y - ay, len = Math.hypot(bx, by) || 1; let best = -1, d = eps;
      for (let i = a + 1; i < b; i++) { const e = Math.abs((ring[i].x - ax) * by - (ring[i].y - ay) * bx) / len; if (e > d) { d = e; best = i; } } if (best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); } }
    return ring.filter((_, i) => keep[i]); };
  const dOf = (ring) => "M" + ring.map((p) => `${+p.x.toFixed(1)} ${+p.y.toFixed(1)}`).join("L") + "Z";
  const inside = (x, y, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
  const sections = [], spots = {}; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of Object.values(map.sections || {})) {
    const rings = (s.boundary || []).filter((r) => r?.length > 2); if (!rings.length) continue; const name = norm(s.name);
    sections.push({ name, d: rings.map((r) => dOf(simplify(r, 0.6))).join("") });
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity; for (const p of rings.flat()) { bx0 = Math.min(bx0, p.x); by0 = Math.min(by0, p.y); bx1 = Math.max(bx1, p.x); by1 = Math.max(by1, p.y); }
    x0 = Math.min(x0, bx0); y0 = Math.min(y0, by0); x1 = Math.max(x1, bx1); y1 = Math.max(y1, by1);
    const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2, hit = (x, y) => rings.some((r) => inside(x, y, r)); let best = hit(cx, cy) ? [cx, cy] : null;
    if (!best) { let near = Infinity; for (let gx = 0; gx <= 16; gx++) for (let gy = 0; gy <= 16; gy++) { const x = bx0 + ((bx1 - bx0) * gx) / 16, y = by0 + ((by1 - by0) * gy) / 16; if (hit(x, y)) { const dd = (x - cx) ** 2 + (y - cy) ** 2; if (dd < near) { near = dd; best = [x, y]; } } } }
    if (!(name in spots)) spots[name] = (best || [cx, cy]).map((v) => +v.toFixed(1));
  }
  const surface = Object.values(map.shapes || {}).filter((x) => x.boundary?.[0]?.length > 2 && x.groupPath?.some((p) => /^surface_type_/i.test(p)))
    .map((x) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const p of x.boundary[0]) { a = Math.min(a, p.x); b = Math.min(b, p.y); c = Math.max(c, p.x); d = Math.max(d, p.y); } return { x, box: [a, b, c, d] }; }).sort((p, q) => (q.box[2] - q.box[0]) * (q.box[3] - q.box[1]) - (p.box[2] - p.box[0]) * (p.box[3] - p.box[1]))[0];
  // the surface's markings, as the schematic map draws them from its size (hockey only): lines [x1, y1, x2, y2, colour, width], circles [cx, cy, r, colour, width, fill]
  const marks = { lines: [], circles: [] };
  if (surface && /hockey|ice/i.test(surface.x.groupPath.find((p) => /^surface_type_/i.test(p)) || "")) {
    const [a, b, c, d2] = surface.box, bw = c - a, bh = d2 - b, long = bw >= bh, L = Math.max(bw, bh), W = Math.min(bw, bh), cx = (a + c) / 2, cy = (b + d2) / 2, m = (metres) => metres / (map.elevationModel?.calibration?.metersPerUnit || 0.04), r1 = (v) => +v.toFixed(1);
    const P = (along, across) => (long ? [cx + along, cy + across] : [cx + across, cy + along]), line = (a0, c0, a1, c1, col, w) => marks.lines.push([...P(a0, c0), ...P(a1, c1)].map(r1).concat([col, r1(w)])), circle = (al, ac, r, col, w, fill = "none") => marks.circles.push([...P(al, ac)].map(r1).concat([r1(r), col, r1(w), fill]));
    const goal = L / 2 - m(3.35), spot = goal - m(6.1), side = Math.min(m(6.7), W / 2 - m(5)), thin = m(0.07), wide = m(0.3), RED = "#cf2b2b", BLUE = "#2a5fc4";
    line(0, -W / 2, 0, W / 2, RED, wide); line(-m(7.62), -W / 2, -m(7.62), W / 2, BLUE, wide); line(m(7.62), -W / 2, m(7.62), W / 2, BLUE, wide); circle(0, 0, m(4.57), BLUE, thin);
    for (const e of [-1, 1]) { line(e * goal, -W / 2, e * goal, W / 2, RED, thin); for (const f of [-1, 1]) { circle(e * spot, f * side, m(4.57), RED, thin); circle(e * spot, f * side, m(0.3), RED, 0, RED); circle(e * m(6.1), f * side, m(0.3), RED, 0, RED); } }
  }
  const w0 = x1 - x0, h0 = y1 - y0, h = h0 * 1.12, w = Math.max(w0 * 1.08, (h * 16) / 9), hh = Math.max(h, (w * 9) / 16), mx = x0 + w0 / 2, my = y0 + h0 / 2, view = map.coordinates?.viewBox || map.rendering?.viewBox;
  writeJson(path.join(dir, "venue-plan.json"), { format: "seatmap-plan", version: 1, mapId: venue.mapId, frame: [mx - w / 2, my - hh / 2, w, hh].map((v) => +v.toFixed(1)), box: Array.isArray(view) && view.length === 4 ? view : [0, 0, Math.ceil(x1 + x0), Math.ceil(y1 + y0)],
    sections, spots, centre: surface ? [(surface.box[0] + surface.box[2]) / 2, (surface.box[1] + surface.box[3]) / 2].map((v) => +v.toFixed(1)) : [+mx.toFixed(1), +my.toFixed(1)], surface: surface ? dOf(simplify(surface.x.boundary[0], 0.4)) : null, marks, logo: logoBox && venue.files.logo ? { file: venue.files.logo, box: logoBox } : null });
  venue.files.plan = "venue-plan.json";
  console.log(`${slug}: venue-plan.json written, ${sections.length} sections, ${(fs.statSync(path.join(dir, "venue-plan.json")).size / 1024).toFixed(0)} KB`);
}
writeJson(venueFile, venue);
console.log(`Now seal: npm run map:seal ${slug}`);
