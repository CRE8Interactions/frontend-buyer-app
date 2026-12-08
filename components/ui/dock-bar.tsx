"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/* The bar that keeps a page's one action at the thumb on a phone: docked flush to the bottom edge (it pads itself for the home indicator), full width, square, frosted, with a hairline on top.
   It is hidden from 960px up, where the page has room for the action in its layout. Only the wallet's mobile nav dock floats clear of the edge; every other bottom bar is this one, so they all look and size alike.
   The action is always a `DockButton`, the md button (never lg, never a hand-sized override). Left: a title (a price, a count) and an optional one-line hint. */
type DockBarProps = Omit<React.ComponentProps<"div">, "title"> & {
  title: React.ReactNode
  hint?: React.ReactNode
  /** the one action: a DockButton */
  action: React.ReactNode
  /** slides it away (and out of the tab order) while the page's own action is on screen */
  hidden?: boolean
}

function DockBar({ title, hint, action, hidden, className, ...props }: DockBarProps) {
  return (
    <div
      data-slot="dock-bar"
      aria-hidden={hidden || undefined}
      inert={hidden || undefined}
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-border bg-background/85 px-4 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom,0px))] backdrop-blur-xl",
        "[transition:transform_300ms_var(--e-out),opacity_200ms_var(--e-out)] motion-reduce:[transition:none] min-[960px]:hidden",
        hidden && "pointer-events-none translate-y-full opacity-0",
        className
      )}
      {...props}
    >
      <div className="grid min-w-0 flex-1 leading-tight">
        <b className="truncate text-[16px] font-semibold tracking-[-0.02em] tabular-nums">{title}</b>
        {hint && <small className="truncate text-[12.5px] leading-snug text-h-muted">{hint}</small>}
      </div>
      {action}
    </div>
  )
}

/* The dock's button: md, with a minimum width so the label never makes it jump between states. */
function DockButton({ className, ...props }: Omit<React.ComponentProps<typeof Button>, "size">) {
  return <Button size="md" className={cn("min-w-[120px] shrink-0", className)} {...props} />
}

export { DockBar, DockButton }
