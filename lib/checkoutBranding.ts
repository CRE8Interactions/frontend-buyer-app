import type { CSSProperties } from "react";
import { imageUrl, type ApiImage } from "@/lib/helpers";
import type { BrandingOrgInput, CachedBranding } from "@/lib/orgBrandingCache";

export const CHECKOUT_PLATFORM_ACCENT = "#1f419c";

const CHECKOUT_ACCENT_SNAPSHOT_PREFIX = "bt-checkout-accent:";

export type CheckoutAccentSnapshot = {
  primaryColor: string;
  logoSrc?: string | null;
  name?: string | null;
  orgSlug?: string | null;
};

export function saveCheckoutAccentSnapshot(
  paymentIntentId: string,
  snapshot: CheckoutAccentSnapshot,
): void {
  if (typeof sessionStorage === "undefined" || !paymentIntentId) return;
  const hex = snapshot.primaryColor?.trim();
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return;
  if (hex.toLowerCase() === CHECKOUT_PLATFORM_ACCENT) return;
  try {
    sessionStorage.setItem(
      `${CHECKOUT_ACCENT_SNAPSHOT_PREFIX}${paymentIntentId}`,
      JSON.stringify(snapshot),
    );
  } catch {
    /* storage full or private mode */
  }
}

export function readCheckoutAccentSnapshot(
  paymentIntentId: string | undefined,
): CheckoutAccentSnapshot | null {
  if (typeof sessionStorage === "undefined" || !paymentIntentId) return null;
  try {
    const raw = sessionStorage.getItem(
      `${CHECKOUT_ACCENT_SNAPSHOT_PREFIX}${paymentIntentId}`,
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CheckoutAccentSnapshot;
    const hex = parsed?.primaryColor?.trim();
    if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return null;
    return { ...parsed, primaryColor: hex };
  } catch {
    return null;
  }
}

export function checkoutAccentSnapshotToCached(
  snapshot: CheckoutAccentSnapshot,
): CachedBranding {
  return {
    slug: snapshot.orgSlug ?? null,
    name: snapshot.name ?? null,
    primaryColor: snapshot.primaryColor,
    logoSrc: snapshot.logoSrc ?? null,
  };
}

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

function checkoutBrandingMatchesOrg(
  org: BrandingOrgInput | null | undefined,
  cached: CachedBranding | null | undefined,
): boolean {
  if (!cached) return false;
  if (!org?.slug && !org?.uuid) return true;
  const slug = org.slug?.toLowerCase();
  const uuid = org.uuid?.toLowerCase();
  if (slug && cached.slug?.toLowerCase() === slug) return true;
  if (uuid && cached.uuid?.toLowerCase() === uuid) return true;
  return false;
}

/** Cart org logo first; session cache only when it belongs to the same org. */
export function checkoutLogo(
  org: BrandingOrgInput | null | undefined,
  cached?: CachedBranding | null,
  fallback = "/blocktickets-logo.svg",
): string {
  const inline = imageUrl(org?.branding?.logo ?? org?.image, "");
  if (inline) return inline;
  if (cached?.logoSrc && checkoutBrandingMatchesOrg(org as BrandingOrgInput, cached)) {
    return cached.logoSrc;
  }
  return imageUrl(null, fallback);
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