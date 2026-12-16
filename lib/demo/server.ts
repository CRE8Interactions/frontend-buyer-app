import { readFile } from "node:fs/promises";
import path from "node:path";
import { buildEvent, demoAllVenues, demoEventBySlug, demoEvents, demoOfferCodeForUuid, demoStorefront, demoVenuesFindOnSale, snapOf, SNAPSHOTS } from "./catalog";

/* The client demo build has no backend, so the pages that fill themselves on the server read the same snapshots the browser adapter serves (public/demo),
   with each game's own name, team and date laid over the snapshot of its venue (catalog.ts). */
const file = async (name: string) => JSON.parse(await readFile(path.join(process.cwd(), "public", "demo", name), "utf8"));
const last = (p: string) => p.split("?")[0].split("/").filter(Boolean).pop();
const bases = async () => Object.fromEntries(await Promise.all(SNAPSHOTS.map(async (c) => [c, await file(`event-${c}.json`)])));

export async function demoGet<T>(p: string): Promise<T | null> {
  try {
    if (/^\/events\/offers/.test(p)) {
      const uuid = new URLSearchParams(p.split("?")[1] || "").get("uuid") || "";
      const demoCode = demoOfferCodeForUuid(uuid);
      if (demoCode) return (await file(`offers-${demoCode}.json`)) as T;
      for (const c of SNAPSHOTS) if (((await file(`event-${c}.json`)) as { event?: { uuid?: string } })?.event?.uuid === uuid) return (await file(`offers-${c}.json`)) as T;
      return (await file(`offers-${SNAPSHOTS[1]}.json`)) as T;
    }
    const sf = /^\/organizations\/storefront\/([^/?]+)/.exec(p);
    if (sf) {
      const payload = demoStorefront(decodeURIComponent(sf[1]), await bases(), (await file("organizations-on-sale.json")) as never);
      return (payload as T) ?? null;
    }
    if (/^\/venues\/find-on-sale/.test(p)) return demoVenuesFindOnSale(await bases()) as T;
    if (/^\/venues(\?|$)/.test(p)) return demoAllVenues() as T;
    if (/^\/events\/seatmap\//.test(p)) return (await file(`seatmap-${snapOf(last(p))}.json`)) as T;
    const m = /^\/events\/([^/?]+)\/([^/?]+)(\?|$)/.exec(p);
    if (m) {
      const base = await file(`event-${snapOf(m[2])}.json`);
      const e = demoEventBySlug(decodeURIComponent(m[1]));
      return (e ? buildEvent(base, e) : base) as T;
    }
  } catch { /* a missing snapshot is the same as no backend */ }
  return null;
}
void demoEvents;
