"use client";

import { useEffect, useState } from "react";

/* The 3D view's stills of a seat (the pictures the listing cards, the pick card and the checkout show), made by the map player and kept for the page's life. The player writes
   them here as it makes them; the checkout, which opens after the player has gone, reads them back, so the picture of the seat the buyer chose is the one they already saw. */
const norm = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");

export const stills = new Map<string, Promise<string | null>>();
export const stillKey = (section: string, seat?: { row: string; number: string }, hires = false) => (seat ? `${norm(section)}|${norm(seat.row)}|${seat.number}` : norm(section)) + (hires ? "|hi" : "");

/** the seat numbers of an order line ("3–4", "3, 4, 5", "7") */
export function seatNumbers(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(/,\s*/)) {
    const m = part.trim().match(/^(\d+)\s*[–-]\s*(\d+)$/);
    if (m) for (let n = Number(m[1]); n <= Number(m[2]) && out.length < 80; n++) out.push(String(n));
    else if (part.trim()) out.push(part.trim());
  }
  return out;
}

/** the still of the view from the middle seat of an order line, when the player has made it (null until then, and when it never did) */
export function useSeatStill(section: string, row: string, seats: string): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const nums = seatNumbers(seats), mid = nums[Math.floor((nums.length - 1) / 2)];
    const seat = mid ? { row, number: mid } : undefined;
    const p = (seat ? stills.get(stillKey(section, seat, true)) : undefined) ?? (seat ? stills.get(stillKey(section, seat)) : undefined) ?? stills.get(stillKey(section)); // the high-resolution one when the player has made it
    if (!p) { setUrl(null); return; }
    let live = true;
    p.then((u) => { if (live) setUrl(u); });
    return () => { live = false; };
  }, [section, row, seats]);
  return url;
}
