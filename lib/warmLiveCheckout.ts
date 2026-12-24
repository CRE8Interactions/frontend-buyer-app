import { getCart, getPaymentIntent, resolveFundraisingCampaign } from "@/lib/api";
import { isLoggedIn } from "@/lib/auth";
import { countCartItems, setStoredCart } from "@/lib/cart";
import {
  buildFundraisingPayload,
  buildPaymentIntentRequest,
  createInitialFundraisingSelection,
  getCartFundraisingContext,
  type FundraisingSelection,
} from "@/lib/fundraisingCheckout";

export const CHECKOUT_WARM_STORAGE_KEY = "bt_checkout_warm";
const WARM_TTL_MS = 120_000;

export type CheckoutWarmSnapshot = {
  cartId: string | number;
  cart: Record<string, unknown>;
  event: Record<string, unknown> | null;
  clientSecret: string;
  intentId: string;
  stripeAccountContext: string | null;
  paymentConnectedAccountId: string | null | undefined;
  fundraisingCampaign: Record<string, unknown> | null;
  fundraisingSelection: FundraisingSelection;
  warmedAt: number;
  /** Logged-out guest checkout: cart + fundraising only until guest confirms. */
  cartOnly?: boolean;
};

type CartLike = Record<string, unknown>;

export function readCheckoutWarm(
  cartId: string | number | null | undefined,
): CheckoutWarmSnapshot | null {
  if (typeof window === "undefined" || cartId == null) return null;
  try {
    const raw = sessionStorage.getItem(CHECKOUT_WARM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CheckoutWarmSnapshot;
    if (String(parsed.cartId) !== String(cartId)) return null;
    if (Date.now() - parsed.warmedAt > WARM_TTL_MS) return null;
    if (!parsed.cart) return null;
    if (parsed.cartOnly) return parsed;
    if (!parsed.clientSecret || !parsed.intentId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearCheckoutWarm() {
  if (typeof window !== "undefined") {
    sessionStorage.removeItem(CHECKOUT_WARM_STORAGE_KEY);
  }
}

function loadedKey(cartId: string | number) {
  return `bt_checkout_loaded_${cartId}`;
}

function trackedKey(cartId: string | number) {
  return `bt_checkout_tracked_${cartId}`;
}

/** Checkout finished hydrating this cart (warm or cold) — skip duplicate API on remount. */
export function isCheckoutSessionLoaded(cartId: string | number) {
  if (typeof window === "undefined") return false;
  return sessionStorage.getItem(loadedKey(cartId)) === "1";
}

export function markCheckoutSessionLoaded(cartId: string | number) {
  if (typeof window !== "undefined") {
    sessionStorage.setItem(loadedKey(cartId), "1");
  }
}

export function clearCheckoutSessionMarkers(cartId?: string | number | null) {
  if (typeof window === "undefined" || cartId == null) return;
  sessionStorage.removeItem(loadedKey(cartId));
  sessionStorage.removeItem(trackedKey(cartId));
}

/** Begin-checkout / cart-session track once per cart per tab session. */
export function consumeCheckoutTrackOnce(cartId: string | number) {
  if (typeof window === "undefined") return true;
  const key = trackedKey(cartId);
  if (sessionStorage.getItem(key) === "1") return false;
  sessionStorage.setItem(key, "1");
  return true;
}

function resolveCheckoutEventData(cartData: CartLike) {
  if (cartData.package) {
    const events = (cartData.package as { events?: Array<Record<string, unknown>> })
      .events;
    return [...(events || [])].sort((a, b) =>
      String(a.start || "").localeCompare(String(b.start || "")),
    )[0] ?? null;
  }
  if (cartData.access_pass_template) {
    const events = (
      cartData.access_pass_template as {
        events?: Array<Record<string, unknown>>;
      }
    ).events;
    return [...(events || [])].sort((a, b) =>
      String(a.start || "").localeCompare(String(b.start || "")),
    )[0] ?? null;
  }
  return (cartData.event as Record<string, unknown> | null | undefined) ?? null;
}

function connectedAccountIdForCart(
  cartData: CartLike,
  eventData: Record<string, unknown> | null,
) {
  const isProd =
    process.env.NEXT_PUBLIC_CLIENT_ENV === "production" ||
    process.env.NODE_ENV === "production";
  if (cartData.flex_pack) {
    const org = cartData.flex_pack as {
      organization?: {
        connected_account_id?: string;
        test_connected_account_id?: string;
      };
    };
    return isProd
      ? org.organization?.connected_account_id
      : org.organization?.test_connected_account_id;
  }
  if (cartData.access_pass_template) {
    const org = (
      cartData.access_pass_template as {
        organization?: {
          connected_account_id?: string;
          test_connected_account_id?: string;
        };
      }
    ).organization;
    return isProd
      ? org?.connected_account_id
      : org?.test_connected_account_id;
  }
  const org = eventData?.organization as
    | {
        connected_account_id?: string;
        test_connected_account_id?: string;
      }
    | undefined;
  return isProd ? org?.connected_account_id : org?.test_connected_account_id;
}

/** Place-cart follow-up: load cart (+ payment intent when signed in) for checkout. */
export async function warmLiveCheckout(
  cartId: string | number,
  options?: { includeIntent?: boolean },
): Promise<CheckoutWarmSnapshot> {
  const includeIntent = options?.includeIntent ?? isLoggedIn();
  const res = await getCart(String(cartId));
  const cartData = res.data as CartLike | null;
  if (!cartData?.id) throw new Error("cart_missing");

  const itemCount = countCartItems(cartData as never);
  if (itemCount > 0) {
    setStoredCart(cartData.id as string | number, itemCount);
  }

  const eventData = resolveCheckoutEventData(cartData);
  if (
    !cartData.flex_pack &&
    !cartData.access_pass_template &&
    !cartData.package &&
    !eventData
  ) {
    throw new Error("event_missing");
  }

  let resolvedCampaign: Record<string, unknown> | null = null;
  try {
    const resolveContext = getCartFundraisingContext(cartData as never);
    if (resolveContext.organizationUUID) {
      const resolveRes = await resolveFundraisingCampaign(resolveContext);
      resolvedCampaign =
        (resolveRes.data?.campaign as Record<string, unknown>) || null;
    }
  } catch {
    /* optional */
  }

  const initial = createInitialFundraisingSelection(resolvedCampaign as never);
  const paymentConnectedAccountId = connectedAccountIdForCart(
    cartData,
    eventData,
  );

  let clientSecret = "";
  let intentId = "";
  let stripeAccountContext: string | null = null;

  if (includeIntent) {
    const intentRes = await getPaymentIntent(
      buildPaymentIntentRequest(
        cartData as never,
        eventData,
        buildFundraisingPayload(resolvedCampaign as never, initial),
      ),
    );
    const isDestinationCharge = Boolean(
      intentRes?.data?.transfer_data?.destination,
    );
    stripeAccountContext = isDestinationCharge
      ? null
      : paymentConnectedAccountId || null;
    clientSecret = intentRes.data.client_secret;
    intentId = intentRes.data.id;
  }

  const snapshot: CheckoutWarmSnapshot = {
    cartId: cartData.id as string | number,
    cart: cartData,
    event: eventData,
    clientSecret,
    intentId,
    stripeAccountContext,
    paymentConnectedAccountId,
    fundraisingCampaign: resolvedCampaign,
    fundraisingSelection: initial,
    warmedAt: Date.now(),
    ...(!includeIntent ? { cartOnly: true } : {}),
  };

  sessionStorage.setItem(CHECKOUT_WARM_STORAGE_KEY, JSON.stringify(snapshot));
  return snapshot;
}
