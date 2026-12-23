"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Listing-sheet footer bar height (buttons row); used for scroll reserve math. */
export const SHEET_GLASS_FOOT = 69;

const EASED = Array.from({ length: 12 }, (_, i) => {
  const t = i / 11;
  return { at: Math.round(t * 100), a: 1 - t * t * t * (t * (t * 6 - 15) + 10) };
});
const GLASS = {
  /** Listings sheet over the map: strong frosted band so the bar reads on busy art. */
  default: { fadePx: 64, tint: 0.93, bleedPx: 64 },
} as const;

export type SheetGlassFade = keyof typeof GLASS | "none";

function glassTint(preset: SheetGlassFade) {
  if (preset === "none") return "transparent";
  const { fadePx, tint } = GLASS[preset];
  return `linear-gradient(to bottom,${EASED.map((s) => `color-mix(in oklab,var(--lc,var(--sheet)) ${Math.round((1 - s.a) * tint * 100)}%,transparent) ${(s.at * fadePx / 100).toFixed(1)}px`).join(",")})`;
}

export function sheetGlassFooterReservePx() {
  const pad = 12;
  return `calc(${SHEET_GLASS_FOOT}px + ${pad * 2}px + max(${pad}px, env(safe-area-inset-bottom)))`;
}

function GlassBar({
  round = "",
  fade = "default",
}: {
  round?: string;
  fade?: SheetGlassFade;
}) {
  const bleedPx = fade === "none" ? 0 : GLASS[fade].bleedPx;
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-x-0 bottom-0", round)}
      style={{
        top: -bleedPx,
        background: glassTint(fade),
      }}
    />
  );
}

/** Mobile listing-sheet bottom bar: glass fade + padded slot (matches SeatListings buyBar). */
export default function SheetGlassFooter({
  children,
  className,
  glassRound,
  glassFade = "default",
}: {
  children: ReactNode;
  className?: string;
  /** e.g. `rounded-b-[32px]` on full-screen listing detail */
  glassRound?: string;
  /** `none` on checkout success (solid bar only); default for listings over the map. */
  glassFade?: SheetGlassFade;
}) {
  return (
    <div className={cn("relative shrink-0", className)}>
      {glassFade !== "none" ? (
        <GlassBar round={glassRound ?? ""} fade={glassFade} />
      ) : null}
      <div className="relative p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        {children}
      </div>
    </div>
  );
}