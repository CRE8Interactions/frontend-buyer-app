/** Payload for POST /orders/process — matches production checkout. */
export function buildProcessOrderRequest<T extends object>(
  cart: T,
  paymentIntentId: string,
  marketingEmailOptIn?: boolean,
) {
  const nextCart = {
    ...cart,
    accessPassQuantity: null,
  } as Omit<T, "accessPassQuantity"> & { accessPassQuantity: null };
  return {
    cart: nextCart,
    paymentIntentId,
    trackingCode: null as string | null,
    ...(marketingEmailOptIn === undefined ? {} : { marketingEmailOptIn }),
  };
}