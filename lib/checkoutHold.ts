/** Checkout hold timer in the UI (not myCart remainingTime). */
export const CHECKOUT_HOLD_SECONDS = 10 * 60;

export function checkoutHoldSeconds(): number {
  return CHECKOUT_HOLD_SECONDS;
}