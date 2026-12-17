"use client"

import * as React from "react"
import { cva } from "class-variance-authority"
import { ThinkingOrb, type OrbState } from "thinking-orbs"
import { Spinner } from "@/components/ui/spinner"
import { useSiteDark } from "@/lib/site-dark"
import { cn } from "@/lib/utils"

/* The one loader: a thinking-orbs orb, light or dark with the site, still under reduced motion (the package handles it).
   sm is the 24px Spinner inline (caption beside, inked in the text colour), md 64px, lg 64px drawn at 2.2x in a 160px box for pages and big steps (caption below).
   Pages and big steps show their words; small elements (an image, a slot) are the orb alone and the label is spoken only.
   The orb is a canvas drawn once the page's script has run, so the caption waits for it: a loader is never the words alone (2026-11-30). */
const loaderVariants = cva("inline-flex items-center justify-center text-sm text-h-muted", {
  variants: {
    size: { sm: "gap-2", md: "flex-col gap-3", lg: "flex-col gap-2" },
  },
  defaultVariants: { size: "lg" },
})

/** weaving and shaping are Pro on libraries.dev, so they are left out */
export type LoaderState = Exclude<OrbState, "weaving" | "shaping">
type Size = "sm" | "md" | "lg"

/** Mount the canvas after layout so thinking-orbs' intersection observer always starts the RAF loop (not a single static frame). */
function LiveThinkingOrb(props: React.ComponentProps<typeof ThinkingOrb>) {
  const hostRef = React.useRef<HTMLSpanElement>(null)
  const [live, setLive] = React.useState(false)
  React.useLayoutEffect(() => {
    let cancelled = false
    let tries = 0
    const tick = () => {
      if (cancelled) return
      const r = hostRef.current?.getBoundingClientRect()
      if (r && r.width > 0 && r.height > 0) {
        setLive(true)
        return
      }
      if (++tries < 90) requestAnimationFrame(tick)
    }
    tick()
    return () => {
      cancelled = true
    }
  }, [])
  return (
    <span ref={hostRef} className="inline-grid place-items-center">
      {live ? <ThinkingOrb paused={false} {...props} /> : <span className="block size-16" aria-hidden />}
    </span>
  )
}

function Loader({
  state = "working",
  size = "lg",
  label = "Loading",
  caption = size === "lg",
  theme: pinned,
  speed = 1,
  className,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & {
  /** working for pages and routes, searching for search, connecting for checkout and payment */
  state?: LoaderState
  size?: Size
  /** what is happening, spoken always and shown when `caption` is on */
  label?: string
  /** show the label; on by default for lg only */
  caption?: boolean
  /** pin the orb ink for a surface that does not follow the site theme */
  theme?: "dark" | "light"
  /** orb motion speed (thinking-orbs); default 1 for page loaders */
  speed?: number
}) {
  const site = useSiteDark() ? "dark" : "light"
  const theme = pinned ?? site
  const [on, setOn] = React.useState(false)
  React.useEffect(() => setOn(true), [])
  const orb = size === "sm"
    ? <Spinner state={state} size="md" role={undefined} aria-label={undefined} aria-hidden />
    : <LiveThinkingOrb state={state} size={64} speed={speed} theme={theme} aria-hidden />
  return (
    <span data-slot="loader" data-size={size} role="status" aria-live="polite" className={cn(loaderVariants({ size }), className)} {...props}>
      {size === "lg" ? <span className="grid size-40 place-items-center"><span className="origin-center scale-[2.2]">{orb}</span></span> : orb}
      <span className={caption ? cn("transition-opacity duration-300", on ? "opacity-100" : "opacity-0") : "sr-only"}>{label}</span>
    </span>
  )
}

export { Loader, loaderVariants }
