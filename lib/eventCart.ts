import axios from "axios";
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

/** Strapi event id for cart/checkout writes — matches main PremiumTicketing (`ev.id`). */
export function checkoutEventId(event: {
  id?: string | number | null;
  uuid?: string | null;
}): string | number {
  const id = event.id;
  if (id != null && id !== "") return id;
  const uuid = event.uuid;
  if (uuid != null && uuid !== "") return uuid;
  throw new Error("This event is not ready for checkout yet.");
}

function groupsForCart(selected: TicketGroup[]): TicketGroup[] {
  return cartTicketGroups(selected).map((g) => ({
    ...g,
    quantity: Number(g.quantity || 1),
  }));
}

export async function placeSeatedEventCart(
  event: { id?: string | number | null; uuid?: string | null },
  selected: TicketGroup[],
): Promise<{ cartId: string | number }> {
  const eventId = checkoutEventId(event);
  const ticketGroups = groupsForCart(selected);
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
    if (axios.isCancel(err)) throw err;
    throw checkoutHoldError(err);
  }
}

export async function placeGaEventCart(
  event: { id?: string | number | null; uuid?: string | null },
  ticketGroup: TicketGroup,
): Promise<{ cartId: string | number }> {
  const eventId = checkoutEventId(event);
  const group = {
    ...ticketGroup,
    quantity: Number(ticketGroup.quantity || 1),
  };
  try {
    const res = await placeGATicketsIntoCart({ eventId, ticketGroup: group });
    const cartId = cartIdFromResponse(res?.data);
    if (cartId == null) {
      throw new Error("Cart could not be created. Please try again.");
    }
    setStoredCart(cartId, Number(group.quantity) || 1);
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