import * as React from "react"
import type { Preview } from "@storybook/nextjs-vite"
import { DocsContainer } from "@storybook/addon-docs/blocks"
import { addons } from "storybook/preview-api"
import { themes } from "storybook/theming"
import "../app/globals.css"

type PreviewTheme = "light" | "dark"

function urlTheme(location: Location): PreviewTheme | undefined {
  const globals = new URLSearchParams(location.search).get("globals")?.split(";")
  if (globals?.includes("theme:light")) return "light"
  if (globals?.includes("theme:dark")) return "dark"
}

function readTheme(fallback: PreviewTheme = "dark"): PreviewTheme {
  try {
    // Nested stories can emit their own globals, so the manager URL takes priority.
    if (window.top) {
      const managerTheme = urlTheme(window.top.location)
      if (managerTheme) return managerTheme
    }
  } catch {}
  return urlTheme(window.location) ?? fallback
}

function parentPreviewRoot() {
  try {
    if (window.parent !== window && window.parent.location.pathname.endsWith("/iframe.html")) {
      return window.parent.document.documentElement
    }
  } catch {}
}

function applyTheme(theme: PreviewTheme) {
  const root = document.documentElement
  if (theme === "light") root.setAttribute("data-nt", "light")
  else root.removeAttribute("data-nt")
}

const lightDocs = { ...themes.light, appBg: "#ffffff", appContentBg: "#ffffff", barBg: "#ffffff" }
const darkDocs = { ...themes.dark, appBg: "#0b0b0c", appContentBg: "#0b0b0c", barBg: "#0b0b0c", appPreviewBg: "#0b0b0c" }
function ThemedDocsContainer(props: React.ComponentProps<typeof DocsContainer>) {
  const [theme, setTheme] = React.useState(() => readTheme())
  React.useEffect(() => {
    const channel = addons.getChannel()
    const onGlobals = ({ globals }: { globals?: { theme?: string } }) => {
      /* the event is the newest word; the manager URL can still hold the previous theme at this moment */
      if (globals?.theme === "light" || globals?.theme === "dark") setTheme(globals.theme)
      else setTheme(readTheme())
    }
    channel.on("globalsUpdated", onGlobals)
    return () => channel.off("globalsUpdated", onGlobals)
  }, [])
  React.useEffect(() => {
    applyTheme(theme)
    document.body.style.background = theme === "dark" ? "#0b0b0c" : "#ffffff"
    return () => { document.body.style.removeProperty("background") }
  }, [theme])
  return <DocsContainer {...props} theme={theme === "dark" ? darkDocs : lightDocs} />
}

/* Dark is the app default. Light is set with data-nt="light" on <html>, exactly as in the app. */
const preview: Preview = {
  globalTypes: { theme: { description: "Component appearance" } },
  /* A story inside a Docs iframe (inline: false) starts from the containing page's theme. With a fixed "dark" it broadcast
     "dark" up to the Docs page on load, and the page flipped to dark whenever Light was chosen. */
  initialGlobals: { theme: parentPreviewRoot()?.dataset.nt === "light" ? "light" : "dark" },
  decorators: [
    (Story, context) => {
      const theme = context.globals.theme === "light" ? "light" : "dark"
      const brandPreview = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("brandPreview")
      React.useEffect(() => {
        if (brandPreview) {
          const parentOrigin = document.referrer ? new URL(document.referrer).origin : ""
          const brandParent = window.parent !== window && (parentOrigin === window.location.origin || /^http:\/\/(localhost|127\.0\.0\.1):3000$/.test(parentOrigin))
          const paint = (appearance: PreviewTheme) => {
            applyTheme(appearance)
            if (brandParent) {
              window.parent.postMessage({ type: "blocktickets-brand-preview-ready", theme: appearance }, parentOrigin)
            }
          }
          const sync = (event: MessageEvent) => {
            if (!brandParent || event.source !== window.parent || event.origin !== parentOrigin) return
            if (event.data?.type !== "blocktickets-brand-theme") return
            if (event.data.theme === "light" || event.data.theme === "dark") paint(event.data.theme)
          }
          paint(urlTheme(window.location) ?? theme)
          window.addEventListener("message", sync)
          // Report the height of what the story draws (plus the 24px padding either side) so the guide can fit the frame to it.
          const wrapper = document.querySelector("[data-brand-preview]")
          const report = () => {
            if (!brandParent || !wrapper) return
            const rects = [...wrapper.children].map((child) => child.getBoundingClientRect()).filter((rect) => rect.height > 0)
            if (!rects.length) return
            const height = Math.max(...rects.map((rect) => rect.bottom)) - Math.min(...rects.map((rect) => rect.top))
            window.parent.postMessage({ type: "blocktickets-brand-preview-size", height: height + 48 }, parentOrigin)
          }
          const resize = new ResizeObserver(report)
          if (wrapper) [...wrapper.children].forEach((child) => resize.observe(child))
          window.addEventListener("resize", report)
          report()
          return () => { window.removeEventListener("message", sync); window.removeEventListener("resize", report); resize.disconnect() }
        }
        const parent = parentPreviewRoot()
        if (!parent) {
          // A catalog iframe can change appearance without remounting the example.
          const sync = () => {
            const appearance = window.frameElement?.getAttribute("data-preview-theme")
            applyTheme(appearance === "light" || appearance === "dark" ? appearance : theme)
          }
          window.addEventListener("blocktickets-preview-theme", sync)
          sync()
          return () => window.removeEventListener("blocktickets-preview-theme", sync)
        }
        // An isolated Docs example follows the containing preview without reloading.
        const sync = () => applyTheme(parent.dataset.nt === "light" ? "light" : "dark")
        const observer = new MutationObserver(sync)
        observer.observe(parent, { attributeFilter: ["data-nt"] })
        sync()
        return () => observer.disconnect()
      }, [brandPreview, theme])
      return (
        <div data-brand-preview={brandPreview ? "" : undefined} className={brandPreview === "center"
          ? "flex min-h-dvh items-center justify-center bg-background p-6 font-sans text-foreground"
          : "min-h-24 bg-background p-6 font-sans text-foreground"}>
          <Story />
        </div>
      )
    },
  ],
  parameters: {
    layout: "fullscreen",
    backgrounds: { disabled: true },
    /* Storybook's built-in "Small mobile" is 320px wide; ours is a 375px phone. */
    viewport: { options: { mobile1: { name: "Mobile (375px)", styles: { width: "375px", height: "812px" }, type: "mobile" } } },
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    a11y: { test: "todo" },
    options: {
      storySort: {
        method: "alphabetical",
        order: [
          "Introduction",
          "Actions",
          "Forms & inputs",
          "Select & pickers",
          "Navigation & menus",
          "Overlays",
          "Feedback",
          "Display & content",
          "Page sections",
          "Seat map",
          "Layout & foundations",
        ],
      },
    },
    docs: { toc: true, codePanel: true, container: ThemedDocsContainer },
  },
}
export default preview
