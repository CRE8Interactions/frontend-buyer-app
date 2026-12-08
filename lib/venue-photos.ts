import held from "./venue-photos.json";

/* The one place a venue's photograph is looked up, by the venue's slug. Nothing about a venue is written into a page or a component.
   1. The database hook: when VENUE_PHOTOS_URL is set, GET `${VENUE_PHOTOS_URL}/<slug>` is asked first and should answer `{ "url": "https://..." }` (404 when it has none).
   2. The table of photographs we hold today (venue-photos.json, slug to path or URL), used while no service is connected or when it has none.
   Returns undefined when there is no photograph; callers then draw their own fallback (the event's own image is a logo and is never used in its place). */
export async function venuePhoto(slug?: string | null): Promise<string | undefined> {
  if (!slug) return undefined;
  const base = process.env.VENUE_PHOTOS_URL?.replace(/\/$/, "");
  if (base) {
    try {
      const r = await fetch(`${base}/${encodeURIComponent(slug)}`, { next: { revalidate: 3600 } });
      if (r.ok) { const j = (await r.json()) as { url?: string }; if (j.url) return j.url; }
    } catch { /* the service being down must not break the page: fall through to the table */ }
  }
  return (held as Record<string, string>)[slug];
}
