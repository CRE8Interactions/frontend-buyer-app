import { formatCurrency } from "@/lib/helpers";
import {
  promoSummaryLabel,
  readCheckoutPromoLabelSnapshot,
} from "@/lib/checkoutPromo";
import {
  resolveCheckoutFeeLines,
  type CheckoutFeeCart,
} from "@/lib/checkoutTicketFees";
import {
  flexPackLedgerCustomFeeRowsForCart,
  flexPackQuotedProcessingFee,
  parseFlexPackPrice,
  type FlexPackQuoteInput,
} from "@/lib/flexPackFees";

const LEDGER_SNAPSHOT_PREFIX = "bt-checkout-ledger:";

function pricingObjectRecords(
  pricingObjects: unknown,
): Array<Record<string, unknown>> {
  const list = Array.isArray(pricingObjects)
    ? pricingObjects
    : pricingObjects
      ? [pricingObjects]
      : [];
  return list.filter(
    (entry): entry is Record<string, unknown> =>
      Boolean(entry) && typeof entry === "object",
  );
}

function ticketCost(row: Record<string, unknown>): number | undefined {
  const cost = Number(row.cost);
  if (Number.isFinite(cost) && cost > 0) return cost;
  for (const key of ["am_pricing_object", "priceObject", "pricingObject"]) {
    const nested = row[key];
    if (!nested || typeof nested !== "object") continue;
    const totalDue = Number((nested as Record<string, unknown>).totalDue);
    if (Number.isFinite(totalDue) && totalDue > 0) return totalDue;
  }
  return undefined;
}

export type LedgerRow = { label: string; value: string; strike?: boolean };

export type LedgerCart = Omit<CheckoutFeeCart, "tickets"> & {
  tickets?: Array<Record<string, unknown>>;
  package?: { events?: Array<unknown> } | null;
  flex_pack?: ({ gameTickets?: number; price?: unknown } & FlexPackQuoteInput) | null;
  access_pass_template?: unknown | null;
  packageWebsiteFeeSnapshot?: unknown;
  total?: number;
};

function itemsOf(cart: LedgerCart) {
  const count = cart.access_pass_template
    ? 1
    : cart.flex_pack
      ? Number(cart.flex_pack.gameTickets || 0)
      : cart.package
        ? (cart.package.events?.length || 0)
        : (cart.tickets?.length || 0);
  const label = cart.access_pass_template
    ? count === 1
      ? "Pass"
      : "Passes"
    : cart.flex_pack
      ? count === 1
        ? "Voucher"
        : "Vouchers"
      : count === 1
        ? "item"
        : "items";
  return { count, label };
}

function eventTicketFirstRow(
  cart: LedgerCart,
  fees: ReturnType<typeof resolveCheckoutFeeLines>,
  count: number,
): LedgerRow | null {
  if (cart.flex_pack || cart.access_pass_template || cart.package || count <= 0) {
    return null;
  }
  const primary = fees.primary;
  if (primary?.groups.length === 1) {
    const group = primary.groups[0];
    return {
      label: `Tickets: ${formatCurrency(group.unitPrice)} × ${group.quantity}`,
      value: formatCurrency(group.subtotal),
    };
  }
  if (primary?.groups.length) {
    const subtotal = primary.groups.reduce((sum, g) => sum + g.subtotal, 0);
    const qty = primary.groups.reduce((sum, g) => sum + g.quantity, 0);
    const unit = qty > 0 ? subtotal / qty : 0;
    return {
      label: `Tickets: ${formatCurrency(unit)} × ${qty}`,
      value: formatCurrency(subtotal),
    };
  }
  const sub =
    Number(cart.total ?? 0) -
    fees.serviceFee -
    fees.facilityFee -
    fees.processingFee -
    fees.tax;
  if (sub > 0) {
    return {
      label: `Tickets: ${formatCurrency(sub / count)} × ${count}`,
      value: formatCurrency(sub),
    };
  }
  if (count > 0) {
    return {
      label: `Tickets: ${formatCurrency(0)} × ${count}`,
      value: formatCurrency(0),
    };
  }
  return null;
}

function flexPackFirstRow(cart: LedgerCart, count: number): LedgerRow | null {
  if (!cart.flex_pack || count <= 0) return null;
  const packPrice = parseFlexPackPrice(cart.flex_pack);
  return {
    label: `Vouchers: ${formatCurrency(packPrice / count)} × ${count}`,
    value: formatCurrency(packPrice),
  };
}

/** What the total is made of: items, fees, tax (always shown), donation. */
export function ledgerOf(
  cart: LedgerCart,
  donation: number,
  was: number | null,
): LedgerRow[] {
  const { count, label } = itemsOf(cart);
  const fees = resolveCheckoutFeeLines(cart);
  const ticketRow = eventTicketFirstRow(cart, fees, count);
  const voucherRow = flexPackFirstRow(cart, count);
  const fallbackRow: LedgerRow = {
    label: `${count} ${label}`,
    value: "",
  };
  let firstRow = ticketRow ?? voucherRow ?? fallbackRow;
  if (was != null) {
    firstRow = {
      ...firstRow,
      value: formatCurrency(was),
      strike: true,
    };
  }
  const rows: LedgerRow[] = [firstRow];
  const itemizedEventTickets =
    !cart.flex_pack &&
    !cart.access_pass_template &&
    !cart.package &&
    count > 0;
  const alwaysShowTicketFees = itemizedEventTickets || Boolean(cart.flex_pack && count > 0);
  if (alwaysShowTicketFees || fees.processingFee > 0) {
    rows.push({
      label: "Processing Fee",
      value: formatCurrency(fees.processingFee),
    });
  }
  if (alwaysShowTicketFees || fees.serviceFee > 0) {
    rows.push({ label: "Service Fee", value: formatCurrency(fees.serviceFee) });
  }
  if (!cart.flex_pack && fees.facilityFee > 0) {
    rows.push({
      label: "Facility Fee",
      value: formatCurrency(fees.facilityFee),
    });
  }
  if (cart.flex_pack) {
    for (const line of flexPackLedgerCustomFeeRowsForCart(cart)) {
      rows.push({
        label: line.name,
        value: formatCurrency(line.amount),
      });
    }
  }
  rows.push({
    label: "Tax",
    value: formatCurrency(fees.tax),
  });
  if (donation > 0) rows.push({ label: "Donation", value: formatCurrency(donation) });
  return rows.filter(
    (r) =>
      r.value ||
      r.label === "Tax" ||
      r.label === "Processing Fee" ||
      r.label === "Service Fee",
  );
}

/** Checkout payment step: keep the cart the buyer saw for success/receipt after reload. */
export function saveCheckoutLedgerSnapshot(
  paymentIntentId: string,
  cart: LedgerCart,
): void {
  if (typeof sessionStorage === "undefined" || !paymentIntentId) return;
  try {
    sessionStorage.setItem(
      `${LEDGER_SNAPSHOT_PREFIX}${paymentIntentId}`,
      JSON.stringify({
        tickets: cart.tickets,
        am_pricing_objects: cart.am_pricing_objects,
        total: cart.total,
        serviceFee: cart.serviceFee,
        processingFee: cart.processingFee,
        estimatedProcessingFee: cart.estimatedProcessingFee,
        facilityFee: cart.facilityFee,
        salesTax: cart.salesTax,
        totalTax: cart.totalTax,
        priceObject: cart.priceObject,
        package: cart.package,
        flex_pack: cart.flex_pack,
        access_pass_template: cart.access_pass_template,
        packageWebsiteFeeSnapshot: cart.packageWebsiteFeeSnapshot,
      } satisfies LedgerCart),
    );
  } catch {
    /* storage full or private mode */
  }
}

export function readCheckoutLedgerSnapshot(
  paymentIntentId: string,
): LedgerCart | null {
  if (typeof sessionStorage === "undefined" || !paymentIntentId) return null;
  try {
    const raw = sessionStorage.getItem(
      `${LEDGER_SNAPSHOT_PREFIX}${paymentIntentId}`,
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LedgerCart;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

/** Fill gaps in API orders (priceObject snapshot, per-ticket pricing, costs). */
export function normalizeOrderForLedger(
  order: Record<string, unknown>,
): Record<string, unknown> {
  const priceObject = order.priceObject as Record<string, unknown> | undefined;
  const next = { ...order };
  if (priceObject) {
    for (const key of [
      "serviceFee",
      "processingFee",
      "estimatedProcessingFee",
      "salesTax",
      "totalTax",
      "facilityFee",
      "am_pricing_objects",
      "packageWebsiteFeeSnapshot",
    ] as const) {
      if (next[key] == null && priceObject[key] != null) {
        next[key] = priceObject[key];
      }
    }
  }

  const tickets = Array.isArray(order.tickets)
    ? [...(order.tickets as Array<Record<string, unknown>>)]
    : null;
  if (!tickets) return next;

  const pricingFromTickets: Array<Record<string, unknown>> = [];
  let changed = false;
  for (let i = 0; i < tickets.length; i++) {
    const raw = tickets[i];
    if (!raw || typeof raw !== "object") continue;
    const row = { ...raw } as Record<string, unknown>;
    for (const key of ["am_pricing_object", "priceObject", "pricingObject"]) {
      pricingFromTickets.push(...pricingObjectRecords(row[key]));
    }
    const cost = ticketCost(row);
    if (cost != null && row.cost !== cost) {
      row.cost = cost;
      changed = true;
    }
    tickets[i] = row;
  }
  if (changed) next.tickets = tickets;
  if (
    !pricingObjectRecords(next.am_pricing_objects).length &&
    pricingFromTickets.length
  ) {
    next.am_pricing_objects = pricingFromTickets;
  }
  return next;
}

/** Paid order + optional checkout snapshot → cart shape for `ledgerOf`. */
export function ledgerCartForPaidOrder(
  order: Record<string, unknown>,
  paymentIntentId?: string,
): LedgerCart {
  const fromOrder = ledgerCartFromOrder(
    normalizeOrderForLedger(order),
  );
  const snapshot = paymentIntentId
    ? readCheckoutLedgerSnapshot(paymentIntentId)
    : null;
  if (!snapshot) return fromOrder;
  const packageWebsiteFeeSnapshot =
    fromOrder.packageWebsiteFeeSnapshot ?? snapshot.packageWebsiteFeeSnapshot;
  const flexLedgerCart: LedgerCart = {
    ...fromOrder,
    tickets: snapshot.tickets?.length ? snapshot.tickets : fromOrder.tickets,
    am_pricing_objects:
      snapshot.am_pricing_objects ?? fromOrder.am_pricing_objects,
    package: fromOrder.package ?? snapshot.package,
    flex_pack: fromOrder.flex_pack ?? snapshot.flex_pack,
    access_pass_template:
      fromOrder.access_pass_template ?? snapshot.access_pass_template,
    packageWebsiteFeeSnapshot,
  };
  if (flexLedgerCart.flex_pack) {
    const quotedProcessing = flexPackQuotedProcessingFee(flexLedgerCart);
    if (quotedProcessing != null) {
      flexLedgerCart.processingFee = quotedProcessing;
    } else if (snapshot.processingFee != null) {
      flexLedgerCart.processingFee = snapshot.processingFee;
    }
  }
  return flexLedgerCart;
}

/** Map a paid order to the cart shape `ledgerOf` expects (checkout and success share one breakdown). */
export function ledgerCartFromOrder(order: Record<string, unknown>): LedgerCart {
  const priceObject = order.priceObject as Record<string, unknown> | undefined;
  const cart: LedgerCart = {
    tickets: order.tickets as Array<Record<string, unknown>> | undefined,
    total: Number(order.total ?? 0),
    serviceFee: order.serviceFee as number | undefined,
    processingFee: order.processingFee as number | undefined,
    estimatedProcessingFee: order.estimatedProcessingFee as number | undefined,
    facilityFee: order.facilityFee as number | undefined,
    salesTax: order.salesTax as number | undefined,
    totalTax: order.totalTax as number | undefined,
    priceObject: priceObject ?? undefined,
    am_pricing_objects:
      order.am_pricing_objects ?? priceObject?.am_pricing_objects,
    package: order.package as LedgerCart["package"],
    flex_pack: order.flex_pack as LedgerCart["flex_pack"],
    access_pass_template: order.access_pass_template,
    packageWebsiteFeeSnapshot: order.packageWebsiteFeeSnapshot,
  };
  const quotedProcessing = flexPackQuotedProcessingFee(cart);
  if (quotedProcessing != null) {
    cart.processingFee = quotedProcessing;
  }
  return cart;
}

function promoLabelFromPromoField(promo: unknown): string | null {
  if (!promo) return null;
  if (typeof promo === "string") {
    const text = promo.trim();
    return text ? promoSummaryLabel(text) : null;
  }
  if (typeof promo !== "object") return null;
  const p = promo as { name?: string; code?: string };
  const name = String(p.name ?? "").trim();
  const code = String(p.code ?? "").trim();
  if (name) return promoSummaryLabel(name);
  if (code) return promoSummaryLabel(code);
  return null;
}

function promoLabelFromOrder(
  order: Record<string, unknown>,
  paymentIntentId?: string,
): string {
  for (const key of ["promoCode", "redemptionCode"] as const) {
    const label = promoLabelFromPromoField(order[key]);
    if (label && label !== "Promo") return label;
  }
  const snap = readCheckoutPromoLabelSnapshot(paymentIntentId);
  if (snap) return promoSummaryLabel(snap);
  return promoSummaryLabel();
}

/** Fee rows on the checkout success screen and receipt — same labels and order as payment step. */
export function orderLedgerRows(
  order: Record<string, unknown>,
  donation = 0,
  paymentIntentId?: string,
): LedgerRow[] {
  const rows = ledgerOf(
    ledgerCartForPaidOrder(order, paymentIntentId),
    donation,
    null,
  );
  const discount = Number(order.discountApplied ?? 0);
  if (discount > 0) {
    rows.push({
      label: promoLabelFromOrder(order, paymentIntentId),
      value: `-${formatCurrency(discount)}`,
    });
  }
  return rows;
}