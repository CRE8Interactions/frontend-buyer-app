// Lists components in components/ui that do not have a story yet.
// usage: npm run check-stories          (prints the gap)
//        npm run check-stories -- --strict   (exit 1 if any component has no story)
import { readdirSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "components", "ui")
const files = readdirSync(dir)
const comps = files.filter((f) => f.endsWith(".tsx") && !f.endsWith(".stories.tsx") && !/^(reading|testimonial|color-context|chart-shared)/.test(f)).map((f) => f.replace(".tsx", ""))
const stories = new Set(files.filter((f) => f.endsWith(".stories.tsx")).map((f) => f.replace(".stories.tsx", "")))
const missing = comps.filter((c) => !stories.has(c))
console.log(`${comps.length - missing.length} of ${comps.length} components have stories.`)
if (missing.length) console.log("Missing stories:\n- " + missing.join("\n- "))
if (missing.length && process.argv.includes("--strict")) process.exit(1)
