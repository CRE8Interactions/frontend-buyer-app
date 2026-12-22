import type { CSSProperties } from "react";
import type { CachedBranding } from "@/lib/orgBrandingCache";

type OrgLike = {
  branding?: { primaryColor?: string; buttonColor?: string } | null;
  primaryColor?: string;
  brandColor?: string;
  accentColor?: string;
} | null | undefined;

function pickHex(hex?: string | null): string | undefined {
  if (hex && /^#[0-9a-f]{6}$/i.test(hex)) return hex;
  return undefined;
}

/** Team accent for checkout chrome — cart org first, then event org fallbacks. */
export function checkoutOrgPrimaryColor(...orgs: OrgLike[]): string | undefined {
  for (const org of orgs) {
    if (!org) continue;
    const hex =
      pickHex(org.branding?.primaryColor) ??
      pickHex(org.branding?.buttonColor) ??
      pickHex(org.primaryColor) ??
      pickHex(org.brandColor) ??
      pickHex(org.accentColor);
    if (hex) return hex;
  }
  return undefined;
}

/** Cart org fields first, then session/API branding when myCart omits nested org. */
export function checkoutAccentColor(
  orgs: (OrgLike | Record<string, unknown>)[],
  cached?: CachedBranding | null,
): string | undefined {
  return (
    checkoutOrgPrimaryColor(...(orgs as OrgLike[])) ??
    cached?.primaryColor ??
    undefined
  );
}

/** Primary buttons and accent controls on portaled checkout UI (outside ThemeFrame). */
export function checkoutDialogAccentStyle(
  primaryColor: string,
  onPrimary: string,
): CSSProperties {
  return {
    ["--h-accent" as string]: primaryColor,
    ["--h-accent-foreground" as string]: onPrimary,
    ["--h-accent-hover" as string]: `color-mix(in oklab, ${primaryColor} 84%, ${onPrimary} 16%)`,
    ["--h-accent-soft" as string]: `color-mix(in oklab, ${primaryColor} 14%, transparent)`,
    ["--h-accent-soft-hover" as string]: `color-mix(in oklab, ${primaryColor} 20%, transparent)`,
    ["--h-check-fg" as string]: onPrimary,
  };
}