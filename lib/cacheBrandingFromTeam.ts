import { cacheOrgBranding } from "@/lib/orgBrandingCache";

/** Seed session org branding from a loaded team storefront (browse / team / venue hub). */
export function cacheBrandingFromTeam(team: {
  slug: string;
  name: string;
  color: string;
  logo?: string;
}) {
  const hex = team.color?.trim();
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return null;
  return cacheOrgBranding({
    slug: team.slug,
    name: team.name,
    branding: {
      primaryColor: hex,
      logo: team.logo ? { url: team.logo } : undefined,
    },
  });
}