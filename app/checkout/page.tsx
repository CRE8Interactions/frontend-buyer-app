"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { secName } from "@/lib/secName";
import { useRouter, useSearchParams } from "next/navigation";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { Button as LibButton } from "@/components/ui/button";
import { Loader } from "@/components/ui/loader";
import { Input } from "@/components/ui/input";
import { Label, labelCls } from "@/components/atoms/form";
import Button from "@/components/atoms/Button";
import { money, useSiteDark, type Line } from "../[slug]/Checkout";
import { CheckoutView } from "../[slug]/CheckoutSwitch";
import { groupSeats } from "../[slug]/SeasonSeatmap";
import type { CardApi, CardResult } from "../[slug]/StripeCard";
import type { TicketGroup } from "@/stores/filtersStore";
import CheckoutStates, { brandColor } from "./CheckoutLayout";
import {
  dropUserCart,
  getCart,
  getPaymentIntent,
  processOrder,
  redeemPromoCode,
  removePromoCode,
  resolveFundraisingCampaign,
} from "@/lib/api";
import {
  checkoutAccentColor,
  checkoutLogo,
  saveCheckoutAccentSnapshot,
} from "@/lib/checkoutBranding";
import { resolveCheckoutBranding } from "@/lib/fetchCheckoutBranding";
import {
  cachedBrandingForCheckout,
  type CachedBranding,
} from "@/lib/orgBrandingCache";
import { buildProcessOrderRequest } from "@/lib/checkoutProcessOrder";
import { CHECKOUT_HOLD_SECONDS } from "@/lib/checkoutHold";
import {
  checkoutExpiredDescription,
  checkoutHoldTimerCopy,
  checkoutLeaveDescription,
  checkoutLoadingLabel,
  checkoutSecuringLabel,
  checkoutSecuringLabelPending,
  checkoutSceneExpiredCopy,
  checkoutStartOverLabel,
  checkoutStartOverPath,
  type CheckoutStartOverCart,
} from "@/lib/checkoutStartOver";
import { checkoutMarketingOrganization } from "@/lib/marketingOptIn";
import MarketingOptIn from "@/components/molecules/MarketingOptIn";
import PromoCodeForm from "@/components/molecules/PromoCodeForm";
import {
  promoAppliedDisplayLabel,
  promoSummaryLabel,
  saveCheckoutPromoLabelSnapshot,
  showCheckoutPromoCode,
} from "@/lib/checkoutPromo";
import { promoCodeRedeemDisplayMessage } from "@/lib/fieldValidation";
import {
  buildFundraisingPayload,
  buildPaymentIntentRequest,
  createInitialFundraisingSelection,
  getCartFundraisingContext,
  isFundraisingDonationSatisfied,
  resolveCheckoutFundraisingPricing,
  type FundraisingSelection,
  type PaymentIntentGuest,
} from "@/lib/fundraisingCheckout";
import {
  GUEST_CONTACT_COPY,
  GUEST_STEP_COPY,
  guestContactStartFailed,
  isComplimentaryWebsiteCart,
  isGuestEligibleCart,
  guestBuyersEqual,
  parseGuestBuyer,
  setGuestCheckoutBuyer,
  type GuestBuyer,
  type GuestCheckoutCart,
} from "@/lib/guestCheckout";
import { validateSubmittedEmail } from "@/lib/submitEmailValidation";
import {
  emailSubmitError,
  FIELD_COPY,
  nameFieldError,
  normalizeEmail,
  type EmailFieldError,
} from "@/lib/fieldValidation";
import type { GuestDetails, GuestFieldError } from "../[slug]/GuestStep";
import {
  cardDetailsFromPaymentElements,
  cardDetailsFromPaymentIntent,
  paymentMethodIdFromPaymentIntent,
  persistCheckoutPaymentHandoff,
} from "@/lib/checkoutPaymentMethod";
import {
  ledgerOf,
  saveCheckoutLedgerSnapshot,
  type LedgerCart,
  type LedgerRow,
} from "@/lib/checkoutLedger";
import { checkoutTicketUnitPrice } from "@/lib/checkoutTicketFees";
import {
  formatCurrency,
  formatEventWhen,
  imageUrl,
  isCartExpiredResponse,
  isCartGoneResponse,
} from "@/lib/helpers";
import {
  checkoutTabTitle,
  holdDocumentTitle,
  type PurchaseTabTitleSource,
} from "@/lib/checkoutDocumentTitle";
import { enrichCheckoutCartOrg } from "@/lib/enrichCheckoutCartOrg";
import { parseFlexPackPrice } from "@/lib/flexPackFees";
import { checkoutTotalDueFinePrint } from "@/lib/checkoutTotalDueDetail";
import { setLastKnown, useAuth } from "@/lib/auth";
import { clearStoredCart, countCartItems, getStoredCart, setStoredCart } from "@/lib/cart";
import { complimentaryCheckoutSuccessUrl } from "@/lib/complimentaryCheckout";
import { hideIntercomLauncher } from "@/lib/intercom";
import {
  injectMetaPixel,
  trackAddPaymentInfo,
  trackBeginCheckout,
  trackCheckoutStage,
  trackCheckoutStarted,
  type TrackingOrganization,
} from "@/lib/tracking";
import {
  clearCheckoutSessionMarkers,
  clearCheckoutWarm,
  consumeCheckoutTrackOnce,
  isCheckoutSessionLoaded,
  markCheckoutSessionLoaded,
  readCheckoutWarm,
  type CheckoutWarmSnapshot,
} from "@/lib/warmLiveCheckout";

type CartData = {
  id: string | number;
  tickets?: Array<Record<string, unknown>>;
  package?: {
    name?: string;
    events?: Array<{
      uuid?: string;
      name?: string;
      start?: string;
      [key: string]: unknown;
    }>;
    organization?: Record<string, unknown>;
  } | null;
  flex_pack?: {
    name?: string;
    gameTickets?: number;
    organization?: Record<string, unknown>;
    [key: string]: unknown;
  } | null;
  access_pass_template?: {
    name?: string;
    price?: number;
    artwork?: { url?: string };
    events?: Array<{
      uuid?: string;
      name?: string;
      start?: string;
      [key: string]: unknown;
    }>;
    organization?: {
      connected_account_id?: string;
      test_connected_account_id?: string;
      uuid?: string;
      meta_pixel_id?: string;
      name?: string;
    };
    venue?: { timezone?: string; name?: string };
    [key: string]: unknown;
  } | null;
  event?: {
    name?: string;
    start?: string;
    organization?: {
      connected_account_id?: string;
      test_connected_account_id?: string;
      uuid?: string;
    };
    venue?: { timezone?: string; name?: string };
    [key: string]: unknown;
  } | null;
  total?: number;
  totalTax?: number;
  serviceFee?: number;
  processingFee?: number;
  salesTax?: number;
  remainingTime?: number;
  ipAddress?: string;
  [key: string]: unknown;
};

const checkoutHydrateInFlight = new Set<string>();

function checkoutMetaPixelId(
  cartData: CartData,
  eventData: CartData["event"] | null | undefined,
) {
  if (cartData?.flex_pack) {
    return (
      cartData.flex_pack.organization as { meta_pixel_id?: string } | undefined
    )?.meta_pixel_id;
  }
  if (cartData?.access_pass_template) {
    return cartData.access_pass_template.organization?.meta_pixel_id;
  }
  return (eventData?.organization as { meta_pixel_id?: string } | undefined)
    ?.meta_pixel_id;
}

function fireCheckoutTrackOnce(
  cartId: string | number,
  cartData: CartData,
  eventData: CartData["event"] | null | undefined,
) {
  if (!consumeCheckoutTrackOnce(cartId)) return;
  const organization = (cartData?.event?.organization ||
    cartData?.package?.organization ||
    cartData?.flex_pack?.organization ||
    cartData?.access_pass_template?.organization ||
    eventData?.organization) as TrackingOrganization | undefined;
  const pixelId = checkoutMetaPixelId(cartData, eventData);
  if (pixelId) injectMetaPixel(pixelId);
  trackBeginCheckout({ organization, cart: cartData });
  trackCheckoutStarted(cartData.id);
}

/* Stripe's iframe cannot read CSS variables, so the form is themed with hex values: the site's light or dark surface, and the team's colour for the accents. */
const stripeAppearance = (dark: boolean, color: string) => ({
  theme: dark ? ("night" as const) : ("stripe" as const),
  variables: {
    fontFamily: "Geist, system-ui, sans-serif",
    fontSizeBase: "16px", // under 16px, iOS zooms the page when a Stripe field takes focus
    borderRadius: "14px",
    colorPrimary: color,
    colorBackground: dark ? "#151517" : "#ffffff",
    colorText: dark ? "#F2F2F0" : "#111114",
    colorTextSecondary: dark ? "#A6A6A8" : "#5d5d63",
    colorDanger: "#E5645A",
  },
});

/** Stripe iframes can't use next/font; load Geist from Google Fonts. */
const stripeFonts = [
  {
    cssSrc:
      "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&display=swap",
  },
];

/* what a cart costs to pay, whichever kind it is: a flex pack carries its voucher fees in the total, an access pass keeps its face value there and its platform fee on the side,
   everything else is the total, and a donation rides on top */
function chargeTotalOf(cart: CartData, donation = 0) {
  const tax = Number(cart.totalTax ?? cart.salesTax ?? 0);
  const total = Number(cart.total ?? 0);
  if (cart.flex_pack) return total + tax + Number(cart.processingFee ?? 0) + donation;
  if (cart.access_pass_template) return total + tax + Number(cart.serviceFee ?? 0) + Number(cart.processingFee ?? 0) + donation;
  return total + donation;
}

/* The card form of the real checkout, inside Stripe's Elements. The shared scene draws the page and owns the pay gesture (the stub); this holds the payment: Stripe's form,
   the promo code, and the pay call the scene reaches through `apiRef`. It tells the page what the total is as a promo changes it. */
function CheckoutPaymentForm({
  intentId,
  clientSecret,
  cart,
  donationChargeTotal = 0,
  donationRequirementMet,
  isRefreshingIntent,
  onExpired,
  apiRef,
  onComplete,
  onProgress,
  onSummary,
  showMarketingOptIn = false,
  organizationName,
  optInMessage,
  connectedAccountId = null,
  stripeUsesConnectedAccount = false,
  onPaymentSucceeded,
}: {
  intentId: string;
  clientSecret: string;
  connectedAccountId?: string | null;
  stripeUsesConnectedAccount?: boolean;
  cart: CartData;
  donationChargeTotal?: number;
  donationRequirementMet: boolean;
  isRefreshingIntent: boolean;
  onExpired: () => void;
  apiRef: React.MutableRefObject<CardApi | null>;
  onComplete: (done: boolean) => void;
  onProgress: (n: number) => void;
  onSummary: (s: { total: number; rows: LedgerRow[] }) => void;
  showMarketingOptIn?: boolean;
  organizationName?: string | null;
  optInMessage?: string | null;
  onPaymentSucceeded?: (paymentIntentId: string) => void;
}) {
  const dark = useSiteDark();
  const stripe = useStripe();
  const elements = useElements();
  const [isDiscountApplied, setIsDiscountApplied] = useState(false);
  const [discountedPrice, setDiscountedPrice] = useState<number | null>(null);
  const [originalTotal, setOriginalTotal] = useState<number | null>(null);
  const [promoDetails, setPromoDetails] = useState<Record<string, unknown> | null>(null);
  const [removingPromo, setRemovingPromo] = useState(false);
  const [marketingEmailOptIn, setMarketingEmailOptIn] = useState(false);
  const hasTrackedPaymentInfoRef = useRef(false);

  const displayTotal = isDiscountApplied
    ? Number(discountedPrice ?? cart.total ?? 0) + Number(donationChargeTotal || 0)
    : chargeTotalOf(cart, donationChargeTotal);
  const promoPricing = promoDetails?.promoPricingDetails as
    | {
        code?: string;
        name?: string;
        amountDiscounted?: number;
        originalPrice?: number;
        discountedPrice?: number;
      }
    | undefined;
  const promoDiscountAmount = isDiscountApplied
    ? Number(promoPricing?.amountDiscounted) ||
      Math.max(
        0,
        Number(promoPricing?.originalPrice || originalTotal || 0) -
          Number(promoPricing?.discountedPrice || discountedPrice || 0),
      )
    : 0;
  const promoDiscountLabel =
    String(promoPricing?.name || "").trim() ||
    promoPricing?.code ||
    "Promo";
  const baseRows = ledgerOf(
    cart,
    donationChargeTotal,
    isDiscountApplied ? originalTotal : null,
  );
  const rows =
    promoDiscountAmount > 0
      ? [
          ...baseRows,
          {
            label: promoSummaryLabel(promoDiscountLabel),
            value: `-${formatCurrency(promoDiscountAmount)}`,
          },
        ]
      : baseRows;
  const rowsKey = rows.map((r) => `${r.label}|${r.value}`).join(";");
  useEffect(() => {
    onSummary({ total: displayTotal, rows });
    // rows is rebuilt every render; its content is what rowsKey says
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayTotal, rowsKey, onSummary]);

  const redeemPromo = async (code: string) => {
    try {
      const res = await redeemPromoCode({
        code: code.trim(),
        paymentIntentId: intentId,
        cart,
      });
      setIsDiscountApplied(true);
      setDiscountedPrice(res.data?.promoPricingDetails?.discountedPrice);
      setOriginalTotal(res.data?.promoPricingDetails?.originalPrice);
      setPromoDetails(res.data);
      const details = res.data?.promoPricingDetails as
        | { name?: string; code?: string }
        | undefined;
      saveCheckoutPromoLabelSnapshot(
        intentId,
        promoAppliedDisplayLabel(details?.name, details?.code),
      );
      return null;
    } catch (err: unknown) {
      return { rejectedMessage: promoCodeRedeemDisplayMessage(err) };
    }
  };

  const handleRemovePromo = async () => {
    setRemovingPromo(true);
    try {
      await removePromoCode({ paymentIntentId: intentId, cart });
      setIsDiscountApplied(false);
      setDiscountedPrice(null);
      setOriginalTotal(null);
      setPromoDetails(null);
    } catch {
      /* ignore */
    } finally {
      setRemovingPromo(false);
    }
  };

  /* the pay call, as the shared scene asks for it when the stub is torn: the order is processed, then Stripe confirms the payment. It answers instead of navigating, so the
     scene can show a declined card on the page and keep a fresh stub ready. The order the success page reads is left in the session, as before. */
  const submit = useCallback(async (): Promise<CardResult> => {
    if (!donationRequirementMet) return { ok: false, message: "Choose a donation amount to continue." };
    if (isRefreshingIntent) return { ok: false, message: "Updating your total. Try again in a moment." };
    if (!stripe || !elements) return { ok: false, message: "The payment form is not ready yet. Try again in a moment." };
    try {
      const { error: submitError } = await elements.submit();
      if (submitError) {
        return {
          ok: false,
          message: submitError.message || "Check your card details and try again.",
        };
      }
      const fromElements = await cardDetailsFromPaymentElements(stripe, elements);
      await processOrder(
        buildProcessOrderRequest(
          cart,
          intentId,
          showMarketingOptIn ? marketingEmailOptIn : undefined,
        ),
      );
      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        confirmParams: { return_url: window.location.href },
        redirect: "if_required",
      });
      if (error) return { ok: false, message: error.message || "Card declined" };
      let card = fromElements.snapshot;
      if (!card?.last4) {
        const fromPi = await cardDetailsFromPaymentIntent(
          stripe,
          paymentIntent,
          clientSecret,
        );
        if (fromPi) card = { ...card, ...fromPi };
      }
      const paymentMethodId =
        fromElements.paymentMethodId ??
        paymentMethodIdFromPaymentIntent(paymentIntent);
      const handoff = {
        card,
        paymentMethodId,
        stripeUsesConnectedAccount,
        connectedAccountId,
      };
      persistCheckoutPaymentHandoff(intentId, handoff);
      const piId = paymentIntent?.id;
      if (piId && piId !== intentId) {
        persistCheckoutPaymentHandoff(piId, handoff);
      }
      if (isDiscountApplied && promoDiscountAmount > 0) {
        saveCheckoutPromoLabelSnapshot(
          intentId,
          promoAppliedDisplayLabel(
            promoPricing?.name,
            promoPricing?.code ?? promoDiscountLabel,
          ),
        );
      }
      sessionStorage.setItem("order", JSON.stringify({ id: cart.id }));
      saveCheckoutLedgerSnapshot(intentId, cart as LedgerCart);
      onPaymentSucceeded?.(intentId);
      if (piId && piId !== intentId) onPaymentSucceeded?.(piId);
      return { ok: true };
    } catch (err: unknown) {
      if (isCartExpiredResponse(err)) {
        onExpired();
        return { ok: false, message: "Your cart expired, so nothing was charged." };
      }
      return { ok: false, message: "Unable to complete purchase. Please try again." };
    }
  }, [
    cart,
    donationRequirementMet,
    elements,
    clientSecret,
    intentId,
    isDiscountApplied,
    isRefreshingIntent,
    marketingEmailOptIn,
    onExpired,
    promoDiscountAmount,
    promoDiscountLabel,
    promoPricing?.code,
    promoPricing?.name,
    showMarketingOptIn,
    stripe,
    connectedAccountId,
    stripeUsesConnectedAccount,
    onPaymentSucceeded,
  ]);

  useEffect(() => {
    apiRef.current = { touch: () => { void elements?.submit(); }, submit };
    return () => { apiRef.current = null; };
  }, [apiRef, elements, submit]);

  return (
    <div className="grid gap-4">
      <PaymentElement
        onChange={(e) => {
          onComplete(Boolean(e.complete));
          onProgress(e.complete ? 4 : e.empty ? 0 : 2);
          if (e.complete && !hasTrackedPaymentInfoRef.current) {
            const organization = (cart?.event?.organization ||
              cart?.package?.organization ||
              cart?.flex_pack?.organization ||
              cart?.access_pass_template?.organization) as TrackingOrganization | undefined;
            trackAddPaymentInfo({ organization, cart });
            trackCheckoutStage("payment", { payment_info_entered: true }, cart?.id);
            hasTrackedPaymentInfoRef.current = true;
          }
        }}
        options={{ wallets: { applePay: "auto", googlePay: "auto" } }}
      />

      {showCheckoutPromoCode(cart) ? (
        <div className="grid gap-2">
          {isDiscountApplied ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-h-surface-secondary py-3 pl-4 pr-3">
              <span className="grid">
                <b className="text-sm font-semibold">
                  {promoSummaryLabel(promoDiscountLabel)}
                </b>
                <small className="text-sm text-h-muted">Promo code applied</small>
              </span>
              <LibButton
                variant="secondary"
                size="sm"
                disabled={removingPromo}
                pending={removingPromo}
                onClick={handleRemovePromo}
              >
                Remove
              </LibButton>
            </div>
          ) : (
            <div className="grid gap-2">
              <Label htmlFor="promo" className={labelCls}>
                Promo code
              </Label>
              <PromoCodeForm onRedeem={redeemPromo} />
            </div>
          )}
        </div>
      ) : null}

      {showMarketingOptIn ? (
        <MarketingOptIn
          className="pt-2"
          checked={marketingEmailOptIn}
          onChange={setMarketingEmailOptIn}
          organizationName={organizationName}
          optInMessage={optInMessage}
          disabled={isRefreshingIntent}
        />
      ) : null}
    </div>
  );
}

function CheckoutPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const cartIdFromQuery = searchParams.get("cartId");
  const { ready: authReady, isAuthenticated } = useAuth();

  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState<CartData | null>(null);
  const [event, setEvent] = useState<CartData["event"]>(null);
  const [clientSecret, setClientSecret] = useState("");
  const [intentId, setIntentId] = useState("");
  const [stripe, setStripe] = useState<Stripe | null>(null);
  const [stripeAccountContext, setStripeAccountContext] = useState<
    string | null | undefined
  >(undefined);
  const [paymentConnectedAccountId, setPaymentConnectedAccountId] = useState<
    string | null
  >(null);
  const [fundraisingCampaign, setFundraisingCampaign] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [fundraisingSelection, setFundraisingSelection] =
    useState<FundraisingSelection>(createInitialFundraisingSelection());
  const [isRefreshingIntent, setIsRefreshingIntent] = useState(false);
  const [expiredOpen, setExpiredOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [dropCartPending, setDropCartPending] = useState(false);
  const [leavingCheckout, setLeavingCheckout] = useState(false);
  /* what the payment form says the total is (it changes when a promo applies) and what it is made of */
  const [summary, setSummary] = useState<{ total: number; rows: LedgerRow[] } | null>(null);
  const [loadError, setLoadError] = useState("");
  const [guestSubmitting, setGuestSubmitting] = useState(false);
  const [guestSubmitError, setGuestSubmitError] = useState<GuestFieldError | null>(
    null,
  );
  const [sessionBranding, setSessionBranding] =
    useState<CachedBranding | null>(null);

  const cartRef = useRef<CartData | null>(null);
  /** Cart shape for loader captions only — never infer product type from session return paths. */
  const cartForLoaderCaption = useMemo((): CheckoutStartOverCart | null => {
    const live = cart ?? cartRef.current;
    if (live) return live as CheckoutStartOverCart;
    const id = cartIdFromQuery ?? getStoredCart()?.cartId;
    if (id == null) return null;
    return (readCheckoutWarm(String(id))?.cart as CheckoutStartOverCart) ?? null;
  }, [cart, cartIdFromQuery]);

  const securingLabel = useMemo(
    () =>
      cartForLoaderCaption
        ? checkoutSecuringLabel(cartForLoaderCaption)
        : checkoutSecuringLabelPending(),
    [cartForLoaderCaption],
  );

  const cartForMessaging = cartForLoaderCaption;
  const guestBuyerRef = useRef<GuestBuyer | null>(null);
  const eventRef = useRef<CartData["event"]>(null);
  const paymentContextRef = useRef<{
    connectedAccountId?: string | null;
  } | null>(null);
  const stripeLoadedAccountRef = useRef<string | "__platform__" | null>(null);

  useEffect(() => {
    hideIntercomLauncher();
  }, []);

  const dropCartFlightRef = useRef<Promise<void> | null>(null);

  const dropCheckoutCartBestEffort = useCallback(async () => {
    const eventUUID = (eventRef.current as { uuid?: string } | null)?.uuid;
    const cartId = cartRef.current?.id ?? getStoredCart()?.cartId;
    try {
      await dropUserCart({ eventUUID, cartId });
    } catch {
      /* release best-effort */
    }
    clearStoredCart();
    clearCheckoutWarm();
    clearCheckoutSessionMarkers(cartId);
  }, []);

  const ensureCheckoutCartDropped = useCallback(() => {
    if (!dropCartFlightRef.current) {
      dropCartFlightRef.current = dropCheckoutCartBestEffort().finally(() => {
        dropCartFlightRef.current = null;
      });
    }
    return dropCartFlightRef.current;
  }, [dropCheckoutCartBestEffort]);

  const handleCartExpired = useCallback(() => {
    setExpiredOpen(true);
  }, []);

  const cancelOrder = useCallback(async () => {
    if (dropCartPending || leavingCheckout) return;
    setDropCartPending(true);
    try {
      await ensureCheckoutCartDropped();
    } finally {
      setLeaveOpen(false);
      setDropCartPending(false);
      setExpiredOpen(false);
      setLeavingCheckout(true);
      router.push(checkoutStartOverPath(cartRef.current ?? cart));
    }
  }, [
    cart,
    dropCartPending,
    ensureCheckoutCartDropped,
    leavingCheckout,
    router,
  ]);

  const handleStartOver = useCallback(async () => {
    if (dropCartPending || leavingCheckout) return;
    setDropCartPending(true);
    try {
      await ensureCheckoutCartDropped();
    } finally {
      setDropCartPending(false);
      setExpiredOpen(false);
      setLeavingCheckout(true);
      router.push(checkoutStartOverPath(cartRef.current ?? cart));
    }
  }, [
    cart,
    dropCartPending,
    ensureCheckoutCartDropped,
    leavingCheckout,
    router,
  ]);

  const handleLeaveOpenChange = useCallback(
    (open: boolean) => {
      if ((dropCartPending || leavingCheckout) && !open) return;
      setLeaveOpen(open);
    },
    [dropCartPending, leavingCheckout],
  );

  const buildStripe = async (connectedAccountID: string | null) => {
    const key = process.env.NEXT_PUBLIC_STRIPE_KEY;
    if (!key) return;
    const accountKey = connectedAccountID?.trim() || "__platform__";
    if (stripeLoadedAccountRef.current === accountKey) return;
    const stripeObj = connectedAccountID
      ? await loadStripe(key, { stripeAccount: connectedAccountID })
      : await loadStripe(key);
    stripeLoadedAccountRef.current = accountKey;
    setStripe(stripeObj);
  };

  const sendToLogin = useCallback(() => {
    const from = window.location.pathname + window.location.search;
    setLastKnown(from);
    window.location.href = `/login/?from=${encodeURIComponent(from)}`;
  }, []);

  const guestForIntent = (
    details: GuestDetails | GuestBuyer,
  ): PaymentIntentGuest => ({
    email: details.email,
    firstName: details.firstName,
    lastName: details.lastName,
    marketingEmailOptIn: Boolean(
      "marketing" in details
        ? details.marketing
        : details.marketingEmailOptIn,
    ),
  });

  const loadPaymentIntent = useCallback(
    async (
      cartData: CartData,
      eventData: CartData["event"],
      fundraisingPayload: ReturnType<typeof buildFundraisingPayload>,
      guest?: PaymentIntentGuest | null,
    ) => {
      const request = buildPaymentIntentRequest(
        cartData,
        eventData,
        fundraisingPayload,
        guest,
      );
      const response = await getPaymentIntent(request);
      const isDestinationCharge = Boolean(
        response?.data?.transfer_data?.destination,
      );
      const connectedAccountId =
        paymentContextRef.current?.connectedAccountId || null;
      setStripeAccountContext(isDestinationCharge ? null : connectedAccountId);
      setClientSecret(response.data.client_secret);
      setIntentId(response.data.id);
      return response;
    },
    [],
  );

  const guestEmailSubmitError = useCallback(
    (error: EmailFieldError | "network" | "startFailed"): GuestFieldError => {
      if (error === "required") {
        return { field: "email", message: GUEST_STEP_COPY.emailRequired };
      }
      if (error === "invalid") {
        return { field: "email", message: GUEST_STEP_COPY.emailInvalid };
      }
      if (error === "network") {
        return { field: "email", message: FIELD_COPY.network };
      }
      return { field: "form", message: GUEST_CONTACT_COPY.startFailed };
    },
    [],
  );

  const guestNameSubmitError = useCallback(
    (details: GuestDetails): GuestFieldError => {
      const firstIssue = nameFieldError(details.firstName);
      const lastIssue = nameFieldError(details.lastName);
      if (firstIssue === "pattern" || lastIssue === "pattern") {
        return {
          field: firstIssue === "pattern" ? "firstName" : "lastName",
          message: GUEST_STEP_COPY.namePattern,
        };
      }
      if (firstIssue === "required") {
        return { field: "firstName", message: GUEST_STEP_COPY.firstNameRequired };
      }
      if (lastIssue === "required") {
        return { field: "lastName", message: GUEST_STEP_COPY.lastNameRequired };
      }
      return { field: "form", message: GUEST_CONTACT_COPY.startFailed };
    },
    [],
  );

  const confirmGuestBuyer = useCallback(
    async (details: GuestDetails): Promise<boolean> => {
      if (!cartRef.current) return false;
      setGuestSubmitting(true);
      setGuestSubmitError(null);

      const previous = guestBuyerRef.current;
      const emailUnchanged =
        Boolean(previous) &&
        normalizeEmail(details.email) === normalizeEmail(previous!.email);

      let normalizedEmail: string;
      if (emailUnchanged) {
        const localEmailError = emailSubmitError(details.email);
        if (localEmailError) {
          setGuestSubmitting(false);
          setGuestSubmitError(guestEmailSubmitError(localEmailError));
          return false;
        }
        normalizedEmail = normalizeEmail(details.email);
      } else {
        const emailResult = await validateSubmittedEmail(details.email);
        if (!emailResult.ok) {
          setGuestSubmitting(false);
          setGuestSubmitError(guestEmailSubmitError(emailResult.error));
          return false;
        }
        normalizedEmail = emailResult.email;
      }

      const buyer = parseGuestBuyer({
        email: normalizedEmail,
        firstName: details.firstName,
        lastName: details.lastName,
        marketingEmailOptIn: details.marketing,
      });
      if (!buyer) {
        setGuestSubmitting(false);
        setGuestSubmitError(guestNameSubmitError(details));
        return false;
      }

      if (previous && guestBuyersEqual(previous, buyer) && clientSecret) {
        setGuestSubmitting(false);
        return true;
      }

      guestBuyerRef.current = buyer;
      try {
        await loadPaymentIntent(
          cartRef.current,
          eventRef.current,
          buildFundraisingPayload(
            fundraisingCampaign as never,
            fundraisingSelection,
          ),
          guestForIntent(buyer),
        );
        setGuestCheckoutBuyer(buyer);
        return true;
      } catch (err) {
        guestBuyerRef.current = null;
        if (isCartGoneResponse(err)) {
          handleCartExpired();
          return false;
        }
        if (guestContactStartFailed(err)) {
          setGuestSubmitError({
            field: "form",
            message: GUEST_CONTACT_COPY.startFailed,
          });
        } else {
          setGuestSubmitError({
            field: "form",
            message: "Unable to load checkout. Please try again.",
          });
        }
        return false;
      } finally {
        setGuestSubmitting(false);
      }
    },
    [
      clientSecret,
      fundraisingCampaign,
      fundraisingSelection,
      guestEmailSubmitError,
      guestNameSubmitError,
      handleCartExpired,
      loadPaymentIntent,
    ],
  );

  useEffect(() => {
    if (!authReady) return;

    let cancelled = false;
    const run = async () => {
      setLoadError("");
      let cartId = cartIdFromQuery;
      if (!cartId) {
        cartId = getStoredCart()?.cartId ?? null;
      }
      if (!cartId) {
        setLoadError("No cart found. Please select tickets again.");
        setLoading(false);
        return;
      }

      const idKey = String(cartId);

      const applyWarmToState = async (warm: CheckoutWarmSnapshot) => {
        const cartData = await enrichCheckoutCartOrg(warm.cart as CartData);
        setCart(cartData);
        cartRef.current = cartData;
        const itemCount = countCartItems(
          cartData as Parameters<typeof countCartItems>[0],
        );
        if (itemCount > 0) {
          setStoredCart(cartData.id || cartId, itemCount);
        } else {
          clearStoredCart();
        }
        const eventData = (warm.event ?? null) as CartData["event"];
        setEvent(eventData ?? null);
        eventRef.current = eventData ?? null;
        setFundraisingCampaign(warm.fundraisingCampaign);
        setFundraisingSelection(warm.fundraisingSelection);
        if (warm.clientSecret && warm.intentId) {
          setClientSecret(warm.clientSecret);
          setIntentId(warm.intentId);
        }
        paymentContextRef.current = {
          connectedAccountId: warm.paymentConnectedAccountId,
        };
        setPaymentConnectedAccountId(warm.paymentConnectedAccountId ?? null);
        if (!warm.cartOnly) {
          setStripeAccountContext(warm.stripeAccountContext);
        }
        return { cartData, eventData };
      };

      const finishWarmHydration = async (
        warm: CheckoutWarmSnapshot,
        withTrack: boolean,
      ) => {
        const { cartData, eventData } = await applyWarmToState(warm);
        if (!isAuthenticated && !isGuestEligibleCart(cartData as GuestCheckoutCart)) {
          sendToLogin();
          return;
        }
        const sessionHit = cachedBrandingForCheckout(cartData);
        if (sessionHit) setSessionBranding(sessionHit);
        void resolveCheckoutBranding(cartData).then((branding) => {
          if (!cancelled && branding) setSessionBranding(branding);
        });
        if (withTrack) {
          fireCheckoutTrackOnce(cartId, cartData, eventData);
        }
        if (warm.clientSecret && warm.intentId) {
          await buildStripe(warm.stripeAccountContext);
        }
        markCheckoutSessionLoaded(cartId);
      };

      if (isCheckoutSessionLoaded(cartId)) {
        const warmRemount = readCheckoutWarm(cartId);
        if (warmRemount) {
          if (!cancelled) setLoading(true);
          try {
            await finishWarmHydration(warmRemount, false);
          } finally {
            if (!cancelled) setLoading(false);
          }
          return;
        }
        clearCheckoutSessionMarkers(cartId);
      }

      if (checkoutHydrateInFlight.has(idKey)) return;
      checkoutHydrateInFlight.add(idKey);

      if (!cancelled) setLoading(true);

      try {
        const warm = readCheckoutWarm(cartId);
        if (warm) {
          let cartData = warm.cart as CartData;
          cartData = await enrichCheckoutCartOrg(cartData);

          if (isComplimentaryWebsiteCart(cartData as GuestCheckoutCart)) {
            clearCheckoutWarm();
            router.replace(complimentaryCheckoutSuccessUrl(cartData.id));
            return;
          }

          await finishWarmHydration(warm, true);
          return;
        }

        const res = await getCart(cartId);
        if (cancelled) return;
        let cartData = res.data as CartData | null;
        if (cartData) {
          cartData = await enrichCheckoutCartOrg(cartData);
        }
        if (!cartData?.id) {
          clearStoredCart();
          setLoadError("No cart found. Please select tickets again.");
          return;
        }
        if (isComplimentaryWebsiteCart(cartData as GuestCheckoutCart)) {
          router.replace(complimentaryCheckoutSuccessUrl(cartData.id));
          return;
        }
        if (!isAuthenticated && !isGuestEligibleCart(cartData as GuestCheckoutCart)) {
          sendToLogin();
          return;
        }
        setCart(cartData);
        cartRef.current = cartData;
        const itemCount = countCartItems(
          cartData as Parameters<typeof countCartItems>[0],
        );
        if (itemCount > 0) {
          setStoredCart(cartData.id || cartId, itemCount);
        } else {
          clearStoredCart();
        }

        const eventData = cartData.package
          ? ([...(cartData.package.events || [])].sort((a, b) =>
              String(a.start || "").localeCompare(String(b.start || "")),
            )[0] as CartData["event"])
          : cartData.access_pass_template
            ? ([...(cartData.access_pass_template.events || [])].sort((a, b) =>
                String(a.start || "").localeCompare(String(b.start || "")),
              )[0] as CartData["event"])
            : cartData.event;
        setEvent(eventData ?? null);
        eventRef.current = eventData ?? null;

        const sessionHit = cachedBrandingForCheckout(cartData);
        if (sessionHit) setSessionBranding(sessionHit);
        void resolveCheckoutBranding(cartData).then((branding) => {
          if (!cancelled && branding) setSessionBranding(branding);
        });

        fireCheckoutTrackOnce(cartId, cartData, eventData);

        const isProd =
          process.env.NEXT_PUBLIC_CLIENT_ENV === "production" ||
          process.env.NODE_ENV === "production";
        const connectedAccountId = cartData.flex_pack
          ? isProd
            ? (cartData.flex_pack.organization as { connected_account_id?: string })
                ?.connected_account_id
            : (cartData.flex_pack.organization as {
                test_connected_account_id?: string;
              })?.test_connected_account_id
          : cartData.access_pass_template
            ? isProd
              ? cartData.access_pass_template.organization?.connected_account_id
              : cartData.access_pass_template.organization
                  ?.test_connected_account_id
            : isProd
              ? eventData?.organization?.connected_account_id
              : eventData?.organization?.test_connected_account_id;

        paymentContextRef.current = { connectedAccountId };
        setPaymentConnectedAccountId(connectedAccountId ?? null);

        let resolvedCampaign: Record<string, unknown> | null = null;
        try {
          const resolveContext = getCartFundraisingContext(cartData);
          if (resolveContext.organizationUUID) {
            const resolveRes = await resolveFundraisingCampaign(resolveContext);
            resolvedCampaign =
              (resolveRes.data?.campaign as Record<string, unknown>) || null;
          }
        } catch {
          /* optional */
        }
        setFundraisingCampaign(resolvedCampaign);
        const initial = createInitialFundraisingSelection(
          resolvedCampaign as never,
        );
        setFundraisingSelection(initial);

        // Flex pack / access pass checkout has no required event; payment
        // intent creation uses the cart product relation.
        if (
          !cartData.flex_pack &&
          !cartData.access_pass_template &&
          !eventData
        ) {
          setLoadError("Unable to load checkout. Please try again.");
          return;
        }

        if (isAuthenticated) {
          await loadPaymentIntent(
            cartData,
            eventData ?? null,
            buildFundraisingPayload(resolvedCampaign as never, initial),
          );
        }
        markCheckoutSessionLoaded(cartId);
      } catch (err: unknown) {
        if (cancelled) return;
        if (isCartGoneResponse(err)) {
          // 410 timed out, or 404 missing for this session/IP — drop ghost badge.
          handleCartExpired();
        } else {
          // Keep sessionStorage.cart so login/redirect races and transient
          // API failures don't force the shopper to rebuild their cart.
          setLoadError("Unable to load checkout. Please try again.");
        }
      } finally {
        checkoutHydrateInFlight.delete(idKey);
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    isAuthenticated,
    cartIdFromQuery,
    handleCartExpired,
    loadPaymentIntent,
    router,
    sendToLogin,
  ]);

  useEffect(() => {
    if (stripeAccountContext !== undefined) {
      buildStripe(stripeAccountContext);
    }
  }, [stripeAccountContext]);

  const fundraisingPayload = buildFundraisingPayload(
    fundraisingCampaign as never,
    fundraisingSelection,
  );
  const checkoutCart = fundraisingPayload
    ? ({ ...cart, fundraising: fundraisingPayload } as CartData)
    : cart;
  const donationRequirementMet = isFundraisingDonationSatisfied(
    fundraisingCampaign as never,
    fundraisingSelection,
  );
  const donationPricing = resolveCheckoutFundraisingPricing(
    fundraisingCampaign as never,
    fundraisingSelection,
  );

  const handleFundraisingAmount = async (amount: number) => {
    const next = { ...fundraisingSelection, donationAmount: amount };
    setFundraisingSelection(next);
    if (!cartRef.current) return;
    if (!isAuthenticated && !guestBuyerRef.current) return;
    setIsRefreshingIntent(true);
    try {
      await loadPaymentIntent(
        cartRef.current,
        eventRef.current,
        buildFundraisingPayload(fundraisingCampaign as never, next),
        isAuthenticated ? undefined : guestForIntent(guestBuyerRef.current!),
      );
    } catch (err) {
      if (isCartGoneResponse(err)) handleCartExpired();
    } finally {
      setIsRefreshingIntent(false);
    }
  };

  const eventTitle =
    cart?.access_pass_template?.name ||
    cart?.flex_pack?.name ||
    cart?.package?.name ||
    event?.name ||
    "Your order";

  useEffect(() => {
    const source: PurchaseTabTitleSource | null = cart
      ? {
          ...cart,
          event: (event ?? cart.event) as PurchaseTabTitleSource["event"],
        }
      : null;
    return holdDocumentTitle(checkoutTabTitle(source));
  }, [cart, event]);

  const when = cart?.access_pass_template
    ? cart.access_pass_template.venue?.name ||
      cart.access_pass_template.organization?.name ||
      ""
    : formatEventWhen(
        event?.start as string | undefined,
        event?.venue?.timezone,
      );

  /* the team behind the cart gives the page its colour and its mark */
  const org = (cart?.event?.organization ||
    cart?.package?.organization ||
    cart?.flex_pack?.organization ||
    cart?.access_pass_template?.organization) as { name?: string; image?: Parameters<typeof imageUrl>[0]; branding?: { primaryColor?: string; logo?: Parameters<typeof imageUrl>[0] } } | undefined;
  const marketingOrg = checkoutMarketingOrganization(cart, event);
  const color = brandColor(
    checkoutAccentColor(
      [
        org,
        cart?.event?.organization,
        event?.organization,
        cart?.package?.organization,
        cart?.flex_pack?.organization,
        cart?.access_pass_template?.organization,
      ],
      sessionBranding,
    ),
  );
  const holdSeconds = cart ? CHECKOUT_HOLD_SECONDS : undefined;
  const dark = useSiteDark();
  const logo = checkoutLogo(org, sessionBranding);

  const elementsOptions = useMemo(
    () =>
      clientSecret
        ? {
            clientSecret,
            appearance: stripeAppearance(dark, color),
            fonts: stripeFonts,
            loader: "auto" as const,
          }
        : undefined,
    [clientSecret, dark, color],
  );

  const checkoutSignInHref = `/login/?from=${encodeURIComponent(
    typeof window !== "undefined"
      ? `${window.location.pathname}${window.location.search}`
      : "/checkout/",
  )}`;

  const showGuestStep =
    Boolean(cart) && !isAuthenticated && isGuestEligibleCart(cart as GuestCheckoutCart);

  /* what is being bought, as the scene draws it: seats are grouped by section and row (and get their seat-view photo from the venue), everything else is one headline each */
  const venueSlug = ((cart?.event?.venue || (cart?.package as { venue?: unknown } | null | undefined)?.venue || cart?.access_pass_template?.venue) as { slug?: string } | undefined)?.slug;
  const lines: Line[] = (() => {
    if (!cart) return [];
    if (cart.access_pass_template) return [{ key: "pass", title: cart.access_pass_template.name || "Access pass", note: [cart.access_pass_template.venue?.name, cart.access_pass_template.organization?.name].filter(Boolean).join(" · ") || "Access pass", amount: Number(cart.access_pass_template.price || cart.total || 0) }];
    if (cart.flex_pack) {
      const vouchers = Number(cart.flex_pack.gameTickets ?? 0);
      return [{
        key: "flex",
        title: cart.flex_pack.name || "Flex pack",
        note: `${vouchers} vouchers, any game`.trim(),
        amount: parseFlexPackPrice(cart.flex_pack),
        unitCount: vouchers > 0 ? vouchers : undefined,
        unitLabels: { one: "voucher", other: "vouchers" },
      }];
    }
    const out: Line[] = [];
    const seated: TicketGroup[] = [];
    const ga = new Map<string, { n: number; amount: number }>();
    const ticketPriceContext = {
      am_pricing_objects: cart.am_pricing_objects,
      feeCart: cart,
    };
    for (const t of cart.tickets ?? []) {
      const price = checkoutTicketUnitPrice(t, ticketPriceContext);
      if (t.generalAdmission) {
        const k = String(t.sectionName || t.offerName || "General admission");
        const e = ga.get(k) ?? { n: 0, amount: 0 };
        e.n += 1; e.amount += price; ga.set(k, e);
      } else seated.push({ ...(t as object), price } as unknown as TicketGroup);
    }
    for (const g of groupSeats(seated)) out.push({ key: g.key, seat: { section: g.section, row: g.row, seats: g.seats, count: g.count, venueSlug }, title: `${secName(g.section)} · Row ${g.row}`, note: `${g.count} ${g.count === 1 ? "seat" : "seats"} × ${money(g.price)}`, amount: g.price * g.count });
    for (const [k, e] of ga) out.push({ key: `ga-${k}`, title: k, note: `${e.n} ${e.n === 1 ? "ticket" : "tickets"} × ${money(e.amount / e.n)}`, amount: e.amount });
    if (!out.length) out.push({ key: "order", title: eventTitle, note: when || "", amount: Number(cart.total || 0) });
    return out;
  })();

  const donation = fundraisingCampaign ? (
    <div className="grid gap-2.5 rounded-2xl bg-h-surface-secondary p-4">
      <div className="grid gap-0.5">
        <b className="text-sm font-semibold">{(fundraisingCampaign.title as string) || "Support the campaign"}</b>
        <p className="text-sm text-h-muted">Optional donation added to your checkout.</p>
      </div>
      <Input size="lg" type="number" inputMode="decimal" min={0} step="1" value={fundraisingSelection.donationAmount || ""} onChange={(e) => handleFundraisingAmount(Number(e.target.value) || 0)} placeholder="Donation amount" aria-label="Donation amount" enterKeyHint="done" className="w-full" />
      {donationPricing.donationAmount > 0 ? <p className="text-sm text-h-muted tabular-nums">Donation total {formatCurrency(donationPricing.totalCharge)}</p> : null}
    </div>
  ) : null;

  const baseTotal = checkoutCart ? chargeTotalOf(checkoutCart, donationPricing.totalCharge) : 0;
  const total = summary?.total ?? baseTotal;
  const ledger = summary?.rows ?? (checkoutCart ? ledgerOf(checkoutCart, donationPricing.totalCharge, null) : []);

  const persistCheckoutAccent = useCallback(
    (paymentIntentId: string) => {
      if (!checkoutCart) return;
      const flexOrg = checkoutCart.flex_pack as
        | { organization?: { slug?: string; name?: string } }
        | undefined;
      saveCheckoutAccentSnapshot(paymentIntentId, {
        primaryColor: color,
        logoSrc:
          sessionBranding?.logoSrc ??
          (logo.includes("blocktickets-logo") ? null : logo),
        name: org?.name ?? flexOrg?.organization?.name ?? sessionBranding?.name,
        orgSlug: flexOrg?.organization?.slug ?? sessionBranding?.slug ?? null,
      });
    },
    [checkoutCart, color, logo, org, sessionBranding],
  );

  useEffect(() => {
    if (!intentId) return;
    persistCheckoutAccent(intentId);
  }, [intentId, persistCheckoutAccent]);

  return (
    <CheckoutStates
      state={loading ? "loading" : loadError ? "error" : "ready"}
      dark={dark} color={color} errorText={loadError} dropCartPending={dropCartPending} leavingCheckout={leavingCheckout} onCancel={cancelOrder}
      expiredOpen={expiredOpen}
      expiredActionLabel={checkoutStartOverLabel(cartForMessaging)}
      expiredDescription={checkoutExpiredDescription(cartForMessaging)}
      leaveDescription={checkoutLeaveDescription(cartForMessaging)}
      loadingLabel={checkoutLoadingLabel(cartForLoaderCaption)}
      securingLabel={securingLabel}
      onStartOver={handleStartOver}
      leaveOpen={leaveOpen}
      onLeaveOpenChange={handleLeaveOpenChange}
    >
      <CheckoutView
        onBack={() => {
          if (!dropCartPending && !leavingCheckout) setLeaveOpen(true);
        }}
        onExpired={handleCartExpired}
        holdSeconds={holdSeconds}
        holdTimerCopy={checkoutHoldTimerCopy(cartForMessaging)}
        sceneExpiredCopy={checkoutSceneExpiredCopy(cartForMessaging)}
        productTitle={eventTitle} productNote={[org?.name?.trim(), when].filter(Boolean).join(" · ")} logo={logo}
        lines={lines}
        total={total}
        totalDueFinePrint={checkoutTotalDueFinePrint(cart?.flex_pack ?? null)}
        flexPackForUnitPrice={cart?.flex_pack ?? null}
        onPaid={() => router.push(`/checkout/checkout-success/?intentId=${encodeURIComponent(intentId)}`)}
        real={{
          ledger,
          extras: donation,
          guest: showGuestStep
            ? {
                organizationName: marketingOrg?.name,
                optInMessage: marketingOrg?.opt_in_message,
                signInHref: checkoutSignInHref,
                onSubmit: confirmGuestBuyer,
                submitting: guestSubmitting,
                submitError: guestSubmitError,
                onClearSubmitError: () => setGuestSubmitError(null),
              }
            : undefined,
          form: ({ apiRef, onComplete, onProgress }) =>
            clientSecret && stripe && elementsOptions && checkoutCart ? (
              <Elements
                key={`${clientSecret}-${dark ? "d" : "l"}-${stripeAccountContext ?? "platform"}`}
                stripe={stripe}
                options={elementsOptions}
              >
                <CheckoutPaymentForm
                  intentId={intentId}
                  clientSecret={clientSecret}
                  cart={checkoutCart}
                  donationChargeTotal={donationPricing.totalCharge}
                  donationRequirementMet={donationRequirementMet} isRefreshingIntent={isRefreshingIntent} onExpired={handleCartExpired}
                  apiRef={apiRef} onComplete={onComplete} onProgress={onProgress} onSummary={setSummary}
                  showMarketingOptIn={isAuthenticated}
                  organizationName={marketingOrg?.name}
                  optInMessage={marketingOrg?.opt_in_message}
                  connectedAccountId={paymentConnectedAccountId}
                  stripeUsesConnectedAccount={typeof stripeAccountContext === "string"}
                  onPaymentSucceeded={persistCheckoutAccent}
                />
              </Elements>
            ) : (
              <div className="flex justify-center py-8"><Loader state="connecting" size="md" label="Loading payment" /></div>
            ),
        }}
      />
    </CheckoutStates>
  );
}


export default function CheckoutPageRoute() {
  return (
    <Suspense fallback={null}>
      <CheckoutPage />
    </Suspense>
  );
}
