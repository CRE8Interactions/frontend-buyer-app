/* Makes the small versions of every venue's section pictures once, so no visitor's request has to fetch a full-size file and shrink it.
     node scripts/make-seat-views.mjs            every venue in the bucket (skips what is already made)
     node scripts/make-seat-views.mjs <venue>    one venue
   For each venues/<venue>/seat-view/<section>.png in the public bucket it writes public/seat-views/<venue>/<type>/<section>-480.webp and -1400.webp, and
   lib/seat-view-manifest.json (the list of what exists). The page (useSectionPictures in app/map-studio/ui/SeatListings.tsx) uses a made file when it is in the manifest and
   the /api/seat-view/ route otherwise, so a venue added later still works (slower the first time) until this is run for it.
   Source pictures should be under 1 MB (a 1400 px wide JPEG or WebP is plenty); a few venues were uploaded as PNGs of 3 to 35 MB, which is what made the route slow. */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUCKET = "https://blocktickets.nyc3.cdn.digitaloceanspaces.com";
const OUT = path.join(root, "public/seat-views");
const MANIFEST = path.join(root, "lib/seat-view-manifest.json");
const KINDS = ["seat-view"]; // the section highlight pictures are not used any more: the page draws that preview itself (SectionLocator.tsx)
const only = process.argv[2];

async function list() {
  const keys = [];
  let marker = "";
  for (;;) {
    const xml = await (await fetch(`${BUCKET}/?prefix=venues/&max-keys=1000${marker ? `&marker=${encodeURIComponent(marker)}` : ""}`)).text();
    for (const m of xml.matchAll(/<Key>([^<]+)<\/Key><LastModified>[^<]*<\/LastModified><ETag>[^<]*<\/ETag><Size>(\d+)<\/Size>/g)) keys.push({ key: m[1], size: Number(m[2]) });
    if (!/<IsTruncated>true<\/IsTruncated>/.test(xml)) break;
    marker = keys[keys.length - 1].key;
  }
  return keys;
}

const exists = (p) => fs.access(p).then(() => true, () => false);

async function make({ key, size }) {
  const [, venue, type, file] = key.split("/");
  const section = file.replace(/\.png$/i, "").toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(section) || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(venue)) return null;
  const dir = path.join(OUT, venue, type);
  const small = path.join(dir, `${section}-480.webp`), large = path.join(dir, `${section}-1400.webp`);
  const id = `${venue}/${type}/${section}`;
  if ((await exists(small)) && (await exists(large))) return id;
  const res = await fetch(`${BUCKET}/${key}`, { signal: AbortSignal.timeout(180_000) });
  if (!res.ok) return null;
  const input = Buffer.from(await res.arrayBuffer());
  await fs.mkdir(dir, { recursive: true });
  const to = (w, q) => sharp(input, { sequentialRead: true, limitInputPixels: false }).resize({ width: w, withoutEnlargement: true }).webp({ quality: q }).toBuffer();
  const [a, b] = await Promise.all([to(480, 72), to(1400, 78)]);
  await Promise.all([fs.writeFile(small, a), fs.writeFile(large, b)]);
  console.log(`${id}  ${(size / 1e6).toFixed(2)} MB -> ${(a.length / 1e3).toFixed(0)} + ${(b.length / 1e3).toFixed(0)} KB`);
  return id;
}

const keys = (await list()).filter((k) => /\.png$/i.test(k.key) && KINDS.includes(k.key.split("/")[2]) && (!only || k.key.split("/")[1] === only));
console.log(`${keys.length} pictures`);
const done = new Set();
let next = 0;
await Promise.all(Array.from({ length: 3 }, async () => {
  while (next < keys.length) {
    const k = keys[next++];
    try { const id = await make(k); if (id) done.add(id); } catch (e) { console.warn(`skipped ${k.key}: ${e.message}`); }
  }
}));
let prior = [];
try { prior = JSON.parse(await fs.readFile(MANIFEST, "utf8")); } catch { /* the first run */ }
const all = [...new Set([...(only ? prior : []), ...done])].sort();
await fs.writeFile(MANIFEST, JSON.stringify(all) + "\n");
console.log(`manifest: ${all.length} pictures`);
