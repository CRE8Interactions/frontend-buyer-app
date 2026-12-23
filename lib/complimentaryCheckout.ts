import { getCart, processFreeOrder } from "@/lib/api";
import {
  saveCheckoutLedgerSnapshot,
  type LedgerCart,
} from "@/lib/checkoutLedger";
import type { TicketGroup } from "@/stores/filtersStore";
import { warmLiveCheckout } from "@/lib/warmLiveCheckout";

/** Success route finishes the order when only cartId is present (post-login complimentary). */
export function complimentaryCheckoutSuccessUrl(cartId: string | number) {
  return `/checkout/checkout-success/?cartId=${encodeURIComponent(String(cartId))}`;
}

export function loginUrlForComplimentaryCheckout(cartId: string | number) {
  return `/login/?from=${encodeURIComponent(complimentaryCheckoutSuccessUrl(cartId))}`;
}

export function checkoutSuccessPath(paymentIntentId: string) {
  return `/checkout/checkout-success/?intentId=${encodeURIComponent(paymentIntentId)}`;
}

/** True when every selected ticket is a complimentary website offer (before or after place-cart). */
export function selectionIsComplimentaryWebsiteCart(
  selected: TicketGroup[],
): boolean {
  if (!selected.length) return false;
  return selected.every((ticket) => {
    if (ticket.free === true) return true;
    const offer = ticket.offer;
    return Boolean(
      offer &&
        typeof offer === "object" &&
        "freeOffer" in offer &&
        (offer as { freeOffer?: boolean }).freeOffer === true,
    );
  });
}

export async function completeComplimentaryCheckout(
  cartId: string | number,
  ledgerCart?: LedgerCart | null,
): Promise<string> {
  const processRes = await processFreeOrder({ cartId });
  const paymentIntentId = processRes.data?.paymentIntentId;
  if (!paymentIntentId) {
    throw new Error("We could not complete your order. Please try again.");
  }
  sessionStorage.setItem(
    "order",
    JSON.stringify({ id: processRes.data?.id }),
  );
  const intentId = String(paymentIntentId);
  let snapshot = ledgerCart ?? null;
  if (!snapshot) {
    try {
      const res = await getCart(String(cartId));
      if (res.data && typeof res.data === "object") {
        snapshot = res.data as LedgerCart;
      }
    } catch {
      /* cart may already be consumed */
    }
  }
  if (snapshot) saveCheckoutLedgerSnapshot(intentId, snapshot);
  return intentId;
}

/** After place-cart: paid carts go to checkout; complimentary carts require sign-in then checkout-success. */
type CheckoutRouter = {
  push: (href: string) => void;
  replace: (href: string) => void;
};

export async function routeAfterPlacingCart(opts: {
  cartId: string | number;
  isAuthenticated: boolean;
  router: CheckoutRouter;
  complimentary: boolean;
}) {
  const { cartId, isAuthenticated, router, complimentary } = opts;
  const id = String(cartId);

  if (complimentary) {
    if (!isAuthenticated) {
      window.location.href = loginUrlForComplimentaryCheckout(cartId);
      return;
    }
    const intentId = await completeComplimentaryCheckout(cartId);
    router.replace(checkoutSuccessPath(intentId));
    return;
  }

  if (isAuthenticated) {
    await warmLiveCheckout(cartId);
  }
  router.push(`/checkout/?cartId=${encodeURIComponent(id)}`);
}