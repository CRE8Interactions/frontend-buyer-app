import { warmLiveCheckout } from "@/lib/warmLiveCheckout";

export type CheckoutRouter = {
  push: (href: string) => void;
  replace: (href: string) => void;
};

export function checkoutCartPath(cartId: string | number): string {
  return `/checkout/?cartId=${encodeURIComponent(String(cartId))}`;
}

/**
 * Enter checkout without a full document reload — keeps the purchase screen (or handoff overlay) visible until
 * `app/checkout/loading.tsx` can render. Optionally warms cart + payment while the pending UI still shows.
 */
export async function navigateToCheckoutCart(
  cartId: string | number,
  router: Pick<CheckoutRouter, "push">,
  opts?: { warm?: boolean },
): Promise<void> {
  if (opts?.warm !== false) {
    try {
      await warmLiveCheckout(cartId);
    } catch {
      /* Checkout page loads the cart on its own. */
    }
  }
  router.push(checkoutCartPath(cartId));
}