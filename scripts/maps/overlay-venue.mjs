/* Draws a venue's seats on top of its artwork so misalignment can be seen, and prints what the overlay check found.

     node scripts/maps/overlay-venue.mjs <slug> [--art <svg>] [--out <file.svg>] [--png]

   Green dots are the seat map's seats. The artwork is drawn faint underneath, with its own seat marks (blue) when it still has them, so a green dot that is not
   sitting on a blue mark is out of line. Red rings are seats the check flagged: outside their section's outline, with no mark, or a mark away from the seat.
   Default output: backups/map-overlays/<slug>.svg (--png also renders a picture with headless Chrome). The artwork used is the venue's source copy
   (backups/map-sources/<slug>/) when there is one, else the shipped file; --art names another. Nothing in the venue folder is changed. */
import fs from "node:fs";
import path from "node:path";
import { repoRoot, mapsRoot, sourcesRoot, readJson, parseArgs, slugOk } from "./lib.mjs";
import { auditMap, readText } from "./audit.mjs";

const { positional, flags } = parseArgs(process.argv.slice(2), ["art", "out"]), slug = positional[0];
if (!slugOk(slug)) { console.error("usage: node scripts/maps/overlay-venue.mjs <slug> [--art <svg>] [--out <file.svg>] [--png]"); process.exit(1); }
const dir = path.join(mapsRoot, slug), venue = readJson(path.join(dir, "venue.json")), map = readJson(path.join(dir, venue.files.map));
const source = path.join(sourcesRoot, slug, venue.files.artwork || "none.svg"), artFile = flags.art || (venue.files.artwork ? (fs.existsSync(source) ? source : path.join(dir, venue.files.artwork)) : null);
const art = artFile ? readText(artFile) : "", audit = auditMap(map, art || null);
const pts = Object.values(map.sections).flatMap((s) => (s.boundary || []).flat()), box = pts.length ? [Math.min(...pts.map((p) => p.x)), Math.min(...pts.map((p) => p.y)), Math.max(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.y))] : [0, 0, 3000, 2250];
const vb = (art.match(/<svg\b[^>]*\sviewBox="([^"]+)"/) || [])[1] || `${box[0] - 20} ${box[1] - 20} ${box[2] - box[0] + 40} ${box[3] - box[1] + 40}`, size = Math.max(map.rendering?.seatWidth || 0, map.rendering?.seatHeight || 0) || 10;
const flagged = [...audit.outside, ...audit.misplaced], dots = [], rings = [];
for (const s of Object.values(map.sections)) for (const r of Object.values(s.rows)) for (const q of r.seats) dots.push(`<circle cx="${q.x}" cy="${q.y}" r="${(size * 0.3).toFixed(2)}"/>`);
for (const f of flagged) rings.push(`<circle cx="${f.x}" cy="${f.y}" r="${(size * 1.1).toFixed(2)}"/>`);
const outlines = Object.values(map.sections).map((s) => `<path d="${s.pathString}"/>`).join("");
const inner = art.replace(/^[\s\S]*?<svg\b[^>]*>/, "").replace(/<\/svg>\s*$/, "");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="1800"><rect x="-5000" y="-5000" width="20000" height="20000" fill="#fff"/><g opacity=".35">${inner}</g><g fill="none" stroke="#0a7" stroke-width="1" opacity=".7">${outlines}</g><g fill="#0b6" fill-opacity=".85">${dots.join("")}</g><g fill="none" stroke="#e11" stroke-width="2.5">${rings.join("")}</g></svg>`;
const out = flags.out || path.join(repoRoot, "backups/map-overlays", slug + ".svg");
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, svg);
console.log(`${slug}: ${audit.stats.seats} seats in ${audit.stats.sections} sections; artwork ${artFile ? path.relative(repoRoot, artFile) : "none (the seat map alone)"}${audit.stats.marksChecked ? " (seat marks compared)" : ""}`);
audit.errors.forEach((e) => console.log("  ERROR " + e)); audit.warnings.forEach((w) => console.log("  warn  " + w)); audit.notes.forEach((n) => console.log("  note  " + n));
if (!audit.errors.length && !audit.warnings.length) console.log("  no problems found");
console.log("overlay: " + path.relative(process.cwd(), out));
if (flags.png) {
  const { chromium } = await import("playwright-core"), chrome = process.env.CHROME_PATH || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => fs.existsSync(p));
  const browser = await chromium.launch({ executablePath: chrome, headless: true }), page = await browser.newPage({ viewport: { width: 1800, height: 1400 } });
  await page.goto("file://" + path.resolve(out)); const png = out.replace(/\.svg$/, ".png"); await page.screenshot({ path: png, fullPage: true }); await browser.close(); console.log("picture: " + path.relative(process.cwd(), png));
}
process.exitCode = audit.errors.length ? 1 : 0;
