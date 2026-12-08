"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { setLastKnown, useAuth } from "@/lib/auth";
import Button from "@/components/atoms/Button";
import { Loader } from "@/components/ui/loader";
import { Receipt } from "@phosphor-icons/react";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { DoneView, useSiteDark } from "../../[slug]/Checkout";
import { onColor } from "../../[slug]/teams";
import ThemeFrame from "../../[slug]/ThemeFrame";
import { brandColor } from "../CheckoutLayout";
import ReceiptSheet from "../ReceiptSheet";
import { seatLinesOf } from "../seatLines";
import type { ReceiptData } from "../receipt";
import {
  downloadApplePass,
  downloadGooglePass,
  getOrderByPaymentIntentId,
} from "@/lib/api";
import { formatCurrency, formatEventWhen, imageUrl, type ApiImage } from "@/lib/helpers";
import { clearStoredCart, getStoredCart } from "@/lib/cart";
import { hideIntercomLauncher } from "@/lib/intercom";
import {
  trackCheckoutCompleted,
  trackPurchase,
  type TrackingOrganization,
} from "@/lib/tracking";

type OrderData = {
  id?: string | number;
  total?: number;
  serviceFee?: number;
  processingFee?: number;
  estimatedProcessingFee?: number;
  salesTax?: number;
  discountApplied?: number;
  last4?: string;
  createdAt?: string;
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
  const searchParams = useSearchParams();
  const intentId = searchParams.get("intentId") || "";

  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<OrderData | null>(null);
  const [error, setError] = useState("");
  const [passMsg, setPassMsg] = useState("");
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const { ready: authReady, isAuthenticated } = useAuth();
  const dark = useSiteDark();
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const read = () => setNarrow(mq.matches);
    read();
    mq.addEventListener("change", read);
    return () => mq.removeEventListener("change", read);
  }, []);

  /* an order is the buyer's own: signed out, go to login and come back here */
  useEffect(() => {
    if (!authReady || isAuthenticated) return;
    const from = window.location.pathname + window.location.search;
    setLastKnown(from);
    window.location.href = `/login/?from=${encodeURIComponent(from)}`;
  }, [authReady, isAuthenticated]);

  useEffect(() => {
    hideIntercomLauncher();
  }, []);

  useEffect(() => {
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
        const orderData = res.data as OrderData;
        setOrder(orderData);
        clearStoredCart();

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
  }, [intentId]);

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
  const accessPassHref = order?.access_pass?.uuid
    ? `/my-events/access-passes/${order.access_pass.uuid}/`
    : "/my-events/";

  const processingFee =
    Number(
      order?.estimatedProcessingFee ??
        order?.processingFee ??
        (order?.priceObject as { estimatedProcessingFee?: number } | undefined)
          ?.estimatedProcessingFee ??
        0,
    ) || 0;

  const subtotal =
    Number(order?.total || 0) -
    processingFee -
    Number(order?.serviceFee || 0) -
    Number(order?.salesTax || 0) -
    Number(order?.discountApplied || 0);

  const isIphone =
    typeof navigator !== "undefined" &&
    /iPhone/i.test(navigator.userAgent || "");

  const downloadApple = async () => {
    if (!event || !order || isAccessPass) return;
    setPassMsg("");
    try {
      const ticket = order.tickets?.[0];
      const response = await downloadApplePass({ event, obj: ticket || order });
      const blob = new Blob([response.data], {
        type: String(
          response.headers["content-type"] ||
            "application/vnd.apple.pkpass",
        ),
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "event.pkpass";
      a.click();
      window.URL.revokeObjectURL(url);
    } catch {
      setPassMsg("Could not download Apple Wallet pass.");
    }
  };

  const downloadGoogle = async () => {
    if (!event || !order || isAccessPass) return;
    setPassMsg("");
    try {
      const ticket = order.tickets?.[0];
      const response = await downloadGooglePass({ event, obj: ticket || order });
      const url =
        response.data?.url ||
        response.data?.saveUrl ||
        response.data?.googlePassUrl;
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      else setPassMsg("Google Wallet link unavailable.");
    } catch {
      setPassMsg("Could not download Google Wallet pass.");
    }
  };

  const title = order?.access_pass_template?.name || order?.flex_pack?.name || order?.package?.name || event?.name || "Your tickets";
  const orgFull = (order?.event?.organization || order?.access_pass_template?.organization || (order?.package as { organization?: unknown } | null | undefined)?.organization || (order?.flex_pack as { organization?: unknown } | null | undefined)?.organization) as
    | { name?: string; slug?: string; image?: ApiImage; branding?: { primaryColor?: string; logo?: ApiImage }; tiname?: string; tincode?: string; display_tin?: boolean } | undefined;
  const color = brandColor(orgFull?.branding?.primaryColor);
  const where = isAccessPass
    ? [order?.access_pass_template?.organization?.name, order?.access_pass_template?.venue?.name || event?.venue?.name].filter(Boolean).join(" · ")
    : [formatEventWhen(event?.start as string | undefined, event?.venue?.timezone), event?.venue?.name].filter(Boolean).join(" · ");

  /* what was bought, one line each: seats side by side in a row are one line, or the one pass, pack or package. The event is said once (the subject), not under every line. */
  const seated = !!order?.tickets?.length && !order.package && !order.flex_pack && !order.access_pass_template;
  const seatLines = seated ? seatLinesOf(order!.tickets!) : [];
  const items = !order ? [] : seated
    ? seatLines.map((l) => ({ key: l.key, title: l.title, note: l.note, seat: l.seat }))
    : [{ key: "item", title: isAccessPass ? "Access pass" : title }];

  /* the event's flyer: the crests of the two sides, else the event's or the venue's picture */
  const crests = [...(event?.attractions ?? [])].sort((x, y) => (x.order ?? 0) - (y.order ?? 0)).map((a) => imageUrl(a.artwork, "")).filter(Boolean).slice(0, 2);
  const venueImg = Array.isArray(event?.venue?.image) ? event?.venue?.image[0] : event?.venue?.image;
  const photo = crests.length ? undefined : imageUrl(event?.image, "") || imageUrl(venueImg, "") || undefined;

  const complimentary = order?.paymentProcessor === "free" || order?.paymentMethodType === "complimentary";
  const brand = String(order?.cardBrand ?? order?.brand ?? "");
  const methodLabel = !order ? "" : complimentary ? "Complimentary" : order.last4 ? `${brand ? `${brand.charAt(0).toUpperCase()}${brand.slice(1)} ` : "Card "}ending ${order.last4}` : String(order.paymentMethodType || "Card");
  const ledger = !order ? [] : [
    { label: "Subtotal", value: formatCurrency(subtotal) },
    ...(Number(order.salesTax) > 0 ? [{ label: "Tax", value: formatCurrency(order.salesTax) }] : []),
    ...(processingFee > 0 ? [{ label: "Processing fee", value: formatCurrency(processingFee) }] : []),
    ...(Number(order.serviceFee) > 0 ? [{ label: "Service fee", value: formatCurrency(order.serviceFee) }] : []),
    ...(order.discountApplied ? [{ label: "Promo", value: `-${formatCurrency(order.discountApplied)}` }] : []),
  ];
  const summary = !order ? [] : [{ label: "Paid with", value: methodLabel }, ...ledger, { label: "Total", value: formatCurrency(order.total), strong: true }];

  const paidDate = order?.createdAt && !Number.isNaN(Date.parse(order.createdAt)) ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(order.createdAt)) : undefined;
  const receipt: ReceiptData | null = !order ? null : {
    number: String(order.id ?? intentId),
    paidAt: paidDate,
    seller: orgFull?.name?.trim() || "Blocktickets",
    logo: imageUrl(orgFull?.branding?.logo ?? orgFull?.image, "") || undefined,
    color,
    taxId: orgFull?.display_tin && orgFull.tiname && orgFull.tincode ? { label: orgFull.tiname, value: orgFull.tincode } : undefined,
    title, where: where || undefined,
    items: seated
      ? seatLines.map((l) => ({ title: l.title, note: l.note, amount: formatCurrency(l.amount) }))
      : [{ title: isAccessPass ? "Access pass" : title, amount: formatCurrency(subtotal) }],
    rows: ledger,
    total: formatCurrency(order.total),
    method: methodLabel,
    reference: intentId || undefined,
  };

  return (
    <ThemeFrame color={color} onColor={onColor(color)} gate="none">
      {loading ? (
        <div className="grid min-h-[70svh] place-items-center"><Loader state="composing" label="Confirming your order" /></div>
      ) : error || !order || !receipt ? (
        <div className="n-wrap pg-page">
          <Card variant="secondary" className="mx-auto max-w-lg p-6">
            <Empty>
              <EmptyHeader><EmptyTitle>Order not found</EmptyTitle><EmptyDescription>{error}</EmptyDescription></EmptyHeader>
              <Button href="/my-events/">Go to my wallet</Button>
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
            items={items} summary={summary} walletHref={accessPassHref} walletLabel={isAccessPass ? "View access pass" : "Go to my wallet"}
            actions={<Button variant="glass" size="lg" className="w-full" onClick={() => setReceiptOpen(true)}><Receipt weight="bold" aria-hidden />Receipt</Button>}
            extra={!isAccessPass ? (
              <div className="grid justify-items-center gap-1">
                <Button variant="ghost" size="sm" className="max-md:h-11 [--button-bg-hover:rgb(255_255_255/0.14)]" onClick={isIphone ? downloadApple : downloadGoogle}>{isIphone ? "Add to Apple Wallet" : "Add to Google Wallet"}</Button>
                {passMsg ? <p role="alert" className="text-center text-sm">{passMsg}</p> : null}
              </div>
            ) : null}
          />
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
