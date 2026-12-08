/* Makes the small "view from this section" pictures of a venue ahead of time, so a page's listing cards show a plain image file and never wait for the 3D arena:

     node scripts/maps/bake-views.mjs <slug>          (npm run map:views <slug>)

   Each picture is the player's own still (512x288) from the middle seat of the section's middle row: the same seat, lens and look the player uses when a page asks
   it for a section's still at run time, so the baked picture and a live one are the same picture. They go to public/maps-2d/views/<slug>/<section>.jpg with an
   index.json naming them and the 3D recipe they were made from (viewsRecipe below). Run it again after ANY change to the venue's 3D look or its seats: the smoke
   test fails while the index is older than the recipe.
   It needs a real graphics card (Chrome headless on this machine's GPU); with software rendering the player makes no stills and the script stops. */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { chromium } from "playwright-core";
import { mapsRoot, readJson, writeJson, slugOk } from "./lib.mjs";

/** what the pictures depend on: the venue's 3D recipe and its seat map */
export const viewsRecipe = (dir, venue) => crypto.createHash("sha256").update(JSON.stringify(venue.view3d || {})).update(fs.readFileSync(path.join(dir, venue.files.mapPack || venue.files.map))).digest("hex").slice(0, 16);
export const viewKey = (name) => String(name ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");

if (import.meta.url === `file://${process.argv[1]}`) {
  const [slug] = process.argv.slice(2); if (!slugOk(slug)) { console.error("usage: node scripts/maps/bake-views.mjs <slug>"); process.exit(1); }
  const root = path.resolve(mapsRoot, "../../.."), dir = path.join(mapsRoot, slug), venue = readJson(path.join(dir, "venue.json")), out = path.join(root, "views", slug);
  if (venue.show3d === false || !Object.keys(venue.view3d || {}).length) { console.error(`${slug}: it has no 3D view, so there is nothing to picture.`); process.exit(1); }
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg", ".bin": "application/octet-stream" };
  const server = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const chrome = process.env.CHROME_PATH || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => fs.existsSync(p));
  const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
    await page.goto(`http://127.0.0.1:${server.address().port}/apps/experience/index.html?venue=${slug}&dummy=0`);
    await page.waitForFunction(() => window.maps2d?.readyAt && window.maps2d.seatViewSnapshot && window.maps2d.map?.()?.sections?.length, null, { timeout: 60000 });
    const sections = await page.evaluate(() => window.maps2d.map().sections.filter((s) => !s.ga && !s.killed).map((s) => { const rows = Object.values(s.rows || {}).filter((r) => r.seats?.length), row = rows[Math.floor(rows.length / 2)], seat = row?.seats[Math.floor(row.seats.length / 2)]; return { name: s.name, seat: seat?.id ?? seat ?? null }; }).filter((s) => s.seat));
    fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
    const index = { format: "seatmap-views", version: 1, slug, recipe: viewsRecipe(dir, venue), width: 512, height: 288, sections: {} };
    let bytes = 0;
    for (const s of sections) {
      const url = await page.evaluate((id) => window.maps2d.seatViewSnapshot(id), s.seat);
      if (!url) { console.error(`${slug}: the player made no still (section ${s.name}). Software rendering makes none: this needs a real graphics card.`); process.exit(1); }
      const key = viewKey(s.name), buf = Buffer.from(url.split(",")[1], "base64");
      fs.writeFileSync(path.join(out, key + ".jpg"), buf); index.sections[key] = key + ".jpg"; bytes += buf.length;
    }
    writeJson(path.join(out, "index.json"), index);
    console.log(`${slug}: ${sections.length} section views, ${(bytes / 1024).toFixed(0)} KB in all, in ${out}`);
  } finally { await browser.close(); server.close(); }
}
