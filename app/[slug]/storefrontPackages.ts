import type { ApiImage } from "@/lib/helpers";
import { formatCurrency, formatEventWhen, imageUrl } from "@/lib/helpers";
import { packageSport } from "@/lib/packageSport";
import type { SeasonPass } from "./teams";

export type StorefrontPackage = {
  uuid?: string | null;
  name?: string | null;
  start?: string | null;
  end?: string | null;
  price?: number | string | null;
  description?: string | null;
  pricingTiers?: Array<{ price?: number | string | null; name?: string | null }> | null;
  category?: { name?: string | null } | null;
  sub_categories?: Array<{ name?: string | null }> | null;
  attractions?: Array<{ name?: string | null }> | null;
  venue?: { name?: string | null; slug?: string | null; timezone?: string | null } | null;
  image?: ApiImage | null;
};

export function packageListPrice(pkg?: StorefrontPackage | null): number | null {
  const tier = pkg?.pricingTiers?.[0]?.price;
  const tierNum = tier === null || tier === undefined || tier === "" ? NaN : Number(tier);
  if (Number.isFinite(tierNum)) return tierNum;
  const base = pkg?.price;
  const baseNum = base === null || base === undefined || base === "" ? NaN : Number(base);
  return Number.isFinite(baseNum) ? baseNum : null;
}

export function packageDateRange(pkg?: StorefrontPackage | null): string {
  const start = pkg?.start;
  const end = pkg?.end;
  if (!start || !end) return "";
  const tz = pkg?.venue?.timezone ?? undefined;
  const from = formatEventWhen(start, tz, "MMM D");
  const to = formatEventWhen(end, tz, "MMM D, YYYY");
  if (!from || !to) return "";
  return `${from} → ${to}`;
}

function formatListPrice(amount: number | null): string {
  if (amount == null || !Number.isFinite(amount)) return "—";
  return formatCurrency(amount);
}

export function mapStorefrontPackages(
  slug: string,
  packages: StorefrontPackage[] | null | undefined,
): SeasonPass[] {
  const rows = Array.isArray(packages) ? packages : [];
  return rows
    .filter((pkg) => String(pkg?.uuid || "").trim())
    .map((pkg) => {
      const uuid = String(pkg.uuid).trim();
      const sport = packageSport(pkg);
      const listPrice = packageListPrice(pkg);
      const cover = pkg.image ? imageUrl(pkg.image, "") : undefined;
      const venueName = pkg.venue?.name?.trim();
      const venueApiSlug = pkg.venue?.slug?.trim();
      return {
        sport: sport ?? null,
        title: String(pkg.name || "Season package").trim() || "Season package",
        href: `/${slug}/package/${uuid}/`,
        price: formatListPrice(listPrice),
        kicker: sport || "Season",
        range: packageDateRange(pkg),
        note: "",
        n: 1,
        unit: "season package",
        ...(cover ? { cover } : {}),
        ...(venueName ? { venues: [venueName] } : {}),
        ...(venueApiSlug ? { venueSlugs: [venueApiSlug] } : {}),
      };
    });
}