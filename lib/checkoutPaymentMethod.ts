import type {
  Stripe,
  StripeElements,
  PaymentIntent,
  PaymentMethod,
  ConfirmationToken,
} from "@stripe/stripe-js";

const PAYMENT_METHOD_SNAPSHOT_PREFIX = "bt-checkout-payment-method:";
const PAYMENT_METHOD_ID_SNAPSHOT_PREFIX = "bt-checkout-payment-method-id:";

/** Written at checkout from Stripe.js (not the orders API). */
export type CheckoutPaymentMethodSnapshot = {
  last4?: string;
  cardBrand?: string;
  paymentMethodType?: string;
};

export type CheckoutPaymentMethodIdSnapshot = {
  paymentMethodId: string;
  stripeUsesConnectedAccount: boolean;
  connectedAccountId?: string;
};

export function paymentMethodIdFromPaymentIntent(
  paymentIntent: PaymentIntent | undefined | null,
): string | undefined {
  const pm = paymentIntent?.payment_method;
  if (!pm) return undefined;
  return typeof pm === "string" ? pm : pm.id;
}

export function saveCheckoutPaymentMethodSnapshot(
  paymentIntentId: string,
  snapshot: CheckoutPaymentMethodSnapshot,
): void {
  if (typeof sessionStorage === "undefined" || !paymentIntentId) return;
  if (!snapshot.last4 && !snapshot.cardBrand && !snapshot.paymentMethodType) {
    return;
  }
  try {
    sessionStorage.setItem(
      `${PAYMENT_METHOD_SNAPSHOT_PREFIX}${paymentIntentId}`,
      JSON.stringify(snapshot),
    );
  } catch {
    /* storage full or private mode */
  }
}

export function saveCheckoutPaymentMethodIdSnapshot(
  paymentIntentId: string,
  snapshot: CheckoutPaymentMethodIdSnapshot,
): void {
  if (typeof sessionStorage === "undefined" || !paymentIntentId) return;
  if (!snapshot.paymentMethodId) return;
  try {
    sessionStorage.setItem(
      `${PAYMENT_METHOD_ID_SNAPSHOT_PREFIX}${paymentIntentId}`,
      JSON.stringify(snapshot),
    );
  } catch {
    /* storage full or private mode */
  }
}

export function readCheckoutPaymentMethodSnapshot(
  paymentIntentId: string | undefined,
): CheckoutPaymentMethodSnapshot | null {
  if (typeof sessionStorage === "undefined" || !paymentIntentId) return null;
  try {
    const raw = sessionStorage.getItem(
      `${PAYMENT_METHOD_SNAPSHOT_PREFIX}${paymentIntentId}`,
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CheckoutPaymentMethodSnapshot;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function readCheckoutPaymentMethodIdSnapshot(
  paymentIntentId: string | undefined,
): CheckoutPaymentMethodIdSnapshot | null {
  if (typeof sessionStorage === "undefined" || !paymentIntentId) return null;
  try {
    const raw = sessionStorage.getItem(
      `${PAYMENT_METHOD_ID_SNAPSHOT_PREFIX}${paymentIntentId}`,
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CheckoutPaymentMethodIdSnapshot;
    if (!parsed?.paymentMethodId) return null;
    return parsed;
  } catch {
    return null;
  }
}

function snapshotFromPaymentPreview(
  preview: ConfirmationToken.PaymentMethodPreview | undefined | null,
): CheckoutPaymentMethodSnapshot | null {
  if (!preview) return null;
  const last4 = preview.card?.last4;
  const paymentMethodType = String(preview.type ?? "").trim() || undefined;
  if (!last4 && !paymentMethodType) return null;
  return {
    ...(last4 ? { last4, cardBrand: preview.card?.brand } : {}),
    paymentMethodType,
  };
}

function snapshotFromPaymentMethod(
  paymentMethod: PaymentMethod | null | undefined,
): CheckoutPaymentMethodSnapshot | null {
  if (!paymentMethod) return null;
  const last4 = paymentMethod.card?.last4;
  const paymentMethodType = String(paymentMethod.type ?? "").trim() || undefined;
  if (!last4 && !paymentMethodType) return null;
  return {
    ...(last4
      ? { last4, cardBrand: paymentMethod.card?.brand }
      : {}),
    paymentMethodType,
  };
}

function cardFromPaymentIntent(
  paymentIntent: PaymentIntent | undefined,
): CheckoutPaymentMethodSnapshot | null {
  if (!paymentIntent) return null;
  const pm = paymentIntent.payment_method;
  if (pm && typeof pm === "object") {
    return snapshotFromPaymentMethod(pm as PaymentMethod);
  }
  const charge = (
    paymentIntent as PaymentIntent & {
      latest_charge?:
        | {
            payment_method_details?: {
              card?: { last4?: string; brand?: string };
            };
          }
        | string
        | null;
    }
  ).latest_charge as
    | {
        payment_method_details?: {
          card?: { last4?: string; brand?: string };
        };
      }
    | undefined;
  if (charge && typeof charge === "object") {
    const card = charge.payment_method_details?.card;
    if (card?.last4) {
      return {
        last4: card.last4,
        cardBrand: card.brand,
        paymentMethodType: "card",
      };
    }
  }
  return null;
}

/**
 * After `elements.submit()`, read last4 from the Payment Element (PaymentIntent
 * flow). `createConfirmationToken` exposes `payment_method_preview`; plain
 * `createPaymentMethod` often fails when Elements already have a client secret.
 */
export async function cardDetailsFromPaymentElements(
  stripe: Stripe,
  elements: StripeElements,
): Promise<{
  snapshot: CheckoutPaymentMethodSnapshot | null;
  paymentMethodId?: string;
}> {
  try {
    const tokenResult = await stripe.createConfirmationToken({ elements });
    if (!tokenResult.error && tokenResult.confirmationToken) {
      const fromToken = snapshotFromPaymentPreview(
        tokenResult.confirmationToken.payment_method_preview,
      );
      if (fromToken?.last4) {
        return { snapshot: fromToken };
      }
    }

    const pmResult = await stripe.createPaymentMethod({ elements });
    if (!pmResult.error && pmResult.paymentMethod) {
      const snapshot = snapshotFromPaymentMethod(pmResult.paymentMethod);
      if (snapshot) {
        return {
          snapshot,
          paymentMethodId: pmResult.paymentMethod.id,
        };
      }
    }
  } catch {
    /* fall through */
  }
  return { snapshot: null };
}

/** When Stripe returns an expanded payment_method on the intent (uncommon on the client). */
export async function cardDetailsFromPaymentIntent(
  stripe: Stripe,
  paymentIntent: PaymentIntent | undefined,
  clientSecret?: string,
): Promise<CheckoutPaymentMethodSnapshot | null> {
  const direct = cardFromPaymentIntent(paymentIntent);
  if (direct) return direct;

  let pi = paymentIntent;
  if (clientSecret) {
    const retrieved = await stripe.retrievePaymentIntent(clientSecret);
    if (!retrieved.error) pi = retrieved.paymentIntent;
  }

  return cardFromPaymentIntent(pi);
}

export function persistCheckoutPaymentHandoff(
  paymentIntentId: string,
  handoff: {
    card: CheckoutPaymentMethodSnapshot | null;
    paymentMethodId?: string;
    stripeUsesConnectedAccount: boolean;
    connectedAccountId?: string | null;
  },
): void {
  if (handoff.paymentMethodId) {
    saveCheckoutPaymentMethodIdSnapshot(paymentIntentId, {
      paymentMethodId: handoff.paymentMethodId,
      stripeUsesConnectedAccount: handoff.stripeUsesConnectedAccount,
      connectedAccountId:
        String(handoff.connectedAccountId ?? "").trim() || undefined,
    });
  }
  if (handoff.card && (handoff.card.last4 || handoff.card.paymentMethodType)) {
    saveCheckoutPaymentMethodSnapshot(paymentIntentId, handoff.card);
  }
}

export type CheckoutSuccessOrderLike = Record<string, unknown> & {
  last4?: string;
  cardBrand?: string;
  brand?: string;
  paymentMethodType?: string;
  paymentOption?: string;
  paymentIntentId?: string;
};

export function checkoutPaymentIntentId(
  order: CheckoutSuccessOrderLike | null | undefined,
  urlIntentId?: string,
): string | undefined {
  const fromOrder = String(order?.paymentIntentId ?? "").trim();
  const fromUrl = String(urlIntentId ?? "").trim();
  return fromOrder || fromUrl || undefined;
}

/** Prefer API order fields; fall back to checkout session snapshot from payment step. */
export function orderWithCheckoutPaymentMethod(
  order: CheckoutSuccessOrderLike,
  paymentIntentId?: string,
): CheckoutSuccessOrderLike {
  const intentKey = checkoutPaymentIntentId(order, paymentIntentId);
  const snap = readCheckoutPaymentMethodSnapshot(intentKey);
  if (!snap) return order;

  const hasApiLast4 = Boolean(order.last4);
  const hasApiType = String(order.paymentMethodType ?? "").trim();

  if (hasApiLast4 && hasApiType) return order;

  return {
    ...order,
    last4: hasApiLast4 ? order.last4 : snap.last4,
    cardBrand: order.cardBrand ?? snap.cardBrand,
    brand: order.brand ?? snap.cardBrand,
    paymentMethodType: hasApiType
      ? order.paymentMethodType
      : snap.paymentMethodType ?? order.paymentMethodType,
  };
}

/** Success page: session snapshot only (no server / no retrievePaymentMethod). */
export function hydrateOrderWithCheckoutPaymentHandoff(
  order: CheckoutSuccessOrderLike,
  urlIntentId?: string,
): CheckoutSuccessOrderLike {
  return orderWithCheckoutPaymentMethod(order, urlIntentId);
}