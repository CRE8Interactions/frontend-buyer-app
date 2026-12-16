import fs from "node:fs"
import path from "node:path"
import type { StorybookConfig } from "@storybook/nextjs-vite"
import { fileURLToPath } from "node:url"

/* Stories live next to the components they document (components/ui/*.stories.tsx).
   Docs pages that are not tied to one component live in stories/*.mdx. */
const here = path.dirname(fileURLToPath(import.meta.url))
const fontDir = path.resolve(here, "../brand/fonts")
const fontFallback = path.resolve(here, "../public/maps-2d/apps/experience/runtime/assets/fonts")
const staticDirs: NonNullable<StorybookConfig["staticDirs"]> = [
  "../public",
  { from: fs.existsSync(fontDir) ? "../brand/fonts" : "../public/maps-2d/apps/experience/runtime/assets/fonts", to: "/fonts" },
  { from: "./catalog", to: "/catalog" },
]
if (!fs.existsSync(fontDir) && !fs.existsSync(fontFallback)) {
  throw new Error("Storybook needs Geist fonts in brand/fonts (or the public maps runtime assets fallback).")
}

const config: StorybookConfig = {
  stories: [
    "../stories/**/*.mdx",
    "../components/**/*.stories.@(ts|tsx)",
  ],
  addons: ["@storybook/addon-a11y", "@storybook/addon-docs"],
  framework: "@storybook/nextjs-vite",
  features: { sidebarOnboardingChecklist: false },
  staticDirs,
}
export default config
