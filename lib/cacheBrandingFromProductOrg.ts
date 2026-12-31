import { checkoutOrgPrimaryColor } from "@/lib/checkoutBranding";
import {
  cacheOrgBranding,
  type BrandingOrgInput,
} from "@/lib/orgBrandingCache";

/** Seed session branding when a product API returns `organization`. */
export function cacheBrandingFromProductOrg(
  organization?: BrandingOrgInput | null,
) {
  if (!organization || !checkoutOrgPrimaryColor(organization)) return null;
  return cacheOrgBranding(organization);
}