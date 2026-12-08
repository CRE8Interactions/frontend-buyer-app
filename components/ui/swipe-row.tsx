"use client"

import * as React from "react"
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion"
import { cn } from "@/lib/utils"

/**
 * SwipeRow: a row you swipe left to reveal an action, and swipe on through to run it. Built to the gesture rules:
 * the row follows the pointer one to one (a motion value, no state per move, no spring while the finger is down), stiffens like a
 * rubber band past the far edge, and on release a spring seeded with the finger's own speed decides: far enough OR fast enough runs
 * the action, anything less snaps back quickly, and a short pull settles open on the action. The action behind it is driven by the
 * same value (its width, scale and opacity follow the row, so they can never drift from it), a drag can be caught mid-flight, and
 * the vertical axis is left to scrolling (touch-action: pan-y). Reduced motion keeps the tracking and drops the bounce. Without a
 * pointer a keyboard reaches the same action through the row's own button (pass `children` with it) or `actionLabel` via focus.
 */
export type SwipeRowProps = {
  children: React.ReactNode
  /** the label of the action behind the row */
  actionLabel: string
  /** run when a swipe goes through, or the revealed action is pressed */
  onAction: () => void
  /** the action's tone */
  tone?: "danger" | "accent" | "neutral"
  /** the action's icon, left of its label */
  icon?: React.ReactNode
  className?: string
}

const REVEAL = 96 // the width the action rests open at
const tones = {
  danger: "bg-h-danger text-h-danger-foreground",
  accent: "bg-h-accent text-h-accent-foreground",
  neutral: "bg-h-default text-h-default-foreground",
} as const

export function SwipeRow({ children, actionLabel, onAction, tone = "danger", icon, className }: SwipeRowProps) {
  const reduce = useReducedMotion()
  const box = React.useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)
  const [gone, setGone] = React.useState(false)
  const open = React.useRef(false)

  // the action behind the row is a function of how far the row has moved
  const width = useTransform(x, (v) => Math.max(0, -v))
  const scale = useTransform(x, [0, -REVEAL * 0.4, -REVEAL], [0.6, 0.9, 1])
  const opacity = useTransform(x, [0, -24, -REVEAL * 0.6], [0, 0.6, 1])

  const settle = (to: number, velocity = 0) => {
    open.current = to === -REVEAL
    animate(x, to, reduce ? { duration: 0.12 } : { type: "spring", duration: 0.45, bounce: to === 0 ? 0.12 : 0.2, velocity })
  }
  const run = React.useCallback(() => {
    const w = box.current?.offsetWidth ?? 360
    animate(x, -w, { type: "spring", duration: 0.35, bounce: 0, velocity: -800 }).then(() => { setGone(true); onAction() })
  }, [onAction, x])

  if (gone) return null
  return (
    <div ref={box} className={cn("relative overflow-hidden rounded-2xl", className)} data-slot="swipe-row">
      <motion.button
        type="button"
        style={{ width, opacity }}
        onClick={run}
        tabIndex={open.current ? 0 : -1}
        aria-label={actionLabel}
        className={cn("absolute inset-y-0 right-0 flex items-center justify-center overflow-hidden text-[13px] font-semibold", tones[tone])}
      >
        <motion.span style={{ scale }} className="flex shrink-0 flex-col items-center gap-1 px-3">
          {icon}{actionLabel}
        </motion.span>
      </motion.button>
      <motion.div
        drag="x"
        dragDirectionLock
        dragMomentum={false}
        dragConstraints={{ left: -(box.current?.offsetWidth ?? 600), right: 0 }}
        dragElastic={{ left: 0.04, right: 0.2 }}
        style={{ x, touchAction: "pan-y" }}
        onDragEnd={(_, info) => {
          const w = box.current?.offsetWidth ?? 360
          const dx = info.offset.x, vx = info.velocity.x
          if (dx < -w * 0.55 || vx < -900) run()          // far enough, or flicked: go through
          else if (dx < -REVEAL * 0.5 || vx < -300) settle(-REVEAL, vx) // a short pull: rest open on the action
          else settle(0, vx)                              // not enough: back, fast
        }}
        className="relative bg-card"
      >
        {children}
      </motion.div>
    </div>
  )
}
