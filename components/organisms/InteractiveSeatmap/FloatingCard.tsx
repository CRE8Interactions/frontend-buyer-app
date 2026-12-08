"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** where floating cards are drawn: the seat page's own full-screen layer (so they keep its colours), outside the map card, which clips what is inside it */
export function floatHost(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return document.querySelector<HTMLElement>('[aria-label="Choose your seats"]') ?? document.body;
}

const MARGIN = 12;
const GAP = 16;

/** Where a card of `w` × `h` goes for a pointer at (x, y): to the right, to the left, below or above it, whichever has the most room (the one that overflows the viewport least, the right first on a tie),
    then kept entirely inside the viewport. It never covers the pointer, so the seat or section you are on stays visible. */
export function placeCard(x: number, y: number, w: number, h: number, vw: number, vh: number) {
  const over = {
    right: Math.max(0, x + GAP + w - (vw - MARGIN)),
    left: Math.max(0, MARGIN - (x - GAP - w)),
    below: Math.max(0, y + GAP + h - (vh - MARGIN)),
    above: Math.max(0, MARGIN - (y - GAP - h)),
  };
  const order = ["right", "left", "below", "above"] as const;
  const side = order.reduce((best, s) => (over[s] < over[best] ? s : best), "right" as (typeof order)[number]);
  let left: number, top: number;
  if (side === "right") { left = x + GAP; top = y - h / 2; }
  else if (side === "left") { left = x - GAP - w; top = y - h / 2; }
  else if (side === "below") { left = x - w / 2; top = y + GAP; }
  else { left = x - w / 2; top = y - GAP - h; }
  left = Math.max(MARGIN, Math.min(left, vw - w - MARGIN));
  top = Math.max(MARGIN, Math.min(top, vh - h - MARGIN));
  return { left, top, side };
}

/** A card by the pointer that is always fully on screen and on top of everything: it is measured, placed on the side with the most room (see placeCard) and re-placed when the pointer moves,
    the card changes size or the window does. */
export default function FloatingCard({ x, y, children, pointerEvents = "auto" }: { x: number; y: number; children: ReactNode; pointerEvents?: "auto" | "none" }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = () => {
      const p = placeCard(x, y, el.offsetWidth, el.offsetHeight, window.innerWidth, window.innerHeight);
      setPos((o) => (o && o.left === p.left && o.top === p.top ? o : { left: p.left, top: p.top }));
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    window.addEventListener("resize", place);
    return () => { ro.disconnect(); window.removeEventListener("resize", place); };
  }, [x, y]);
  const host = floatHost();
  const node = (
    <div ref={ref} style={{ position: "fixed", left: pos?.left ?? 0, top: pos?.top ?? 0, zIndex: 2000, maxWidth: `calc(100vw - ${MARGIN * 2}px)`, maxHeight: `calc(100dvh - ${MARGIN * 2}px)`, pointerEvents, visibility: pos ? "visible" : "hidden" }}>
      {children}
    </div>
  );
  return host ? createPortal(node, host) : node;
}
