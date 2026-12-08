"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { ThinkingOrb, type OrbState } from "thinking-orbs"
import { useSiteDark } from "@/lib/site-dark"
import { cn } from "@/lib/utils"

/* The small loader: a thinking-orbs orb at sm 16, md 24, lg 32, xl 40, inked in the text colour around it
   (so it reads on a green button, a toast or a field), colours current/accent/danger/success/warning.
   The orb has tuned 20 and 32px designs; the other sizes scale them. Still under reduced motion (the package). */
const spinnerVariants = cva("pointer-events-none inline-grid size-6 shrink-0 place-items-center", {
  variants: {
    size: { sm: "size-4", md: "", lg: "size-8", xl: "size-10" },
    color: {
      current: "text-[inherit]",
      accent: "text-h-accent",
      danger: "text-h-danger-text",
      success: "text-h-success-soft-foreground",
      warning: "text-h-warning",
    },
  },
  defaultVariants: { size: "md", color: "current" },
})

/* [orb design, scale, dot radius]: the small sizes draw the dots bolder so the orb still reads at 16 and 24px */
const ORB = { sm: [20, 0.8, 1.8], md: [20, 1.2, 1.5], lg: [32, 1, 1.3], xl: [32, 1.25, 1.2] } as const

/** the computed text colour as rgb(), which the orb's `color` accepts (computed colours can be oklch, so it is read back through a canvas pixel) */
function useInk(ref: React.RefObject<HTMLElement | null>, deps: unknown[]) {
  const [ink, setInk] = React.useState<string>()
  React.useEffect(() => {
    const el = ref.current
    const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true })
    if (!el || !c) return
    c.fillStyle = getComputedStyle(el).color
    c.fillRect(0, 0, 1, 1)
    const [r, g, b] = c.getImageData(0, 0, 1, 1).data
    setInk(`rgb(${r}, ${g}, ${b})`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return ink
}

/* The default Spinner is 16px and inherits colour so existing usages keep their size; pass size="md" for 24px. */
function Spinner({
  className,
  size,
  color,
  state = "working",
  ...props
}: Omit<React.ComponentProps<"span">, "color"> & VariantProps<typeof spinnerVariants> & {
  /** working by default; see the Loader for which state fits which context (weaving and shaping are Pro, not allowed) */
  state?: Exclude<OrbState, "weaving" | "shaping">
}) {
  const ref = React.useRef<HTMLSpanElement>(null)
  const dark = useSiteDark()
  const ink = useInk(ref, [dark, color, className])
  const [px, scale, dotSize] = ORB[size ?? "sm"]
  return (
    <span
      ref={ref}
      data-slot="spinner"
      role="status"
      aria-label="Loading"
      className={cn(spinnerVariants({ size: size ?? "sm", color }), className)}
      {...props}
    >
      {ink ? <ThinkingOrb state={state} size={px} color={ink} dotSize={dotSize} theme={dark ? "dark" : "light"} aria-hidden style={{ transform: `scale(${scale})` }} /> : null}
    </span>
  )
}

export { Spinner, spinnerVariants }
