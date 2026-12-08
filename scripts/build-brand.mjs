import { execFileSync } from "node:child_process"
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { build } from "vite"
import { getComponents, insertLibrary, renderLibrary, storySourcePath } from "../app/api/brand-preview/library.ts"

const output = ".brand-dist"
const brand = output + "/brand"
const storybook = "/brand/storybook"
const templates = "app/api/brand-preview"

await rm(output, { recursive: true, force: true })
await cp("brand", brand, {
  recursive: true,
  filter: (file) => !file.endsWith("/.DS_Store"),
})
execFileSync("npm", ["run", "build-storybook", "--", "--output-dir", brand + "/storybook"], { stdio: "inherit" })

const [guide, library, index] = await Promise.all([
  readFile("brand/index.html", "utf8"),
  readFile(templates + "/library.html", "utf8"),
  readFile(brand + "/storybook/index.json", "utf8"),
])
const entries = Object.values(JSON.parse(index).entries)
const components = getComponents(entries)
if (!components.length) throw new Error("The Storybook build did not produce a component index.")

const sources = new Set(entries.map(({ importPath }) => storySourcePath(importPath)).filter(Boolean))
await Promise.all([...sources].map(async (source) => {
  const target = brand + "/story-source/" + source + ".txt"
  await mkdir(dirname(target), { recursive: true })
  await cp(source, target)
}))
await mkdir(brand + "/guides")
await Promise.all([
  ...components.map(({ docs, stories }) => {
    const id = docs ?? stories[0].id
    return writeFile(brand + "/guides/" + id + ".html", renderLibrary("<!-- GUIDE -->", entries, id, storybook))
  }),
  writeFile(brand + "/index.html", insertLibrary(guide, renderLibrary(library, entries, null, storybook))),
  cp(templates + "/component-docs.css", brand + "/component-docs.css"),
  cp(templates + "/component-docs.js", brand + "/component-docs.js"),
  writeFile(output + "/index.html", '<!doctype html><title>Blocktickets Design System</title><script>location.replace("/brand/" + location.search + location.hash)</script><a href="/brand/">Open the design system</a>'),
])

await build({
  configFile: false,
  base: "./",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  resolve: { alias: { "@": fileURLToPath(new URL("../", import.meta.url)) } },
  build: {
    outDir: brand,
    emptyOutDir: false,
    copyPublicDir: false,
    minify: true,
    lib: { entry: ".storybook/brand-controls.tsx", formats: ["es"], fileName: () => "brand-controls.js" },
  },
})
console.log(`Built Brand and Storybook with ${components.length} component guides.`)
