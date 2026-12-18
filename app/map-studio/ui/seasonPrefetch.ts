import { browserApiBase } from "@/lib/browserApiBase";

/* The seat page's three downloads (the seat map, the event, the event's ticket list), started as soon as the client bundle runs (SeasonPrefetchBootstrap),
   so they overlap with React boot. useSeasonSeats (SeasonSeatmap.tsx) takes them over when it starts; when there are none, or one failed, it asks the API itself as before.

   The requests are the same ones lib/api.ts makes (same addresses, same body), so the answers are the same. A signed-in buyer is left out: their requests carry their
   session, which this bootstrap does not have, so the page asks for them itself. */

export type SeasonPrefetch = { key: string; map: Promise<unknown>; ev: Promise<unknown>; groups: Promise<unknown> };

declare global {
  interface Window {
    __seasonPrefetch?: SeasonPrefetch;
    __playerMapIndex?: Promise<{ apiMaps?: Record<string, string> } | null>;
  }
}

/** Player venue index (api uuid → folder); started early so ?map=auto does not wait on it after inventory. */
export function playerMapIndexPromise(): Promise<{ apiMaps?: Record<string, string> } | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!window.__playerMapIndex) {
    window.__playerMapIndex = fetch("/maps-2d/apps/player/maps/index.json")
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return window.__playerMapIndex;
}

function hasSignedInUser() {
  try {
    const s = sessionStorage.getItem("user");
    if (!s) return false;
    const u = JSON.parse(s) as unknown;
    return Boolean(u && typeof u === "object" && Object.keys(u as object).length);
  } catch {
    return false;
  }
}

const readJson = async (r: Response) => {
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
};

/** Start the three API downloads for this game (idempotent per slug/code). */
export function startSeasonPrefetch(slug: string, code: string) {
  if (typeof window === "undefined") return;
  void playerMapIndexPromise();
  if (hasSignedInUser()) return;

  const base = browserApiBase();
  if (!base) return;

  const key = `${slug}/${code}`;
  if (window.__seasonPrefetch?.key === key) return;

  const ev = fetch(`${base}/events/${encodeURIComponent(slug)}/${encodeURIComponent(code)}/?code=`).then(readJson);
  const map = fetch(`${base}/events/seatmap/${encodeURIComponent(slug)}/${encodeURIComponent(code)}/`).then(readJson);
  const groups = ev.then((d: { event?: unknown }) =>
    fetch(`${base}/ticket-group/get-ticket-groups/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: d?.event,
        quantity: 0,
        offerIds: [],
        priceRange: [0, 500],
        accessCodes: [],
        accessible: false,
        sort: "price",
        returnLocked: true,
      }),
    }).then(readJson),
  );
  [ev, map, groups].forEach((p) => { p.catch(() => {}); });
  window.__seasonPrefetch = { key, map, ev, groups };
}

/** the downloads the page started for this game, once (a second load of the same game, after a code is entered, asks the API again) */
export function takeSeasonPrefetch(key: string): SeasonPrefetch | null {
  if (typeof window === "undefined") return null;
  const p = window.__seasonPrefetch;
  if (!p || p.key !== key) return null;
  window.__seasonPrefetch = undefined;
  return p;
}