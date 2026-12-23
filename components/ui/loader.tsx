"use client"

import * as React from "react"
import { useReducedMotion } from "framer-motion"
import { cva } from "class-variance-authority"
import { ThinkingOrb, type OrbState } from "thinking-orbs"
import { MODE_FRAMES, paintFrame, resolvePreset } from "thinking-orbs/engine"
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

/** md/lg orbs: same frames as ThinkingOrb, but the loop runs whenever the tab is visible (not gated on intersection — overlays and side panels often miss IO). */
function LiveThinkingOrb({
  state,
  size = 64,
  speed = 1,
  theme = "dark",
}: Pick<React.ComponentProps<typeof ThinkingOrb>, "state" | "size" | "speed" | "theme">) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const reduced = useReducedMotion() ?? false
  const dark = theme !== "light"

  React.useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(2, typeof devicePixelRatio !== "undefined" ? devicePixelRatio : 1)
    canvas.width = Math.round(size * dpr)
    canvas.height = Math.round(size * dpr)
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const { mode, speed: baseSpeed, opts } = resolvePreset(state ?? "working", size)
    const frameFn = MODE_FRAMES[mode]
    const effSpeed = baseSpeed * speed
    const frame = (tSec: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, size, size)
      paintFrame(ctx, frameFn(size, tSec, opts), dark)
    }
    if (reduced) {
      frame(0.6)
      return
    }
    let raf = 0
    let running = false
    const loop = () => {
      frame((performance.now() / 1000) * effSpeed)
      if (running) raf = requestAnimationFrame(loop)
    }
    const start = () => {
      if (running) return
      running = true
      raf = requestAnimationFrame(loop)
    }
    const stop = () => {
      running = false
      cancelAnimationFrame(raf)
    }
    const onVis = () => {
      if (document.visibilityState === "hidden") stop()
      else start()
    }
    document.addEventListener("visibilitychange", onVis)
    if (document.visibilityState !== "hidden") start()
    return () => {
      stop()
      document.removeEventListener("visibilitychange", onVis)
    }
  }, [state, size, dark, speed, reduced])

  return (
    <span className="inline-grid size-16 place-items-center">
      <canvas
        ref={canvasRef}
        role="img"
        aria-hidden
        style={{ width: size, height: size, display: "block" }}
      />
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
