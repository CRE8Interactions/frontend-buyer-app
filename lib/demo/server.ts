import { readFile } from "node:fs/promises";
import path from "node:path";
import { buildEvent, demoBrowseList, demoEventBySlug, demoEvents, demoOrgs, snapOf, SNAPSHOTS } from "./catalog";

/* The client demo build has no backend, so the pages that fill themselves on the server read the same snapshots the browser adapter serves (public/demo),
   with each game's own name, team and date laid over the snapshot of its venue (catalog.ts). */
const file = async (name: string) => JSON.parse(await readFile(path.join(process.cwd(), "public", "demo", name), "utf8"));
const last = (p: string) => p.split("?")[0].split("/").filter(Boolean).pop();
const bases = async () => Object.fromEntries(await Promise.all(SNAPSHOTS.map(async (c) => [c, await file(`event-${c}.json`)])));

export async function demoGet<T>(p: string): Promise<T | null> {
  try {
    if (/^\/events\/offers/.test(p)) {
      const uuid = new URLSearchParams(p.split("?")[1] || "").get("uuid");
      for (const c of SNAPSHOTS) if (((await file(`event-${c}.json`)) as { event?: { uuid?: string } })?.event?.uuid === uuid) return (await file(`offers-${c}.json`)) as T;
      return (await file(`offers-${SNAPSHOTS[1]}.json`)) as T;
    }
    const sf = /^\/organizations\/storefront\/([^/?]+)/.exec(p);
    if (sf) {
      const orgs = demoOrgs((await file("organizations-on-sale.json")) as never) as unknown as { slug: string; name: string; image?: unknown; homeVenue?: unknown }[];
      const org = orgs.find((o) => o.slug === decodeURIComponent(sf[1]));
      if (!org) return null;
      const b = await bases();
      const events = demoBrowseList(b).filter((e) => e.organization?.name === org.name);
      const venues = [org.homeVenue, ...events.map((e) => e.venue)].filter(Boolean);
      return { organization: { name: org.name, image: org.image }, venues: [...new Map((venues as { name: string }[]).map((v) => [v.name, v])).values()], events, flexPacks: [], packages: [] } as T;
    }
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
