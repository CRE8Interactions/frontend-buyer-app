import type { StorybookConfig } from "@storybook/nextjs-vite"

/* Stories live next to the components they document (components/ui/*.stories.tsx).
   Docs pages that are not tied to one component live in stories/*.mdx. */
const config: StorybookConfig = {
  stories: [
    "../stories/**/*.mdx",
    "../components/**/*.stories.@(ts|tsx)",
  ],
  addons: ["@storybook/addon-a11y", "@storybook/addon-docs"],
  framework: "@storybook/nextjs-vite",
  features: { sidebarOnboardingChecklist: false },
  staticDirs: [
    "../public",
    { from: "../brand/fonts", to: "/fonts" },
    { from: "./catalog", to: "/catalog" },
  ],
}
export default config
