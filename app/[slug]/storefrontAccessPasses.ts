import type { ApiImage } from "@/lib/helpers";
import { formatCurrency, formatEventWhen, imageUrl } from "@/lib/helpers";
import { packageListPrice } from "./storefrontPackages";
import type { SeasonPass } from "./teams";

export type StorefrontAccessPassTemplate = {
  uuid?: string | null;
  name?: string | null;
  price?: number | string | null;
  description?: string | null;
  onlineStart?: string | null;
  onlineEnd?: string | null;
  pricingTiers?: Array<{ price?: number | string | null; name?: string | null }> | null;
  artwork?: ApiImage | null;
  image?: ApiImage | null;
  venue?: { name?: string | null; slug?: string | null; timezone?: string | null } | null;
  events?: Array<{ start?: string | null }> | null;
};

function accessPassDateRange(t: StorefrontAccessPassTemplate): string {
  const tz = t.venue?.timezone ?? undefined;
  if (t.onlineStart || t.onlineEnd) {
    const from = t.onlineStart ? formatEventWhen(t.onlineStart, tz, "ddd, MMM D, YYYY") : "";
    const to = t.onlineEnd ? formatEventWhen(t.onlineEnd, tz, "ddd, MMM D, YYYY") : "";
    if (from && to) return `${from} → ${to}`;
    if (from) return from;
    if (to) return to;
  }
  const events = [...(t.events ?? [])].sort(
    (a, b) => +new Date(a.start ?? 0) - +new Date(b.start ?? 0),
  );
  if (!events.length) return "";
  const first = events[0]?.start;
  const last = events[events.length - 1]?.start;
  if (!first || !last) return "";
  const from = formatEventWhen(first, tz, "ddd, MMM D, YYYY");
  const to = formatEventWhen(last, tz, "ddd, MMM D, YYYY");
  if (!from || !to) return "";
  return `${from} → ${to}`;
}

function seasonProductKey(href: string): string {
  const m = /\/(package|access-pass)\/([^/]+)/.exec(href);
  return m ? `${m[1]}:${m[2]}` : href;
}

/** Org team page: append access passes; dedupe access-pass uuids. */
export function mergeSeasonPasses(
  packagesAndPasses: SeasonPass[],
  accessPasses: SeasonPass[],
): SeasonPass[] {
  const seen = new Set<string>();
  for (const row of packagesAndPasses) {
    const m = /\/access-pass\/([^/]+)/.exec(row.href);
    if (m) seen.add(m[1]);
  }
  const extra = accessPasses.filter((row) => {
    const m = /\/access-pass\/([^/]+)/.exec(row.href);
    if (!m) return true;
    if (seen.has(m[1])) return false;
    seen.add(m[1]);
    return true;
  });
  return [...packagesAndPasses, ...extra];
}

/** Legacy venue Packages tab: `get-venue-packages` + access passes, deduped by product id. */
export function mergeVenueSeasonProducts(
  packages: SeasonPass[],
  accessPasses: SeasonPass[],
): SeasonPass[] {
  const seen = new Set<string>();
  const out: SeasonPass[] = [];
  for (const row of [...packages, ...accessPasses]) {
    const key = seasonProductKey(row.href);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

function formatListPrice(amount: number | null): string {
  if (amount == null || !Number.isFinite(amount)) return "—";
  return formatCurrency(amount);
}

/** Org storefront access passes → season-tab cards (same surface as packages). */
export function mapStorefrontAccessPasses(
  slug: string,
  templates: StorefrontAccessPassTemplate[] | null | undefined,
): SeasonPass[] {
  const rows = Array.isArray(templates) ? templates : [];
  return rows
    .filter((t) => String(t?.uuid || "").trim())
    .map((t) => {
      const uuid = String(t.uuid).trim();
      const listPrice = packageListPrice(t);
      const coverSrc = t.image ?? t.artwork;
      const cover = coverSrc ? imageUrl(coverSrc, "") : undefined;
      const venueName = t.venue?.name?.trim();
      const venueApiSlug = t.venue?.slug?.trim();
      const games = Array.isArray(t.events) ? t.events.length : 0;
      const range = accessPassDateRange(t) || (games > 0 ? `${games} ${games === 1 ? "event" : "events"} included` : "");
      return {
        sport: null,
        title: String(t.name || "Access pass").trim() || "Access pass",
        href: `/${slug}/access-pass/${uuid}/`,
        price: formatListPrice(listPrice),
        kicker: "Access pass",
        range,
        note: String(t.description || "").trim(),
        n: games || 1,
        unit: "access pass",
        ...(cover ? { cover } : {}),
        ...(venueName ? { venues: [venueName] } : {}),
        ...(venueApiSlug ? { venueSlugs: [venueApiSlug] } : {}),
      };
    });
}