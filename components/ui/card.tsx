import * as React from "react"
import { cn } from "@/lib/utils"

/* the reference card (card.css): 16px padding, 12px gap, 24px radius, surface fill with the surface shadow (light only,
   none on dark). Variants transparent, default, secondary, tertiary. `feature` is our dark card for the one key
   message in view. Brand change: the title is two steps bigger than the reference (18px instead of 14px), body 14px. */
/* A card you can press feels like a button: the same 250ms transform ease, the same hover wash and pressed wash (a layer of the text colour over the fill, so it works on every variant), the same focus ring, no tap highlight and no text selection. It presses to 98% where a button presses to 97%, because a large surface moves further for the same percentage. Hover is gated to real pointers. `pressable` is the same feel as a class for any other surface you can press (a list choice, a tile), so custom rows never drift from `Card interactive`. */
const pressable =
  "relative cursor-pointer touch-manipulation select-none h-no-highlight outline-none [transition:transform_250ms_ease,box-shadow_100ms_var(--e-out)] motion-reduce:[transition:none] " +
  "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:bg-h-foreground/0 after:content-[''] after:[transition:background-color_100ms_var(--e-out)] motion-reduce:after:[transition:none] " +
  "[@media(hover:hover)]:hover:after:bg-h-foreground/[0.04] active:after:bg-h-foreground/[0.07] active:will-change-transform active:[transform:scale(0.98)] focus-visible:h-focus-ring"

function Card({
  className,
  variant = "default",
  interactive,
  onKeyDown,
  ...props
}: React.ComponentProps<"div"> & { variant?: "transparent" | "default" | "secondary" | "tertiary" | "feature"; /** the whole card is pressable: button feel (see `pressable`), role and keyboard included */ interactive?: boolean }) {
  return (
    <div
      data-slot="card"
      data-variant={variant}
      data-interactive={interactive ? "" : undefined}
      {...(interactive ? { role: "button", tabIndex: 0 } : {})}
      onKeyDown={interactive ? (e) => { onKeyDown?.(e); if (!e.defaultPrevented && (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); e.currentTarget.click() } } : onKeyDown}
      className={cn(
        interactive && pressable,
        "relative flex flex-col gap-3 overflow-visible rounded-[24px] p-4 shadow-h-surface",
        variant === "transparent" && "bg-transparent shadow-none",
        variant === "default" && "bg-h-surface text-h-surface-foreground",
        variant === "secondary" && "bg-h-surface-secondary text-h-surface-secondary-foreground",
        variant === "tertiary" && "bg-h-surface-tertiary text-h-surface-tertiary-foreground",
        variant === "feature" && "bg-feature text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]",
        className
      )}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "@container/card-header grid auto-rows-min grid-rows-[auto_auto] items-start has-data-[slot=card-action]:grid-cols-[1fr_auto]",
        className
      )}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn("text-lg leading-7 font-medium text-inherit", className)}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-sm leading-5 text-h-muted", className)}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("flex flex-1 flex-col gap-1 text-sm leading-5", className)}
      {...props}
    />
  )
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex flex-row items-center", className)}
      {...props}
    />
  )
}

export {
  pressable,
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}
