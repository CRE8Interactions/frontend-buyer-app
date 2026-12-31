import { getFlexPack } from "@/lib/api";
import { checkoutOrgPrimaryColor } from "@/lib/checkoutBranding";
import type { FlexPackQuoteInput } from "@/lib/flexPackFees";
import { flexPackPriceIncludesTaxesAndFees } from "@/lib/flexPackPrice";
import { mergeCheckoutProductOrganization } from "@/lib/mergeCheckoutProductOrganization";

type FlexPackOnCart = FlexPackQuoteInput & {
  uuid?: string;
  organization?: Record<string, unknown> | null;
};

/**
 * Cart `flex_pack` often omits org tax/fee config that `get-flex-pack` returns.
 * Merge those fields so checkout copy matches the flex product page.
 */
export async function enrichCartFlexPackPricing<
  T extends { flex_pack?: FlexPackOnCart | null },
>(cart: T): Promise<T> {
  const flex = cart.flex_pack;
  if (!flex) return cart;

  const uuid = typeof flex.uuid === "string" ? flex.uuid : undefined;
  if (!uuid) return cart;

  const needsPricing = !flexPackPriceIncludesTaxesAndFees(flex);
  const needsBranding = !checkoutOrgPrimaryColor(
    flex.organization as Parameters<typeof checkoutOrgPrimaryColor>[0],
  );
  if (!needsPricing && !needsBranding) return cart;

  try {
    const res = await getFlexPack(uuid);
    const raw = res.data as FlexPackOnCart | FlexPackOnCart[] | null;
    const full = Array.isArray(raw) ? raw[0] : raw;
    if (!full) return cart;

    const merged: FlexPackOnCart = {
      ...flex,
      customFees: flex.customFees ?? full.customFees,
      custom_fees: flex.custom_fees ?? full.custom_fees,
      organization: mergeCheckoutProductOrganization(
        flex.organization ?? undefined,
        (full.organization as Record<string, unknown> | undefined) ?? undefined,
      ),
    };

    if (!needsBranding && !flexPackPriceIncludesTaxesAndFees(merged)) return cart;
    return { ...cart, flex_pack: merged };
  } catch {
    return cart;
  }
}