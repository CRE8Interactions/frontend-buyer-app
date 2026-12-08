"use client";

/**
 * Ordering food and drink to your seat (or for pickup), in the wallet's own frame and parts: where you sit, the menu as a list you add to, a docked bar with the order so far,
 * and the order itself as a short guided sheet (review, pay, done), the same build as the fundraiser's giving flow. The menu, pricing, payment and order are the real ones
 * (the public menu API and Stripe); ?sample shows a made-up menu with a dummy card form, the template for this page.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Minus, Plus } from "@phosphor-icons/react";
import { Alert, AlertContent, AlertDescription, AlertIndicator } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DockBar, DockButton } from "@/components/ui/dock-bar";
import { GroupedList, GroupedListItem } from "@/components/ui/grouped-list";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumberStepper, NumberStepperDecrementButton, NumberStepperGroup, NumberStepperIncrementButton, NumberStepperValue } from "@/components/ui/number-stepper";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusMark } from "@/components/ui/status-mark";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { After, FlowShell, Tracker } from "@/components/organisms/WalletFlow";
import { Chips, PageHead, ResponsiveSheet, SheetPage } from "@/components/organisms/WalletParts";
import { useSiteDark } from "@/app/[slug]/Checkout";
import { createPublicMenuPaymentIntent, getPublicMenu, getPublicMenuPricing, submitPublicMenuOrder } from "@/lib/api";
import { formatCurrency } from "@/lib/helpers";
import { EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";

type MenuItem = { id: string | number; name?: string; description?: string; price: number; categoryId?: string | number; available?: boolean };
type MenuCategory = { id: string | number; name?: string; displayOrder?: number };

function decodeMenuParam(value: string) {
  try { return decodeURIComponent(value); } catch { return value; }
}

const visitKey = (org: string, menu: string, venue: string, event: string) => `menu-seat:${org}:${venue || "~"}:${event || "~"}:${menu}`;
const apiError = (err: unknown, fallback: string) => (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || fallback;
const money = (n: number) => formatCurrency(n);
/* a free item says so (a $0.00 reads like a mistake), and an item whose name did not come through still has one */
const priceLabel = (n: number) => (n === 0 ? "Free" : money(n));
const itemName = (i: { name?: string }) => i.name?.trim() || "Menu item";

/* a description is clamped to two lines, but the allergen or age notes are often at the end, so one tap shows all of it */
function Desc({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 90;
  return (
    <div className="grid justify-items-start gap-0.5">
      <p className={cn("text-[14.5px] leading-snug text-ink2 [overflow-wrap:anywhere]", !open && "line-clamp-2")}>{text}</p>
      {long && <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="-ml-1 min-h-8 px-1 text-[13.5px] font-semibold text-foreground [touch-action:manipulation]">{open ? "Less" : "More"}</button>}
    </div>
  );
}

/* a made-up menu, the template for this page */
const SAMPLE_CATS: MenuCategory[] = [{ id: "d", name: "Drinks", displayOrder: 1 }, { id: "f", name: "Food", displayOrder: 2 }, { id: "s", name: "Snacks", displayOrder: 3 }];
const SAMPLE_ITEMS: MenuItem[] = [
  { id: 1, name: "Draft beer", description: "16 oz local lager.", price: 9.5, categoryId: "d" },
  { id: 2, name: "Craft IPA", description: "16 oz, hazy and citrus-forward.", price: 11, categoryId: "d" },
  { id: 3, name: "Fountain soda", description: "Free refills at the concourse.", price: 5.5, categoryId: "d" },
  { id: 4, name: "Bottled water", price: 4, categoryId: "d" },
  { id: 5, name: "Stadium hot dog", description: "All-beef frank, toasted bun, mustard on the side.", price: 8, categoryId: "f" },
  { id: 6, name: "Chicken tenders", description: "Four tenders with honey mustard.", price: 13, categoryId: "f" },
  { id: 7, name: "Loaded nachos", description: "Queso, jalapeños, pico de gallo.", price: 12, categoryId: "f", available: false },
  { id: 8, name: "Soft pretzel", description: "Warm, with beer cheese.", price: 7, categoryId: "s" },
  { id: 9, name: "Popcorn", price: 6, categoryId: "s" },
];

function PayForm({ payRef, onBusy, onDone, onError }: { payRef: React.MutableRefObject<(() => void) | null>; onBusy: (b: boolean) => void; onDone: (intentId: string) => Promise<void>; onError: (m: string) => void }) {
  const stripe = useStripe();
  const elements = useElements();
  useEffect(() => {
    payRef.current = async () => {
      if (!stripe || !elements) return;
      onBusy(true);
      onError("");
      try {
        const { error: submitError } = await elements.submit();
        if (submitError) { onError(submitError.message || "Check your payment details."); return; }
        const { error, paymentIntent } = await stripe.confirmPayment({ elements, redirect: "if_required" });
        if (error) { onError(error.message || "Payment failed."); return; }
        if (paymentIntent?.status === "succeeded") await onDone(paymentIntent.id);
        else onError("Payment could not be completed.");
      } catch {
        onError("Unable to complete your payment right now.");
      } finally {
        onBusy(false);
      }
    };
    return () => { payRef.current = null; };
  }, [stripe, elements, payRef, onBusy, onDone, onError]);
  return <PaymentElement />;
}

/* the library's number stepper (the flex packs use it too): 0 takes the item out of the order */
function Stepper({ qty, onChange, label }: { qty: number; onChange: (n: number) => void; label: string }) {
  return (
    <NumberStepper value={qty} onChange={onChange} minValue={0} maxValue={99} aria-label={label}>
      <NumberStepperGroup><NumberStepperDecrementButton /><NumberStepperValue /><NumberStepperIncrementButton /></NumberStepperGroup>
    </NumberStepper>
  );
}

export default function MenuExperience({ organizationUuid, venueUuid = "", menuKey }: { organizationUuid: string; venueUuid?: string; menuKey: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reduce = useReducedMotion();
  const dark = useSiteDark();
  const sample = process.env.NODE_ENV !== "production" && searchParams.has("sample"); /* made-up menu: development only */
  const eventUuid = searchParams.get("event")?.trim() || searchParams.get("eventUuid")?.trim() || "";
  const menuKeyLabel = decodeMenuParam(menuKey);
  /* ?sample opens on a seat (row F, seat 7); ?sample&gate opens on the "where are you sitting" step */
  const seated = sample && !searchParams.has("gate");
  const rowFromQuery = searchParams.get("row")?.trim() ?? (seated ? "F" : "");
  const seatFromQuery = searchParams.get("seat")?.trim() ?? (seated ? "7" : "");

  const [rowName, setRowName] = useState(rowFromQuery);
  const [seatName, setSeatName] = useState(seatFromQuery);
  const [showGate, setShowGate] = useState(false);
  const [ready, setReady] = useState(false);
  const [accessMode, setAccessMode] = useState<"seat_delivery" | "pickup">("seat_delivery");
  const [gateRow, setGateRow] = useState(rowFromQuery);
  const [gateSeat, setGateSeat] = useState(seatFromQuery);
  const [rememberSeat, setRememberSeat] = useState(true);

  const [menuLoading, setMenuLoading] = useState(false);
  const [menuError, setMenuError] = useState("");
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [locationName, setLocationName] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const [step, setStep] = useState<"review" | "pay" | "done">("review");
  const [pricing, setPricing] = useState<{ total?: number } | null>(null);
  const [clientSecret, setClientSecret] = useState("");
  const [paymentIntentId, setPaymentIntentId] = useState("");
  const [stripe, setStripe] = useState<Stripe | null>(null);
  const [starting, setStarting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [orderNumber, setOrderNumber] = useState<string | undefined>();
  const payRef = useRef<(() => void) | null>(null);
  const seatRef = useRef<HTMLInputElement>(null);

  const isPickup = accessMode === "pickup";

  const buildMenuPath = useCallback((row: string, seat: string) => {
    const params = new URLSearchParams();
    if (row) params.set("row", row);
    if (seat) params.set("seat", seat);
    if (eventUuid) params.set("event", eventUuid);
    if (sample) params.set("sample", "");
    const q = params.toString().replace("sample=", "sample");
    const encoded = encodeURIComponent(decodeMenuParam(menuKey)); /* decoded first, so a key that is already encoded is never encoded twice */
    const base = venueUuid ? `/menu/${organizationUuid}/${encodeURIComponent(venueUuid)}/${encoded}/` : `/menu/${organizationUuid}/${encoded}/`;
    return q ? `${base}?${q}` : base;
  }, [organizationUuid, venueUuid, menuKey, eventUuid, sample]);

  /* how this menu is served (to the seat or for pickup), and where */
  useEffect(() => {
    if (sample) { setAccessMode("seat_delivery"); setLocationName("Meridian Centre"); return; }
    if (!organizationUuid || !menuKey) return;
    let cancelled = false;
    getPublicMenu(organizationUuid, menuKey, "-", "-", { venueUuid: venueUuid || undefined, eventUuid: eventUuid || undefined })
      .then((res) => { if (cancelled) return; setAccessMode(res?.data?.accessMode === "pickup" ? "pickup" : "seat_delivery"); setLocationName(res?.data?.location?.name || null); })
      .catch(() => { if (!cancelled) setAccessMode("seat_delivery"); });
    return () => { cancelled = true; };
  }, [sample, organizationUuid, menuKey, venueUuid, eventUuid]);

  /* where you sit: from the link, else the one remembered for this visit, else ask */
  useEffect(() => {
    if (!sample && (!organizationUuid || !menuKey)) return;
    if (accessMode === "pickup") { setShowGate(false); setReady(true); return; }
    if (rowFromQuery && seatFromQuery) { setRowName(rowFromQuery); setSeatName(seatFromQuery); setShowGate(false); setReady(true); return; }
    const remembered = sessionStorage.getItem(visitKey(organizationUuid, menuKey, venueUuid, eventUuid));
    if (remembered) {
      try {
        const { row, seat } = JSON.parse(remembered);
        if (row && seat) { router.replace(buildMenuPath(row, seat)); return; }
      } catch { sessionStorage.removeItem(visitKey(organizationUuid, menuKey, venueUuid, eventUuid)); }
    }
    setShowGate(true);
    setReady(true);
  }, [sample, accessMode, organizationUuid, menuKey, venueUuid, eventUuid, rowFromQuery, seatFromQuery, router, buildMenuPath]);

  useEffect(() => {
    if (!ready || showGate) return;
    if (sample) { setCategories(SAMPLE_CATS); setItems(SAMPLE_ITEMS); return; }
    if (!isPickup && (!rowName || !seatName)) return;
    let cancelled = false;
    setMenuLoading(true);
    setMenuError("");
    getPublicMenu(organizationUuid, menuKey, isPickup ? "-" : rowName, isPickup ? "-" : seatName, { venueUuid: venueUuid || undefined, eventUuid: eventUuid || undefined })
      .then((res) => { if (cancelled) return; setCategories(res.data?.categories || []); setItems(res.data?.items || []); setLocationName(res.data?.location?.name || null); })
      .catch(() => { if (!cancelled) setMenuError("We couldn’t load this menu. Please try again."); })
      .finally(() => { if (!cancelled) setMenuLoading(false); });
    return () => { cancelled = true; };
  }, [sample, ready, showGate, isPickup, organizationUuid, menuKey, rowName, seatName, venueUuid, eventUuid]);

  const lines = useMemo(() => Object.entries(cart).map(([id, quantity]) => { const item = items.find((r) => String(r.id) === id); return item ? { item, quantity } : null; }).filter(Boolean) as Array<{ item: MenuItem; quantity: number }>, [cart, items]);
  const count = lines.reduce((s, l) => s + l.quantity, 0);
  const subtotal = lines.reduce((s, l) => s + l.item.price * l.quantity, 0);
  const setQty = (id: string | number, n: number) => setCart((cur) => { const k = String(id); if (n <= 0) { const { [k]: _gone, ...rest } = cur; return rest; } return { ...cur, [k]: n }; });

  const payload = () => ({
    organizationUuid, sectionName: menuKey, venueUuid: venueUuid || undefined, eventUuid: eventUuid || undefined,
    fulfillmentType: isPickup ? "pickup" : "seat_delivery", rowName: isPickup ? undefined : rowName, seatName: isPickup ? undefined : seatName,
    items: lines.map(({ item, quantity }) => ({ itemId: item.id, quantity })),
  });

  /* the real total (fees and tax included) while the order is open */
  useEffect(() => {
    if (!sheetOpen || !lines.length || sample) { setPricing(null); return; }
    let cancelled = false;
    getPublicMenuPricing(payload()).then((res) => { if (!cancelled) setPricing(res.data?.pricing ?? null); }).catch(() => { if (!cancelled) setPricing(null); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetOpen, lines, isPickup, rowName, seatName, sample]);

  const total = pricing?.total ?? subtotal;
  const extra = Math.round((total - subtotal) * 100) / 100;

  const finalize = async (intentId?: string) => {
    if (sample) { setOrderNumber("1042"); }
    else { const res = await submitPublicMenuOrder({ ...payload(), paymentIntentId: intentId || undefined }); setOrderNumber(res.data?.orderNumber); }
    setCart({}); setClientSecret(""); setPaymentIntentId(""); setStripe(null); setStep("done");
  };

  const toPayment = async () => {
    if (!lines.length || starting || paying) return;
    setError("");
    if (sample) { setStep("pay"); return; }
    setStarting(true);
    try {
      const res = await createPublicMenuPaymentIntent(payload());
      const payment = res.data;
      if (payment.skipPayment) { setPaying(true); try { await finalize(); } catch (err) { setError(apiError(err, "We couldn’t place your order.")); } finally { setPaying(false); } return; }
      const key = process.env.NEXT_PUBLIC_STRIPE_KEY;
      if (!key) throw new Error("Missing Stripe key");
      setStripe(payment.stripeAccount ? await loadStripe(key, { stripeAccount: payment.stripeAccount }) : await loadStripe(key));
      setClientSecret(payment.clientSecret);
      setPaymentIntentId(payment.paymentIntentId);
      if (payment.pricing) setPricing(payment.pricing);
      setStep("pay");
    } catch (err) {
      setError(apiError(err, "We couldn’t start checkout. Please try again."));
    } finally {
      setStarting(false);
    }
  };

  const closeSheet = (o: boolean) => {
    if (o) { setSheetOpen(true); return; }
    if (paying) return;
    setSheetOpen(false);
    if (step === "done") setStep("review"); else if (step === "pay") { setStep("review"); setClientSecret(""); setStripe(null); }
    setError("");
  };

  const continueGate = () => {
    const row = gateRow.trim(), seat = gateSeat.trim();
    if (!row || !seat) return;
    if (rememberSeat) sessionStorage.setItem(visitKey(organizationUuid, menuKey, venueUuid, eventUuid), JSON.stringify({ row, seat }));
    /* go straight to the menu with this seat (the address is only updated so the link carries it): when the address already holds the same row and seat, navigating to it changes nothing, so the page must not wait for it */
    setRowName(row); setSeatName(seat); setShowGate(false);
    router.replace(buildMenuPath(row, seat));
  };

  /* one group per category (in the menu's own order); items whose category is missing or unknown go in a last group so nothing is hidden */
  const groups = useMemo(() => {
    const sorted = [...categories].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
    const out = sorted.map((c) => ({ id: String(c.id), name: c.name?.trim() || "Menu", items: items.filter((i) => String(i.categoryId) === String(c.id)) })).filter((g) => g.items.length);
    const known = new Set(sorted.map((c) => String(c.id)));
    const rest = items.filter((i) => !known.has(String(i.categoryId)));
    if (rest.length) out.push({ id: "more", name: out.length ? "More" : "Menu", items: rest });
    return out;
  }, [categories, items]);
  const jumpLock = useRef(0);
  const jumpTo = (id: string) => { jumpLock.current = Date.now() + 1100; setActiveCategory(id); document.getElementById(`menu-${id}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); };
  /* the chip that is lit is the section whose top has last passed under the sticky bar; at the very top it is the first, at the very bottom the last (a short last section could never reach the bar) */
  useEffect(() => {
    if (groups.length < 2) return;
    setActiveCategory(groups[0].id);
    let raf = 0;
    const update = () => {
      raf = 0;
      if (Date.now() < jumpLock.current) return;
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 6) { setActiveCategory(groups[groups.length - 1].id); return; }
      let cur = groups[0].id;
      for (const g of groups) { const el = document.getElementById(`menu-${g.id}`); if (el && el.getBoundingClientRect().top <= 170) cur = g.id; }
      setActiveCategory(cur);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); if (raf) cancelAnimationFrame(raf); };
  }, [groups]);
  const where = isPickup ? "Pickup" : `Row ${rowName} · Seat ${seatName}`;
  const stripeLook = { theme: dark ? ("night" as const) : ("stripe" as const), variables: { fontFamily: "Geist, system-ui, sans-serif", fontSizeBase: "16px", borderRadius: "14px", colorPrimary: "#97DD62", colorBackground: dark ? "#151517" : "#ffffff", colorText: dark ? "#F2F2F0" : "#111114", colorTextSecondary: dark ? "#A6A6A8" : "#5d5d63", colorDanger: "#E5645A" } };

  const titles = { review: ["Your order", isPickup ? "For pickup." : `Delivered to ${where}.`], pay: ["Pay securely", `You’ll be charged ${money(total)} only when you tap Pay.`], done: ["Order received", isPickup ? "We’ll have it ready for you." : "We’re getting it to your seat."] } as const;
  const cta = step === "review"
    ? <Button size="lg" disabled={!lines.length || starting || paying} onClick={toPayment}>{starting ? "One moment…" : "Continue to payment"}</Button>
    : step === "pay"
      ? <Button size="lg" disabled={paying || (!stripe && !sample)} onClick={() => { if (!sample) { payRef.current?.(); return; } setPaying(true); setTimeout(() => { setPaying(false); void finalize(); }, 900); }}>{paying ? "Processing…" : `Pay ${money(total)}`}</Button>
      : <Button size="lg" onClick={() => closeSheet(false)}>Done</Button>;

  const flow = (
    <FlowShell compact step={step === "review" ? 1 : step === "pay" ? 2 : 3} total={3} title={titles[step][0]} sub={titles[step][1]} cta={cta}
      onBack={step === "pay" ? () => { setStep("review"); setClientSecret(""); setStripe(null); setError(""); } : undefined}
      note={step === "pay" ? "Nothing is charged until you tap Pay." : step === "review" && lines.length > 0 ? (
        /* the total stays pinned above the button, whatever the length of the order */
        <GroupedList className="text-left">
          {extra > 0.005 && <GroupedListItem label="Fees and tax">{money(extra)}</GroupedListItem>}
          <GroupedListItem label="Total" className="[&>span:last-child]:text-[16px] [&>span:last-child]:font-semibold [&>span:first-child]:text-foreground">{money(total)}</GroupedListItem>
        </GroupedList>
      ) : undefined}>
      {step === "review" && (
        <>
          {error && <Alert variant="danger"><AlertIndicator /><AlertContent><AlertDescription>{error}</AlertDescription></AlertContent></Alert>}
          <ul className="grid">
            {lines.map(({ item, quantity }, i) => (
              <li key={String(item.id)} className={cn("flex items-center gap-3 py-3.5", i > 0 && "border-t border-border")}>
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <span className="line-clamp-2 text-[16px] font-semibold leading-snug [overflow-wrap:anywhere]">{itemName(item)}</span>
                  <span className="text-[14px] tabular-nums">{priceLabel(item.price * quantity)}{quantity > 1 && item.price > 0 && <span className="text-ink2"> · {money(item.price)} each</span>}</span>
                </div>
                <Stepper qty={quantity} onChange={(n) => setQty(item.id, n)} label={itemName(item)} />
              </li>
            ))}
          </ul>
        </>
      )}
      {step === "pay" && (
        <>
          {error && <Alert variant="danger"><AlertIndicator /><AlertContent><AlertDescription>{error}</AlertDescription></AlertContent></Alert>}
          {sample ? (
            <div className="grid gap-4">
              <div className="grid gap-2"><Label htmlFor="m-num">Card number</Label><Input id="m-num" inputMode="numeric" autoComplete="off" placeholder="4242 4242 4242 4242" /></div>
              <div className="grid grid-cols-2 gap-3"><div className="grid gap-2"><Label htmlFor="m-exp">Expiry</Label><Input id="m-exp" inputMode="numeric" autoComplete="off" placeholder="MM / YY" /></div><div className="grid gap-2"><Label htmlFor="m-cvc">CVC</Label><Input id="m-cvc" inputMode="numeric" autoComplete="off" placeholder="123" /></div></div>
              <p className="text-[14px] text-ink2">Sample page: nothing is charged, whatever you type.</p>
            </div>
          ) : stripe && clientSecret ? (
            <Elements key={`${clientSecret}-${dark ? "d" : "l"}`} stripe={stripe} options={{ clientSecret, appearance: stripeLook, fonts: [{ cssSrc: "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&display=swap" }] }}>
              <PayForm payRef={payRef} onBusy={setPaying} onDone={async (id) => { try { await finalize(id || paymentIntentId); } catch (err) { setError(apiError(err, "We took your payment but couldn’t place the order. Please contact the venue.")); } }} onError={setError} />
            </Elements>
          ) : null}
          <GroupedList><GroupedListItem label="Total to be charged" className="[&>span:last-child]:text-[17px] [&>span:last-child]:font-semibold">{money(total)}</GroupedListItem></GroupedList>
        </>
      )}
      {step === "done" && (
        <>
          <div className="my-auto flex flex-col items-center gap-4 text-center">
            <div className="size-24"><After ms={280}><StatusMark tone="success" size={96} label="" /></After></div>
            {orderNumber && <div className="flex flex-col items-center gap-1"><p className="text-[15px] text-ink2">Order number</p><p className="text-[44px] font-semibold leading-none tracking-[-0.04em] tabular-nums">#{orderNumber}</p></div>}
            <p className="max-w-[28ch] text-balance text-[15px] leading-snug text-ink2">{isPickup ? "Show this number at the pickup counter." : `Delivering to ${where}.`}</p>
          </div>
          <Tracker steps={[
            { title: "Order received", sub: "Your payment went through.", state: "done" },
            { title: "Being prepared", sub: "The kitchen has it.", state: "now" },
            { title: isPickup ? "Ready for pickup" : "On its way to your seat", sub: isPickup ? "We’ll call your number." : `Heading to ${where}.`, state: "next" },
          ]} />
        </>
      )}
    </FlowShell>
  );

  const frame = (children: React.ReactNode) => (
    <div data-scroll-root className="min-h-screen bg-background text-foreground"><main className="mx-auto w-full max-w-[760px] px-4 pb-28 pt-[104px] sm:px-8 md:pt-[124px]">{children}</main></div>
  );

  if (!ready) return frame(<div className="grid gap-4" aria-busy="true" aria-label="Loading menu"><Skeleton className="h-10 w-2/3 rounded-xl" /><Skeleton className="h-12 rounded-full" /><Skeleton className="h-28 rounded-[24px]" /><Skeleton className="h-28 rounded-[24px]" /></div>);

  if (showGate) {
    const section = menuKeyLabel.replace(/^section\s+/i, "");
    /* the page sets touch-screen inputs to 16px (so iOS does not zoom); the ! keeps this larger size over that rule */
    const tile = "text-center !text-[24px] font-semibold tracking-[-0.02em]"; /* the library's largest field height (lg: 48px, 44px from md); only the text is set here */
    return frame(
      <div className="mx-auto grid max-w-[520px] gap-8">
        <div className="grid gap-3">
          <p className="text-[14px] font-medium leading-snug text-ink2 [overflow-wrap:anywhere]">{locationName ?? "Seat delivery"}</p>
          <h1 className="text-balance text-[clamp(26px,7.4vw,32px)] font-semibold leading-[1.1] tracking-[-0.03em]">Where are you sitting?</h1>
          <p className="text-[16px] leading-snug text-ink2">We’ll bring your order straight to your seat.</p>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); continueGate(); }} className="grid gap-4">
          {/* the section comes from the code that was scanned: shown in full in a box above, however long its name is; the row and the seat below start filled in when the seat is known, so changing them is typing over */}
          <div className="grid gap-2"><Label htmlFor="sec" className="text-center">Section</Label><Textarea id="sec" disabled readOnly rows={1} value={section} className="resize-none text-center text-[17px] font-semibold leading-snug tracking-[-0.01em] [overflow-wrap:anywhere] md:text-[17px]" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2"><Label htmlFor="row" className="text-center">Row</Label><Input id="row" size="lg" autoFocus autoComplete="off" autoCapitalize="characters" enterKeyHint="next" placeholder="F" value={gateRow} onChange={(e) => setGateRow(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); seatRef.current?.focus(); } }} className={tile} /></div>
            <div className="grid gap-2"><Label htmlFor="seat" className="text-center">Seat</Label><Input id="seat" ref={seatRef} size="lg" autoComplete="off" enterKeyHint="done" placeholder="7" value={gateSeat} onChange={(e) => setGateSeat(e.target.value)} className={tile} /></div>
          </div>
          <p className="px-1 text-center text-[14px] text-ink2">Your row and seat are printed on your ticket.</p>
          {/* the switch has its own 44px row and a clear gap above the main button, so one thumb never lands on the other */}
          <div className="flex min-h-11 items-center"><Switch checked={rememberSeat} onCheckedChange={setRememberSeat} label="Remember this seat" /></div>
          <Button type="submit" size="lg" className="w-full" disabled={!gateRow.trim() || !gateSeat.trim()}>See the menu</Button>
        </form>
      </div>
    );
  }

  return (
    <>
      {frame(
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
            <p className="text-[13px] font-medium text-ink2">{isPickup ? "Pickup menu" : "Seat delivery"}</p>
            <h1 title={locationName || menuKeyLabel} className="line-clamp-3 text-[clamp(24px,6.4vw,32px)] font-semibold leading-[1.1] tracking-[-0.03em] [overflow-wrap:anywhere]">{locationName || menuKeyLabel}</h1>
            {isPickup && <p className="text-[17px] leading-snug text-ink2">Order ahead and pick it up at the counter.</p>}
            {/* where it is going, said in full as text, with the one way to change it (no pills, no icon) */}
            {!isPickup && (
              <div className="flex items-center justify-between gap-4 border-y border-border py-3">
                <div className="grid min-w-0 gap-0.5">
                  <span className="text-[13px] text-ink2">Delivering to</span>
                  <span className="text-[16px] font-semibold leading-snug [overflow-wrap:anywhere]">{/^section\b/i.test(menuKeyLabel) ? menuKeyLabel : `Section ${menuKeyLabel}`} · {where}</span>
                </div>
                <Button variant="ghost" size="sm" className="-mr-2 shrink-0" onClick={() => { setGateRow(rowName); setGateSeat(seatName); setShowGate(true); }} aria-label="Change seat">Change</Button>
              </div>
            )}
          </div>

          {menuLoading ? (
            <div className="grid gap-3" aria-busy="true"><Skeleton className="h-12 rounded-full" /><Skeleton className="h-24 rounded-[24px]" /><Skeleton className="h-24 rounded-[24px]" /></div>
          ) : menuError ? (
            <Card variant="secondary" className="p-5"><p className="text-[16px]">{menuError}</p><Button variant="secondary" size="md" className="w-fit" onClick={() => router.refresh()}>Try again</Button></Card>
          ) : (
            <>
              {/* the menu as it is on a stand: one section per category, each a single grouped list; the chips jump between sections and follow where you are */}
              {groups.length > 1 && (
                <div className="sticky top-[84px] z-10 -mx-4 bg-background/85 px-4 py-2 backdrop-blur-xl sm:mx-0 sm:px-0">
                  <Chips<string> label="Menu sections" value={activeCategory} onChange={jumpTo} items={groups.map((g) => ({ id: g.id, label: g.name }))} />
                </div>
              )}
              <div className="grid gap-9">
                {groups.map((g) => (
                  <section key={g.id} id={`menu-${g.id}`} aria-labelledby={`menu-h-${g.id}`} className="grid scroll-mt-[150px] gap-3">
                    {groups.length > 1 && <h2 id={`menu-h-${g.id}`} className="flex items-baseline justify-between gap-3 px-1 text-[20px] font-semibold tracking-[-0.02em]"><span className="[overflow-wrap:anywhere]">{g.name}</span><span className="shrink-0 text-[14px] font-normal tabular-nums text-ink2">{g.items.length}</span></h2>}
                    <ul className="grid overflow-hidden rounded-[24px] bg-secondary/70 [:root[data-nt=light]_&]:bg-secondary/35">
                      {g.items.map((item, i) => {
                        const qty = cart[String(item.id)] || 0;
                        const out = item.available === false;
                        return (
                          <li key={String(item.id)} className={cn("flex items-center gap-3 px-4 py-3.5", i > 0 && "border-t border-border", out && "opacity-60")}>
                            <div className="grid min-w-0 flex-1 gap-0.5">
                              <p className="text-[16px] font-semibold leading-snug tracking-[-0.01em] [overflow-wrap:anywhere]">{itemName(item)}</p>
                              {item.description && <Desc text={item.description} />}
                              <p className="text-[15px] font-medium tabular-nums text-foreground">{priceLabel(item.price)}</p>
                            </div>
                            {/* the control takes only the room it needs (a 40px plus, or the stepper once the item is in the order), so the text keeps the width and the row stays short */}
                            <div className="flex shrink-0 justify-end">
                              {out ? <Badge variant="neutral" size="lg">Sold out</Badge>
                                : qty > 0 ? <Stepper qty={qty} onChange={(n) => setQty(item.id, n)} label={itemName(item)} />
                                : <Button variant="secondary" size="md" iconOnly onClick={() => setQty(item.id, 1)} aria-label={`Add ${itemName(item)}`}><Plus weight="bold" aria-hidden /></Button>}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
              {!items.length && <p className="px-1 text-[15px] text-ink2">Nothing here right now.</p>}
            </>
          )}
        </div>
      )}

      {count > 0 && (
        <DockBar title={`${count} item${count === 1 ? "" : "s"}`} hint={money(subtotal)} action={<DockButton onClick={() => { setStep("review"); setSheetOpen(true); }}>View order</DockButton>} />
      )}

      <ResponsiveSheet open={sheetOpen} onOpenChange={closeSheet} title="Your order" description="Review your order and pay. Nothing is charged until the last step." bare>
        <SheetPage scroll={false}>{flow}</SheetPage>
      </ResponsiveSheet>
    </>
  );
}

export { decodeMenuParam };
