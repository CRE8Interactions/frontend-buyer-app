/* Pulls the parts of a venue's SVG artwork that the schematic 2D style should keep (a logo, bench and penalty labels, an arrow on the ice) into one small
   file, venue-decor.svg, in the venue's folder. The schematic map then shows those on top of its own tiles without loading the full artwork.

     node scripts/maps/extract-decor.mjs <slug>

   Which parts to keep is the venue's to say: view2d.schematic.keep in its venue.json, a list of CSS selectors against the artwork
   (for example ["g.logo", "path.PENALTY"]). Re-seal the venue afterwards: npm run map:seal <slug>. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const slug = process.argv[2]; if (!slug || !/^[a-z0-9-]+$/.test(slug)) { console.error("usage: node scripts/maps/extract-decor.mjs <slug>"); process.exit(1); }
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../public/maps-2d/apps/player/maps", slug), venueFile = path.join(dir, "venue.json"), venue = JSON.parse(fs.readFileSync(venueFile, "utf8"));
const keep = venue.view2d?.schematic?.keep; if (!Array.isArray(keep) || !keep.length) { console.error(`${slug}: venue.json has no view2d.schematic.keep list`); process.exit(1); }
const svg = fs.readFileSync(path.join(dir, venue.files.artwork), "utf8");
const chrome = process.env.CHROME_PATH || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: chrome, headless: true }), page = await browser.newPage();
const result = await page.evaluate(({ svg, keep }) => {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml"), root = doc.documentElement, picked = [], missing = [];
  for (const sel of keep) { const found = [...root.querySelectorAll(sel)].filter((el) => !el.closest("[data-seat-id]")); if (!found.length) missing.push(sel); for (const el of found) if (!picked.some((p) => p.contains(el))) picked.push(el); }
  const kept = picked.filter((el) => !picked.some((p) => p !== el && p.contains(el)));
  // anything a kept part points at (a mask, a gradient) comes along
  const need = new Set(); for (const el of kept) for (const node of [el, ...el.querySelectorAll("*")]) for (const a of node.attributes) for (const m of a.value.matchAll(/url\(\s*['"]?#([^\s)'"]+)/g)) need.add(m[1]);
  const defs = [...need].map((id) => doc.getElementById(id)).filter((n) => n && !kept.some((k) => k.contains(n))).map((n) => new XMLSerializer().serializeToString(n)).join("");
  const body = kept.map((el) => { let s = new XMLSerializer().serializeToString(el); for (let p = el.parentElement; p && p !== root; p = p.parentElement) if (p.getAttribute("transform")) s = `<g transform="${p.getAttribute("transform")}">${s}</g>`; return s; }).join("");
  return { text: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${root.getAttribute("viewBox")}" fill="none">${defs ? `<defs>${defs}</defs>` : ""}${body}</svg>`, count: kept.length, missing };
}, { svg, keep });
await browser.close();
if (result.missing.length) console.warn(`${slug}: nothing in the artwork matches ${result.missing.join(", ")}`);
fs.writeFileSync(path.join(dir, "venue-decor.svg"), result.text); venue.files.decor = "venue-decor.svg"; fs.writeFileSync(venueFile, JSON.stringify(venue, null, 2) + "\n");
console.log(`${slug}: kept ${result.count} part(s), venue-decor.svg is ${(result.text.length / 1024).toFixed(1)} KB. Now seal: npm run map:seal ${slug}`);
