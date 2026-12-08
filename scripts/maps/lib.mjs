/* Shared by the map commands: where things are, and a headless Chrome that can load the player's own modules. */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const playerRoot = path.join(repoRoot, "public/maps-2d/apps/experience");
export const mapsRoot = path.join(repoRoot, "public/maps-2d/apps/player/maps");
export const sourcesRoot = path.join(repoRoot, "backups/map-sources");
export const slugOk = (s) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s || "");
export const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
export const writeJson = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");

/** the options of a command line: positional words, and --flag / --flag value pairs */
export function parseArgs(argv, flagsWithValue) {
  const positional = [], flags = {};
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith("--")) { const k = a.slice(2); if (flagsWithValue.includes(k)) flags[k] = argv[++i]; else flags[k] = true; } else positional.push(a); }
  return { positional, flags };
}

const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };

/** headless Chrome with a throwaway local server for the player's runtime folder, so its modules can be imported on a blank page at /blank.html */
export async function withPlayerPage(fn) {
  const { chromium } = await import("playwright-core");
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x").pathname;
    if (url === "/blank.html") { res.writeHead(200, { "content-type": "text/html" }); res.end("<!doctype html><meta charset=utf-8><body></body>"); return; }
    const file = path.join(playerRoot, decodeURIComponent(url));
    if (!file.startsWith(playerRoot) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const chrome = process.env.CHROME_PATH || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => fs.existsSync(p));
  if (!chrome) { server.close(); throw new Error("No Chrome found. Set CHROME_PATH."); }
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/blank.html`);
    return await fn(page);
  } finally { await browser.close(); server.close(); }
}
