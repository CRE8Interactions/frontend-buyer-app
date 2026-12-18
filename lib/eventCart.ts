import {
  placeGATicketsIntoCart,
  placeTicketsIntoCart,
} from "@/lib/api";
import { cartTicketGroups } from "@/lib/listingSelection";
import { setStoredCart } from "@/lib/cart";
import { checkoutHoldError } from "@/lib/mapSelection";
import type { TicketGroup } from "@/stores/filtersStore";

export function cartIdFromResponse(data: unknown): string | number | null {
  if (!data || typeof data !== "object") return null;
  const record = data as { cartId?: string | number; id?: string | number };
  return record.cartId ?? record.id ?? null;
}

export async function placeSeatedEventCart(
  eventId: string | number,
  selected: TicketGroup[],
): Promise<{ cartId: string | number }> {
  const ticketGroups = cartTicketGroups(selected);
  try {
    const res = await placeTicketsIntoCart({ eventId, ticketGroups });
    const cartId = cartIdFromResponse(res?.data);
    if (cartId == null) {
      throw new Error("Cart could not be created. Please try again.");
    }
    const qty = ticketGroups.reduce(
      (sum, g) => sum + Number(g.quantity || 1),
      0,
    );
    setStoredCart(cartId, qty || 1);
    return { cartId };
  } catch (err) {
    throw checkoutHoldError(err);
  }
}

export async function placeGaEventCart(
  eventId: string | number,
  ticketGroup: TicketGroup,
): Promise<{ cartId: string | number }> {
  try {
    const res = await placeGATicketsIntoCart({ eventId, ticketGroup });
    const cartId = cartIdFromResponse(res?.data);
    if (cartId == null) {
      throw new Error("Cart could not be created. Please try again.");
    }
    setStoredCart(cartId, Number(ticketGroup.quantity || 1) || 1);
    return { cartId };
  } catch (err) {
    throw checkoutHoldError(err);
  }
}

export function liveCheckoutEnabled() {
  return (
    Boolean(process.env.NEXT_PUBLIC_API) &&
    process.env.NEXT_PUBLIC_DEMO !== "true"
  );
}