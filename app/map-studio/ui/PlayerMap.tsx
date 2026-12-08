"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import useSeatmapStore from "@/stores/seatmapStore";
import type { TicketGroup } from "@/stores/filtersStore";
import type { PriceRange } from "./SeasonSeatmap";

/* The WebGL map player in the seat scene's map slot, with its cart copied into the same seat store the scene reads. A copy of the bridge in
   the old player-test page (removed 2026-11-29, kept in backups/removed-test-pages-2026-11-29.zip), for our own space; the player itself is the shared program in public/maps-2d. */

type Line = { key: string; type: "seat" | "ga"; sectionId: string; seatIds?: string[]; quantity: number; price: number };
type Tier = { id: string; price: number };
type Sec = { id: string; name: string; ga: boolean; killed?: boolean; rowIds: string[] };
type Api = {
  getState: () => { seats: number; cart: Line[] };
  map: () => { sections: Sec[]; rowById: Map<string, { seats: string[]; sectionId: string; number: string }>; seatById: Map<string, { number: string; rowNumber: string; sectionId: string }>; sectionById: Map<string, Sec> };
  store: () => { cart: Map<string, Line>; inventory: { offers: Record<string, { tiers: Tier[] }>; assignments: Record<string, string>; rules: Record<string, { groupSize: number }> }; status: (id: string) => string; unit: (id: string) => string[]; addSeat: (id: string, tier: string) => void };
  refresh: () => void;
  showSection: (id: string) => void;
  setContext?: (ctx: { seasonGames?: number }) => void;
  setPartySize?: (n: number) => void;
  setPriceRange?: (lo?: number, hi?: number) => void;
};

const frameApi = (f: HTMLIFrameElement | null) => (f?.contentWindow as (Window & { maps2d?: Api }) | null)?.maps2d;
const dollars = (cents: number) => cents / 100;
const lowTier = (a: Api, id: string) => { const o = a.store().inventory.offers[a.store().inventory.assignments[id]]; return o?.tiers[0]; };


/** the player as the scene's map: gives back what SeasonScene takes (mapSlot, phase, levels and the three callbacks) */
export function usePlayerMap(venue: string | undefined) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [phase, setPhase] = useState<"loading" | "ready">("loading");
  const [levels, setLevels] = useState<{ price: number; seats: number }[]>([]);
  const on = venue !== undefined;
  const partyRef = useRef(0);
  const rangeRef = useRef<PriceRange>(null);
  /* the bridge: player cart -> seat store, and seat store removals -> player cart */
  useEffect(() => {
    if (!on) return;
    let sig = "";
    let writing = false;
    const toGroups = (a: Api, cart: Line[]): TicketGroup[] => {
      const m = a.map();
      return cart.flatMap((l) => {
        const sec = m.sectionById.get(l.sectionId);
        if (l.type === "ga") return [{ GA: true, id: l.key, sectionId: l.sectionId, sectionName: sec?.name, quantity: l.quantity, price: dollars(l.price) } as TicketGroup];
        return (l.seatIds ?? []).map((id) => {
          const s = m.seatById.get(id);
          return { GA: false, id, seatId: id, seatNumber: s?.number, sectionId: l.sectionId, sectionName: sec?.name, rowName: s?.rowNumber, rowNumber: s?.rowNumber, price: dollars(l.price), quantity: 1 } as TicketGroup;
        });
      });
    };
    const tick = window.setInterval(() => {
      const a = frameApi(frame.current);
      if (!a) return;
      let st;
      try { st = a.getState(); } catch { return; }
      if (!st.seats) return;
      if (phase !== "ready") { a.setPartySize?.(partyRef.current); const r = rangeRef.current; if (r) a.setPriceRange?.(Math.round(r.lo * 100), Math.round(r.hi * 100)); }
      if (phase !== "ready") {
        setPhase("ready");
        const by = new Map<number, number>();
        const inv = a.store().inventory;
        for (const [id, o] of Object.entries(inv.assignments)) if (a.store().status(id) === "available" && inv.offers[o]?.tiers[0]) { const p = dollars(inv.offers[o].tiers[0].price); by.set(p, (by.get(p) ?? 0) + 1); }
        setLevels([...by.entries()].sort((x, y) => x[0] - y[0]).map(([price, seats]) => ({ price, seats })));
      }
      const next = JSON.stringify(st.cart.map((l) => [l.key, l.seatIds, l.quantity]));
      if (next === sig) return;
      sig = next;
      writing = true;
      useSeatmapStore.getState().setSelectedFromMap(toGroups(a, st.cart));
      writing = false;
    }, 250);
    const unsub = useSeatmapStore.subscribe((s, prev) => {
      if (writing || s.selectedFromMap === prev.selectedFromMap) return;
      const a = frameApi(frame.current);
      if (!a) return;
      const kept = new Set(s.selectedFromMap.map((g) => String(g.seatId ?? g.id)));
      const keptSections = new Set(s.selectedFromMap.filter((g) => g.GA).map((g) => String(g.sectionId)));
      let changed = false;
      for (const [key, l] of [...a.store().cart]) {
        const gone = l.type === "ga" ? !keptSections.has(l.sectionId) : (l.seatIds ?? []).some((id) => !kept.has(id));
        if (gone) { a.store().cart.delete(key); changed = true; }
      }
      if (changed) { sig = ""; a.refresh(); }
    });
    return () => { window.clearInterval(tick); unsub(); useSeatmapStore.getState().setSelectedFromMap([]); };
  }, [phase]);

  /* "Find the best": the tidiest run of open seats side by side (one price, no group rule) that is long enough, in the price range; its middle seats go in the cart */
  const findSeats = useCallback((party: number, range: PriceRange) => {
    const a = frameApi(frame.current);
    if (!a) return false;
    const m = a.map(), st = a.store();
    type Run = { ids: string[]; price: number; sectionId: string };
    const runs: Run[] = [];
    for (const row of m.rowById.values()) {
      if (m.sectionById.get(row.sectionId)?.ga || m.sectionById.get(row.sectionId)?.killed) continue;
      let cur: string[] = [], offer = "";
      const flush = () => { if (cur.length >= party) { const t = lowTier(a, cur[0]); if (t) runs.push({ ids: cur, price: dollars(t.price), sectionId: row.sectionId }); } cur = []; offer = ""; };
      for (const id of row.seats) {
        const o = st.inventory.assignments[id];
        const ok = o && st.status(id) === "available" && st.unit(id).length === 1;
        if (!ok) { flush(); continue; }
        if (cur.length && o !== offer) flush();
        offer = o; cur.push(id);
      }
      flush();
    }
    const best = runs.filter((r) => !range || (r.price >= range.lo && r.price <= range.hi)).sort((x, y) => x.ids.length - y.ids.length)[0];
    if (!best) return false;
    const start = Math.floor((best.ids.length - party) / 2);
    st.cart.clear();
    for (const id of best.ids.slice(start, start + party)) st.addSeat(id, lowTier(a, id)!.id);
    a.refresh();
    a.showSection(best.sectionId);
    return true;
  }, []);

  const onRange = useCallback((r: PriceRange) => {
    rangeRef.current = r;
    const a = frameApi(frame.current);
    if (r) a?.setPriceRange?.(Math.round(r.lo * 100), Math.round(r.hi * 100)); else a?.setPriceRange?.();
  }, []);
  const onParty = useCallback((n: number) => { partyRef.current = n; frameApi(frame.current)?.setPartySize?.(n); }, []);


  const slot = on ? (
    <iframe ref={frame} title="Choose your seats" src={`/maps-2d/apps/experience/index.html${venue && venue !== "default" ? `?venue=${encodeURIComponent(venue)}` : ""}`} className="absolute inset-0 h-full w-full border-0" />
  ) : null;
  return { on, mapSlot: slot, phase, levels, findSeats, onParty, onRange };
}
