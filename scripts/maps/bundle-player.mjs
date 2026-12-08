/* Bundles the map player's scripts for buyers: 70-odd separate modules become one file plus a few lazy chunks (the 3D view and other parts loaded on demand).

     node scripts/maps/bundle-player.mjs        (npm run map:bundle; also runs before every site build, see "prebuild" in package.json)

   Output: public/maps-2d/apps/experience/dist/ (emptied first). The sources stay as they are and stay the truth: index.html loads them on localhost, so an edit
   shows on reload with no build, and loads dist/ everywhere else (or with ?bundle=1). If dist/ is missing the page falls back to the sources. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../public/maps-2d/apps/experience"), out = path.join(root, "dist");
fs.rmSync(out, { recursive: true, force: true }); // first, so a build that is skipped or fails never leaves an old bundle to be served
let esbuild; try { esbuild = await import("esbuild"); } catch { console.warn("map:bundle skipped: esbuild is not installed, the player will load its separate source files"); process.exit(0); }
const result = await esbuild.build({
  absWorkingDir: root, entryPoints: { app: "app.js", "map-data-worker": "runtime/map-data-worker.js" }, outdir: out, bundle: true, splitting: true, format: "esm", minify: true, target: "es2022",
  chunkNames: "chunk-[hash]", legalComments: "none", metafile: true, logLevel: "warning",
  alias: { three: path.join(root, "runtime/vendor/three.module.min.js") }, // the page's import map, for the bundler
  plugins: [{ name: "no-query", setup(b) { b.onResolve({ filter: /\?v=/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.replace(/\?.*$/, "")) })); } }], // one import carries an old cache-busting ?v=
});
// The chunks the map needs before it is ready are asked for at once, from the top of app.js: everything it imports outright, and what it loads on demand at start.
// Parts loaded only later (the 3D view, the schematic map, the API map reader) are left out.
const outs = result.metafile.outputs, later = /seat-view-3d\.js|schematic-artwork\.js|api-map\.js|ga-bench-runs\.js/, need = new Set(), walk = (f) => { for (const i of outs[f].imports) { if (i.external || need.has(i.path)) continue; if (i.kind === "dynamic-import" && Object.keys(outs[i.path].inputs).some((n) => later.test(n)) && !Object.keys(outs[i.path].inputs).some((n) => /flat-webgl\.js/.test(n))) continue; need.add(i.path); walk(i.path); } };
walk("dist/app.js");
const appFile = path.join(out, "app.js"), list = [...need].map((f) => path.basename(f));
fs.writeFileSync(appFile, `for(const f of ${JSON.stringify(list)}){const l=document.createElement("link");l.rel="modulepreload";l.href=new URL(f,import.meta.url).href;document.head.append(l)}\n` + fs.readFileSync(appFile, "utf8"));
const files = Object.entries(result.metafile.outputs), kb = (n) => Math.round(n / 1024);
console.log(`bundled the player: ${files.length} files, ${kb(files.reduce((n, [, f]) => n + f.bytes, 0))} KB in all; ${list.length} preloaded at start`);
