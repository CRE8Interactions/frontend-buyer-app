#!/usr/bin/env node
/* Visual regression for every Storybook story, on computed styles instead of pixels.
 *
 * Why computed styles: pixel screenshots flake on fonts and anti-aliasing and need a heavy image store. This loads each story
 * in Chrome, in dark and in light, and records for every element its box (x, y, width, height) and about 70 resolved style
 * properties (colours, spacing, radii, type, shadows, layout). A component change that alters how anything renders shows up
 * as a named element and property.
 *
 *   npm run visual                 compare every story with the committed baseline (exit 1 on any difference)
 *   npm run visual -- --filter ^atoms-button     only stories whose id matches
 *   npm run visual:update          write the baseline (do this only when a visual change is intended and reviewed)
 *   --platform <darwin|linux>     select the baseline folder (defaults to the current platform)
 *   --static [dir]                 serve a built Storybook (default storybook-static) instead of using a running one
 *   env STORYBOOK_URL (default http://localhost:6006), CHROME_PATH, CONCURRENCY (default 4)
 */
import { chromium } from "playwright-core"
import fs from "node:fs"
import os from "node:os"
import http from "node:http"
import path from "node:path"
import zlib from "node:zlib"

const args = process.argv.slice(2)
const flag = (n) => args.includes(n)
const opt = (n, d) => (args.includes(n) && args[args.indexOf(n) + 1] && !args[args.indexOf(n) + 1].startsWith("--") ? args[args.indexOf(n) + 1] : d)
const update = flag("--update")
const filter = opt("--filter") ? new RegExp(opt("--filter")) : null
const platform = flag("--platform") ? opt("--platform") : process.platform
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 4)
function findPlaywrightChromium() {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.homedir(), ".cache/ms-playwright")
  if (!fs.existsSync(root)) return undefined
  const dirs = fs.readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]))
  for (const d of dirs) {
    for (const rel of ["chrome-linux64/chrome", "chrome-linux/chrome"]) {
      const p = path.join(root, d, rel)
      if (fs.existsSync(p)) return p
    }
  }
}

function resolveChrome() {
  const fromEnv = process.env.CHROME_PATH
  if (fromEnv && fs.existsSync(fromEnv)) return fromEnv
  try {
    const bundled = chromium.executablePath()
    if (bundled && fs.existsSync(bundled)) return bundled
  } catch { /* playwright browsers not installed yet */ }
  const cached = findPlaywrightChromium()
  if (cached) return cached
  /* In CI, never fall back to the host Chrome/Chromium: its computed styles differ from Playwright baselines. */
  const system = process.env.CI
    ? []
    : [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
      ]
  return system.find((p) => fs.existsSync(p))
}
const CHROME = resolveChrome()

const PROPS = ["display","position","boxSizing","marginTop","marginRight","marginBottom","marginLeft","paddingTop","paddingRight","paddingBottom","paddingLeft",
  "borderTopWidth","borderRightWidth","borderBottomWidth","borderLeftWidth","borderTopStyle","borderTopColor","borderRightColor","borderBottomColor","borderLeftColor",
  "borderTopLeftRadius","borderTopRightRadius","borderBottomRightRadius","borderBottomLeftRadius","color","backgroundColor","backgroundImage","boxShadow","opacity",
  "fontSize","fontWeight","fontStyle","lineHeight","letterSpacing","textAlign","textDecorationLine","textTransform","whiteSpace","overflowX","overflowY","zIndex",
  "transform","scale","translate","cursor","pointerEvents","rowGap","columnGap","flexDirection","flexGrow","flexShrink","flexWrap","alignItems","justifyContent","alignSelf",
  "gridTemplateColumns","outlineWidth","outlineStyle","backdropFilter","filter","visibility","fill","stroke","strokeWidth","fontVariantNumeric"]

/* ---- static server for a built Storybook ---- */
function serveStatic(dir) {
  const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon" }
  const server = http.createServer((req, res) => {
    const p = path.join(dir, decodeURIComponent(new URL(req.url, "http://x").pathname))
    const file = fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, "index.html") : p
    if (!file.startsWith(dir) || !fs.existsSync(file)) { res.writeHead(404); return res.end() }
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" })
    fs.createReadStream(file).pipe(res)
  })
  return new Promise((r) => server.listen(0, () => r({ server, url: `http://localhost:${server.address().port}` })))
}

/* ---- in-page serializer ---- */
function serialize(P) {
  const res = {}
  const roots = [document.getElementById("storybook-root"), ...[...document.body.children].filter((c) => !c.id.startsWith("storybook-") && !["SCRIPT", "STYLE", "LINK", "NOSCRIPT"].includes(c.tagName))]
  const walk = (el, p) => {
    if (!(el instanceof Element) || ["SCRIPT", "STYLE", "NOSCRIPT"].includes(el.tagName)) return
    const slot = el.getAttribute("data-slot")
    let key = `${p}/${el.tagName.toLowerCase()}${slot ? "[" + slot + "]" : ""}`
    let n = 1
    while (res[key]) key = key.replace(/#\d+$/, "") + "#" + ++n
    const cs = getComputedStyle(el), r = el.getBoundingClientRect()
    res[key] = { rect: [Math.round(r.left * 2) / 2, Math.round(r.top * 2) / 2, Math.round(r.width * 2) / 2, Math.round(r.height * 2) / 2], style: P.map((q) => cs[q]) }
    let i = 0
    for (const c of el.children) walk(c, key.replace(/#\d+$/, "") + `:${i++}`)
  }
  roots.forEach((r, i) => r && walk(r, `r${i}`))
  return res
}

/* ---- dictionary encoding (most elements share a style vector), so a baseline is small ---- */
function encode(theme) {
  const dict = [], index = new Map(), elements = {}
  for (const [k, v] of Object.entries(theme)) {
    const s = JSON.stringify(v.style)
    if (!index.has(s)) { index.set(s, dict.length); dict.push(v.style) }
    elements[k] = [...v.rect, index.get(s)]
  }
  return { dict, elements }
}
const decode = (e) => Object.fromEntries(Object.entries(e.elements).map(([k, v]) => [k, { rect: v.slice(0, 4), style: e.dict[v[4]] }]))
const save = (file, data) => fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(data), { level: 9 }))
const load = (file) => JSON.parse(zlib.gunzipSync(fs.readFileSync(file)))

/* ---- capture one story: wait until it has rendered AND is stable ---- */
async function capture(page, base, id) {
  await page.goto(`${base}/iframe.html?id=${id}&viewMode=story`, { waitUntil: "load", timeout: 40000 })
  await page.emulateMedia({ reducedMotion: "reduce" }).catch(() => {})
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}" })
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() }).catch(() => {})
  await page.waitForFunction(() => document.body.classList.contains("sb-show-main") && !document.body.classList.contains("sb-show-preparing-story"), null, { timeout: 20000 }).catch(() => {})
  await page.evaluate(() => document.fonts.ready).catch(() => {}) // text widths depend on the fonts being loaded
  let prev = null, snap = null
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(250)
    snap = await page.evaluate(serialize, PROPS)
    const sig = JSON.stringify(snap)
    if (i >= 2 && Object.keys(snap).length > 1 && sig === prev) break
    prev = sig
  }
  const dark = snap
  await page.evaluate(() => { document.documentElement.dataset.nt = "light" })
  await page.waitForTimeout(150)
  const light = await page.evaluate(serialize, PROPS)
  return { dark, light }
}

async function main() {
  if (platform !== "darwin" && platform !== "linux") {
    throw new Error("Visual baselines support darwin and linux. Pass --platform darwin or --platform linux to select one.")
  }
  const BASELINE = path.resolve("tests/visual/baseline", platform)
  if (!CHROME) throw new Error("No Chrome found. Set CHROME_PATH.")
  let staticServer = null
  let base = process.env.STORYBOOK_URL ?? "http://localhost:6006"
  if (flag("--static")) {
    const dir = path.resolve(opt("--static", "storybook-static"))
    if (!fs.existsSync(dir)) throw new Error(`${dir} not found: run npm run build-storybook first`)
    staticServer = await serveStatic(dir)
    base = staticServer.url
  }
  const index = await (await fetch(`${base}/index.json`)).json()
  const ids = Object.values(index.entries).filter((e) => e.type === "story" && (!filter || filter.test(e.id))).map((e) => e.id).sort()
  fs.mkdirSync(BASELINE, { recursive: true })

  const browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const failures = [], missing = [], fresh = {}
  let done = 0
  const queue = [...ids]
  const worker = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 } })
    const page = await ctx.newPage()
    while (queue.length) {
      const id = queue.shift()
      let result
      try { result = await capture(page, base, id) } catch (e) { result = await capture(page, base, id).catch((e2) => ({ error: String(e2).slice(0, 160) })) }
      fresh[id] = result
      if (++done % 50 === 0) console.log(`  ${done}/${ids.length}`)
    }
    await ctx.close()
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  await browser.close()
  staticServer?.server.close()

  if (update) {
    if (!filter) for (const f of fs.readdirSync(BASELINE)) fs.unlinkSync(path.join(BASELINE, f))
    let written = 0
    for (const [id, r] of Object.entries(fresh)) {
      if (r.error) { console.error(`  could not capture ${id}: ${r.error}`); continue }
      save(path.join(BASELINE, `${id}.json.gz`), { props: PROPS, dark: encode(r.dark), light: encode(r.light) })
      written++
    }
    console.log(`Baseline updated: ${written} stories in ${path.relative(process.cwd(), BASELINE)}`)
    return
  }

  for (const [id, r] of Object.entries(fresh)) {
    const file = path.join(BASELINE, `${id}.json.gz`)
    if (r.error) { failures.push([id, [`could not capture: ${r.error}`]]); continue }
    if (!fs.existsSync(file)) { missing.push(id); continue }
    const b = load(file), diffs = []
    for (const theme of ["dark", "light"]) {
      const A = decode(b[theme]), B = r[theme]
      for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
        if (!A[k] || !B[k]) { diffs.push(`[${theme}] ${k}: ${A[k] ? "removed" : "added"}`); continue }
        if (JSON.stringify(A[k].rect) !== JSON.stringify(B[k].rect)) diffs.push(`[${theme}] ${k} box: ${JSON.stringify(A[k].rect)} -> ${JSON.stringify(B[k].rect)}`)
        PROPS.forEach((p, i) => { if (A[k].style[i] !== B[k].style[i]) diffs.push(`[${theme}] ${k} ${p}: ${A[k].style[i]} -> ${B[k].style[i]}`) })
      }
    }
    if (diffs.length) failures.push([id, diffs])
  }
  const stale = filter ? [] : fs.readdirSync(BASELINE).map((f) => f.replace(/\.json\.gz$/, "")).filter((id) => !ids.includes(id))
  for (const [id, d] of failures) { console.log(`\n✖ ${id}: ${d.length} difference${d.length > 1 ? "s" : ""}`); d.slice(0, 8).forEach((x) => console.log("    " + x)); if (d.length > 8) console.log(`    … ${d.length - 8} more`) }
  if (missing.length) console.log(`\n? ${missing.length} stories have no baseline (new stories): run npm run visual:update after reviewing them\n    ${missing.slice(0, 10).join("\n    ")}`)
  if (stale.length) console.log(`\n? ${stale.length} baseline files belong to stories that no longer exist: ${stale.slice(0, 5).join(", ")}`)
  console.log(`\n${ids.length} stories compared: ${failures.length} changed, ${missing.length} new, ${stale.length} removed.`)
  process.exit(failures.length || missing.length || stale.length ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(2) })
