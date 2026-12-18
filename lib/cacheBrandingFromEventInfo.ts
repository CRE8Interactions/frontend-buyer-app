import type { EventInfo } from "@/app/e/[slug]/[shortcode]/tickets/event";
import { cacheEventBranding } from "@/lib/orgBrandingCache";

/** Seed session branding from the server-built ticket page (getCart omits org branding). */
export function cacheBrandingFromEventInfo(info: EventInfo) {
  cacheEventBranding(
    { seoUrl: info.slug, shortCode: info.code },
    {
      name: info.org.name,
      slug: info.org.slug,
      uuid: info.org.uuid,
      branding: {
        primaryColor: info.org.color,
        logo: info.org.logo ? { url: info.org.logo } : undefined,
      },
    },
  );
}