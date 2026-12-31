"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth";
import Button from "@/components/atoms/Button";
import { Loader } from "@/components/ui/loader";
import { Receipt } from "@phosphor-icons/react";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { DoneView, useSiteDark } from "../../[slug]/Checkout";
import { onColor } from "../../[slug]/teams";
import ThemeFrame from "../../[slug]/ThemeFrame";
import { brandColor } from "../CheckoutLayout";
import {
  checkoutAccentColor,
  checkoutAccentSnapshotToCached,
  readCheckoutAccentSnapshot,
} from "@/lib/checkoutBranding";
import { readCheckoutLedgerSnapshot, type LedgerCart } from "@/lib/checkoutLedger";
import {
  buildCheckoutSuccessSummaryRows,
} from "@/lib/checkoutSuccessSummary";
import { hydrateOrderWithCheckoutPaymentHandoff } from "@/lib/checkoutPaymentMethod";
import { resolveCheckoutBranding } from "@/lib/fetchCheckoutBranding";
import {
  cachedBrandingForCheckout,
  type BrandingOrgInput,
  type CachedBranding,
  type CheckoutCartBrandingSource,
} from "@/lib/orgBrandingCache";
import ReceiptSheet from "../ReceiptSheet";
import { seatLinesOf } from "../seatLines";
import {
  formatReceiptPaidAt,
  normalizeOrderByPaymentIntentPayload,
  type ReceiptData,
} from "../receipt";
import { getOrderByPaymentIntentId } from "@/lib/api";
import CheckoutSuccessPhoneWallet, {
  useCheckoutSuccessWalletCta,
} from "@/components/organisms/CheckoutSuccessPhoneWallet";
import { sheetGlassFooterReservePx } from "@/components/molecules/SheetGlassFooter";
import type { EventLike } from "@/lib/wallet";
import {
  checkoutSuccessTabTitle,
  holdDocumentTitle,
  type PurchaseTabTitleSource,
} from "@/lib/checkoutDocumentTitle";
import { formatCurrency, formatEventWhen, imageUrl, type ApiImage } from "@/lib/helpers";
import { clearStoredCart, getStoredCart } from "@/lib/cart";
import {
  checkoutSuccessPath,
  completeComplimentaryCheckout,
} from "@/lib/complimentaryCheckout";
import {
  checkoutWalletHref,
  clearGuestCheckout,
  guestCheckoutSuccessAllowed,
  isComplimentaryWebsiteCart,
} from "@/lib/guestCheckout";
import { getCart } from "@/lib/api";
import { countCartItems, setStoredCart } from "@/lib/cart";
import { hideIntercomLauncher } from "@/lib/intercom";
import {
  trackCheckoutCompleted,
  trackPurchase,
  type TrackingOrganization,
} from "@/lib/tracking";

type OrderData = {
  id?: string | number;
  orderId?: string;
  total?: number;
  serviceFee?: number;
  processingFee?: number;
  estimatedProcessingFee?: number;
  salesTax?: number;
  discountApplied?: number;
  last4?: string;
  createdAt?: string;
  updatedAt?: string;
  paidAt?: string;
  cardBrand?: string;
  brand?: string;
  paymentProcessor?: string;
  paymentMethodType?: string;
  tickets?: Array<Record<string, unknown>>;
  event?: {
    name?: string;
    start?: string;
    uuid?: string;
    venue?: { timezone?: string; name?: string; image?: ApiImage | ApiImage[] };
    organization?: { setting?: { foodAndBeverage?: boolean }; uuid?: string; name?: string; branding?: { primaryColor?: string }; tiname?: string; tincode?: string; display_tin?: boolean };
    image?: ApiImage;
    attractions?: { name?: string; order?: number; artwork?: ApiImage }[];
    [key: string]: unknown;
  } | null;
  package?: { name?: string; events?: Array<Record<string, unknown>> } | null;
  flex_pack?: { name?: string } | null;
  access_pass_template?: {
    name?: string;
    organization?: TrackingOrganization & { name?: string };
    venue?: { name?: string; timezone?: string };
    events?: Array<Record<string, unknown>>;
  } | null;
  access_pass?: { uuid?: string } | null;
  priceObject?: Record<string, unknown>;
  [key: string]: unknown;
};

function CheckoutSuccessPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const intentId = searchParams.get("intentId") || "";
  const pendingCartId = searchParams.get("cartId") || "";

  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<OrderData | null>(null);
  const [displayOrder, setDisplayOrder] = useState<OrderData | null>(null);
  const [error, setError] = useState("");
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [sessionBranding, setSessionBranding] = useState<CachedBranding | null>(
    () => {
      const snap = readCheckoutAccentSnapshot(intentId || undefined);
      return snap ? checkoutAccentSnapshotToCached(snap) : null;
    },
  );
  const { ready: authReady, isAuthenticated } = useAuth();
  const dark = useSiteDark();
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const read = () => setNarrow(mq.matches);
    read();
    mq.addEventListener("change", read);
    return () => mq.removeEventListener("change", read);
  }, []);

  useEffect(() => {
    hideIntercomLauncher();
  }, []);

  useEffect(() => {
    if (!intentId && pendingCartId) return;
    if (!intentId) {
      setError("Missing payment reference.");
      setLoading(false);
      return;
    }
    let cancelled = false;
    const cartId = getStoredCart()?.cartId || null;
    getOrderByPaymentIntentId(intentId)
      .then((res) => {
        if (cancelled) return;
        const orderData = normalizeOrderByPaymentIntentPayload(
          res.data,
        ) as OrderData;
        setOrder(orderData);
        clearStoredCart();
        if (guestCheckoutSuccessAllowed()) clearGuestCheckout();

        const organization = (orderData?.event?.organization ||
          (orderData?.package as { organization?: TrackingOrganization } | null)
            ?.organization ||
          (orderData?.flex_pack as { organization?: TrackingOrganization } | null)
            ?.organization ||
          orderData?.access_pass_template?.organization) as
          | TrackingOrganization
          | undefined;
        trackPurchase({
          organization,
          order: orderData,
        });
        trackCheckoutCompleted(cartId);
      })
      .catch(() => {
        if (!cancelled) setError("Unable to load your order.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [intentId, pendingCartId]);

  useEffect(() => {
    if (!order) {
      setDisplayOrder(null);
      return;
    }
    setDisplayOrder(
      hydrateOrderWithCheckoutPaymentHandoff(
        order as Record<string, unknown>,
        intentId || undefined,
      ) as OrderData,
    );
  }, [order, intentId]);

  useEffect(() => {
    if (intentId || !pendingCartId) return;
    if (!authReady) return;
    if (!isAuthenticated) {
      const from = `${window.location.pathname}${window.location.search}`;
      window.location.href = `/login/?from=${encodeURIComponent(from)}`;
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError("");

    (async () => {
      try {
        const res = await getCart(pendingCartId);
        const cart = res.data;
        if (!cart?.id) {
          if (!cancelled) setError("No cart found. Please select tickets again.");
          return;
        }
        if (!isComplimentaryWebsiteCart(cart)) {
          router.replace(
            `/checkout/?cartId=${encodeURIComponent(String(pendingCartId))}`,
          );
          return;
        }
        const itemCount = countCartItems(cart);
        if (itemCount > 0) setStoredCart(cart.id, itemCount);
        const nextIntentId = await completeComplimentaryCheckout(
          cart.id,
          cart as LedgerCart,
        );
        if (cancelled) return;
        router.replace(checkoutSuccessPath(nextIntentId));
      } catch {
        if (!cancelled) {
          setError("We could not complete your order. Please try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, intentId, isAuthenticated, pendingCartId, router]);

  useEffect(() => {
    if (!order) {
      setSessionBranding(null);
      return;
    }
    const ledgerCart = intentId ? readCheckoutLedgerSnapshot(intentId) : null;
    const packageOrg = (order.package as { organization?: BrandingOrgInput } | null)
      ?.organization;
    const flexOrg = ((
      ledgerCart?.flex_pack ?? order.flex_pack
    ) as { organization?: BrandingOrgInput } | null)?.organization;
    const brandingCart: CheckoutCartBrandingSource = {
      organizationUUID:
        order.event?.organization?.uuid ??
        flexOrg?.uuid ??
        packageOrg?.uuid ??
        order.access_pass_template?.organization?.uuid ??
        (order as { organizationUUID?: string }).organizationUUID,
      event: order.event,
      flex_pack: (ledgerCart?.flex_pack ??
        order.flex_pack) as CheckoutCartBrandingSource["flex_pack"],
      package: (ledgerCart?.package ??
        order.package) as CheckoutCartBrandingSource["package"],
      access_pass_template: (ledgerCart?.access_pass_template ??
        order.access_pass_template) as CheckoutCartBrandingSource["access_pass_template"],
    };
    const accentSnap = readCheckoutAccentSnapshot(intentId || undefined);
    if (accentSnap) {
      setSessionBranding(checkoutAccentSnapshotToCached(accentSnap));
      return;
    }
    const ledgerPackageOrg = (ledgerCart?.package as { organization?: BrandingOrgInput } | null)
      ?.organization;
    if (
      checkoutAccentColor([
        order.event?.organization,
        order.access_pass_template?.organization,
        ledgerPackageOrg ?? packageOrg,
        flexOrg,
      ])
    ) {
      setSessionBranding(null);
      return;
    }
    const hit = cachedBrandingForCheckout(brandingCart);
    if (hit) {
      setSessionBranding(hit);
      return;
    }
    let cancelled = false;
    void resolveCheckoutBranding(brandingCart).then((branding) => {
      if (!cancelled) setSessionBranding(branding);
    });
    return () => {
      cancelled = true;
    };
  }, [order, intentId]);

  const event = order?.package
    ? ([...(order.package.events || [])].sort((a, b) =>
        String(a.start || "").localeCompare(String(b.start || "")),
      )[0] as OrderData["event"])
    : order?.access_pass_template
      ? ([...(order.access_pass_template.events || [])].sort((a, b) =>
          String(a.start || "").localeCompare(String(b.start || "")),
        )[0] as OrderData["event"])
      : order?.event;

  const isAccessPass = Boolean(order?.access_pass_template);
  const walletPath = order?.access_pass?.uuid
    ? `/my-events/access-passes/${order.access_pass.uuid}/`
    : "/wallet#tickets";
  const walletHref = checkoutWalletHref(isAuthenticated, walletPath);
  const walletLabel = isAccessPass ? "View access pass" : "Go to my wallet";

  const showWalletCta = useCheckoutSuccessWalletCta(order, event as EventLike | undefined);

  const title = order?.access_pass_template?.name || order?.flex_pack?.name || order?.package?.name || event?.name || "Your tickets";

  useEffect(() => {
    if (!order) {
      return holdDocumentTitle(checkoutSuccessTabTitle(null));
    }
    const source: PurchaseTabTitleSource = {
      event: (event ?? order.event) as PurchaseTabTitleSource["event"],
      package: order.package as PurchaseTabTitleSource["package"],
      flex_pack: order.flex_pack as PurchaseTabTitleSource["flex_pack"],
      access_pass_template:
        order.access_pass_template as PurchaseTabTitleSource["access_pass_template"],
    };
    return holdDocumentTitle(checkoutSuccessTabTitle(source));
  }, [order, event]);

  const ledgerFlexOrg = intentId
    ? (readCheckoutLedgerSnapshot(intentId)?.flex_pack as { organization?: unknown } | null | undefined)
        ?.organization
    : undefined;
  const orgFull = (order?.event?.organization || order?.access_pass_template?.organization || (order?.package as { organization?: unknown } | null | undefined)?.organization || ledgerFlexOrg || (order?.flex_pack as { organization?: unknown } | null | undefined)?.organization) as
    | { name?: string; slug?: string; image?: ApiImage; branding?: { primaryColor?: string; logo?: ApiImage }; tiname?: string; tincode?: string; display_tin?: boolean } | undefined;
  const packageOrg = (order?.package as { organization?: BrandingOrgInput } | null)
    ?.organization;
  const flexOrg = (order?.flex_pack as { organization?: BrandingOrgInput } | null)
    ?.organization;
  const color = brandColor(
    checkoutAccentColor(
      [
        orgFull,
        event?.organization as BrandingOrgInput | undefined,
        order?.event?.organization,
        order?.access_pass_template?.organization,
        packageOrg,
        flexOrg,
      ],
      sessionBranding,
    ),
  );
  const where = isAccessPass
    ? [order?.access_pass_template?.organization?.name, order?.access_pass_template?.venue?.name || event?.venue?.name].filter(Boolean).join(" · ")
    : [formatEventWhen(event?.start as string | undefined, event?.venue?.timezone), event?.venue?.name].filter(Boolean).join(" · ");

  /* what was bought, one line each: seats side by side in a row are one line, or the one pass, pack or package. The event is said once (the subject), not under every line. */
  const seated = !!order?.tickets?.length && !order.package && !order.flex_pack && !order.access_pass_template;
  const seatLines = seated
    ? seatLinesOf(order!.tickets!, {
        am_pricing_objects:
          (order as { am_pricing_objects?: unknown }).am_pricing_objects ??
          (
            (order as { event?: { am_pricing_objects?: unknown } }).event
              ?.am_pricing_objects
          ),
        feeCart: order as Record<string, unknown>,
      })
    : [];
  const items = !order ? [] : seated
    ? seatLines.map((l) => ({ key: l.key, title: l.title, note: l.note, seat: l.seat }))
    : [{ key: "item", title: isAccessPass ? "Access pass" : title }];

  /* the event's flyer: the crests of the two sides, else the event's or the venue's picture */
  const crests = [...(event?.attractions ?? [])].sort((x, y) => (x.order ?? 0) - (y.order ?? 0)).map((a) => imageUrl(a.artwork, "")).filter(Boolean).slice(0, 2);
  const venueImg = Array.isArray(event?.venue?.image) ? event?.venue?.image[0] : event?.venue?.image;
  const photo = crests.length ? undefined : imageUrl(event?.image, "") || imageUrl(venueImg, "") || undefined;

  const orderForSummary = displayOrder ?? order;
  const summary = !orderForSummary
    ? []
    : buildCheckoutSuccessSummaryRows(
        orderForSummary as Record<string, unknown>,
        intentId || undefined,
      );
  const methodLabel =
    summary.find((r) => r.label === "Paid with")?.value ?? "";
  const ledger = summary.filter(
    (r) => r.label !== "Paid with" && r.label !== "Total",
  );
  const merchandiseAmount = ledger[0]?.value;

  const receipt: ReceiptData | null = !orderForSummary ? null : {
    number: String(orderForSummary.orderId ?? orderForSummary.id ?? intentId),
    paidAt: formatReceiptPaidAt(orderForSummary as Record<string, unknown>, {
      event: event ?? orderForSummary.event,
      fallback: new Date(),
    }),
    seller: orgFull?.name?.trim() || "Blocktickets",
    logo: imageUrl(orgFull?.branding?.logo ?? orgFull?.image, "") || undefined,
    color,
    taxId: orgFull?.display_tin && orgFull.tiname && orgFull.tincode ? { label: orgFull.tiname, value: orgFull.tincode } : undefined,
    title, where: where || undefined,
    items: seated
      ? seatLines.map((l) => ({ title: l.title, note: l.note, amount: formatCurrency(l.amount) }))
      : [{ title: isAccessPass ? "Access pass" : title, amount: merchandiseAmount ?? formatCurrency(orderForSummary.total) }],
    rows: ledger,
    total: formatCurrency(orderForSummary.total),
    method: methodLabel,
    reference: intentId || undefined,
  };

  return (
    <ThemeFrame color={color} onColor={onColor(color)} gate="none" nav={false} footer={false}>
      {loading ? (
        <div className="grid min-h-[70svh] place-items-center"><Loader state="composing" label="Confirming your order" /></div>
      ) : error || !order || !receipt ? (
        <div className="n-wrap pg-page">
          <Card variant="secondary" className="mx-auto max-w-lg p-6">
            <Empty>
              <EmptyHeader><EmptyTitle>Order not found</EmptyTitle><EmptyDescription>{error}</EmptyDescription></EmptyHeader>
              <Button href={checkoutWalletHref(isAuthenticated, "/wallet#tickets")}>
                Go to my wallet
              </Button>
            </Empty>
          </Card>
        </div>
      ) : (
        <>
          <DoneView
            flyer={{ crests, photo }} subject={{ title, line: where || undefined, logo: receipt.logo }}
            more={{ browse: "/browse/", team: orgFull?.slug && orgFull.name ? { name: orgFull.name.trim(), href: `/${orgFull.slug}/` } : undefined }}
            title={seated || !!event?.name && !order.package && !order.flex_pack && !isAccessPass ? "You're going" : isAccessPass ? "Your pass is ready" : order.flex_pack ? "Vouchers are yours" : "You're in"}
            text={isAccessPass ? "Your access pass is in your wallet. Your phone is your ticket." : "Your tickets are in your wallet. Your phone is your ticket."}
            items={items} summary={summary} walletHref={walletHref} walletLabel={walletLabel}
            actions={<Button variant="glass" size="lg" className="w-full" onClick={() => setReceiptOpen(true)}><Receipt weight="bold" aria-hidden />Receipt</Button>}
            contentPaddingBottom={showWalletCta ? sheetGlassFooterReservePx() : undefined}
          />
          {event ? (
            <CheckoutSuccessPhoneWallet
              order={order}
              event={event as EventLike}
              accentColor={color}
              onAccentColor={onColor(color)}
            />
          ) : null}
          <ReceiptSheet receipt={receipt} open={receiptOpen} onOpenChange={setReceiptOpen} narrow={narrow} color={color} onColor={onColor(color)} />
        </>
      )}
    </ThemeFrame>
  );
}


export default function CheckoutSuccessPageRoute() {
  return (
    <Suspense fallback={null}>
      <CheckoutSuccessPage />
    </Suspense>
  );
}
