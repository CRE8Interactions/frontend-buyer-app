/** Fee lines for event-ticket checkout when amounts live on am_pricing_objects. */

function finiteMoney(value: unknown): number | undefined {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : undefined;
}

function roundToCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function toCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100);
}

function positiveAmount(value: unknown): number {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

function pricingObjectRecords(pricingObjects: unknown): Array<Record<string, unknown>> {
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

function matchPricingObjectForTicket(
  ticket: Record<string, unknown>,
  pricingObjects: Array<Record<string, unknown>>,
): Record<string, unknown> | null {
  if (!pricingObjects.length) return null;
  if (pricingObjects.length === 1) return pricingObjects[0];

  const nested = ticket.am_pricing_object;
  const nestedRecord =
    nested && typeof nested === "object"
      ? (nested as Record<string, unknown>)
      : null;
  const pricingLevelId = Number(
    nestedRecord?.id ?? ticket.pricingLevelId ?? ticket.pricing_level_id,
  );
  if (Number.isFinite(pricingLevelId) && pricingLevelId > 0) {
    const byId = pricingObjects.find((entry) => Number(entry.id) === pricingLevelId);
    if (byId) return byId;
  }

  const plName = ticket.PLName || ticket.pricingLevelName || nestedRecord?.name;
  if (typeof plName === "string" && plName) {
    const byName = pricingObjects.find((entry) => entry.name === plName);
    if (byName) return byName;
  }

  const ticketCost = Number(ticket.cost);
  if (Number.isFinite(ticketCost)) {
    const byTotalDue = pricingObjects.find(
      (entry) => Number(entry.totalDue) === ticketCost,
    );
    if (byTotalDue) return byTotalDue;

    const byOfferPrice = pricingObjects.find(
      (entry) => Number(entry.offerPrice) === ticketCost,
    );
    if (byOfferPrice) return byOfferPrice;
  }

  return pricingObjects[0];
}

function ticketUnitAmount(ticket?: Record<string, unknown> | null): number {
  if (!ticket) return 0;
  const listing = ticket.listing as Record<string, unknown> | undefined;
  const nested =
    (ticket.package_ticket as Record<string, unknown> | undefined)?.price ??
    listing?.price ??
    listing?.askingPrice ??
    (ticket.ticket as Record<string, unknown> | undefined)?.price;
  const resaleAsking =
    ticket.resale === true ||
    (ticket.listingId != null && String(ticket.listingId) !== "")
      ? ticket.listingAskingPrice
      : undefined;
  return (
    positiveAmount(ticket.cost) ||
    positiveAmount(ticket.price) ||
    positiveAmount(ticket.amount) ||
    positiveAmount(ticket.faceValue) ||
    positiveAmount(resaleAsking) ||
    positiveAmount(ticket.listingPrice) ||
    positiveAmount(ticket.packagePrice) ||
    positiveAmount(nested)
  );
}

function isComplimentaryTicket(ticket: Record<string, unknown>): boolean {
  if (ticket.free === true) return true;
  const offer = ticket.offer;
  if (!offer || typeof offer !== "object") return false;
  return (offer as Record<string, unknown>).freeOffer === true;
}

function primaryTicketOfferLabel(ticket: Record<string, unknown>): string {
  const offer = ticket.offer;
  if (typeof offer === "string" && offer.trim()) return offer.trim();
  if (offer && typeof offer === "object") {
    const nested =
      (offer as Record<string, unknown>).name ||
      (
        (offer as Record<string, unknown>).data as
          | { attributes?: { name?: string }; name?: string }
          | undefined
      )?.attributes?.name ||
      (
        (offer as Record<string, unknown>).data as { name?: string } | undefined
      )?.name ||
      "";
    if (String(nested).trim()) return String(nested).trim();
  }
  if (typeof ticket.offerName === "string" && ticket.offerName.trim()) {
    return ticket.offerName.trim();
  }
  return (
    (typeof ticket.name === "string" && ticket.name.trim()) || "Standard Admission"
  );
}

function pricingObjectFeeParts(pricingObject: Record<string, unknown>) {
  return {
    ticketPrice:
      finiteMoney(pricingObject.offerPrice) ?? finiteMoney(pricingObject.basePrice),
    serviceFee: finiteMoney(pricingObject.serviceFee) ?? 0,
    facilityFee:
      finiteMoney(pricingObject.ticketFacilityFee) ??
      finiteMoney(pricingObject.facilityFee) ??
      0,
    salesTax:
      finiteMoney(pricingObject.taxPerTicket) ??
      finiteMoney(pricingObject.salesTax) ??
      0,
    processingFee:
      finiteMoney(pricingObject.paymentProcessingFee) ??
      finiteMoney(pricingObject.estimatedPaymentProcessingFee) ??
      0,
    chargeBackProtection: finiteMoney(pricingObject.chargeBackProtection) ?? 0,
  };
}

export type PrimaryTicketFeeGroup = {
  label: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
};

export type PrimaryTicketFeeBreakdown = {
  groups: PrimaryTicketFeeGroup[];
  serviceFee: number;
  facilityFee: number;
  salesTax: number;
  processingFee: number;
  chargeBackProtection: number;
};

export type IncludedTicketPriceBreakdown = {
  tax: number;
  processingFee: number;
  serviceFee: number;
};

export function includedTicketPriceBreakdown(
  tickets: unknown,
  pricingObjects: unknown,
): IncludedTicketPriceBreakdown {
  const rows = Array.isArray(tickets) ? tickets : [];
  const objects = pricingObjectRecords(pricingObjects);
  const totals = { tax: 0, processingFee: 0, serviceFee: 0 };
  if (!rows.length || !objects.length) return totals;

  for (const ticket of rows) {
    if (!ticket || typeof ticket !== "object") continue;
    const pricingObject = matchPricingObjectForTicket(
      ticket as Record<string, unknown>,
      objects,
    );
    if (!pricingObject) continue;
    totals.tax +=
      finiteMoney(pricingObject.taxPerTicket) ??
      finiteMoney(pricingObject.salesTax) ??
      0;
    totals.processingFee +=
      finiteMoney(pricingObject.estimatedPaymentProcessingFee) ??
      finiteMoney(pricingObject.paymentProcessingFee) ??
      0;
    totals.serviceFee += finiteMoney(pricingObject.serviceFee) ?? 0;
  }

  return {
    tax: roundToCents(totals.tax),
    processingFee: roundToCents(totals.processingFee),
    serviceFee: roundToCents(totals.serviceFee),
  };
}

/**
 * Split an all-in event ticket into face price and fee lines.
 * Null unless every paid ticket's parts add back up to its cost.
 */
export function getPrimaryTicketFeeBreakdown(
  tickets: unknown,
  pricingObjects: unknown,
): PrimaryTicketFeeBreakdown | null {
  const rows = Array.isArray(tickets) ? tickets : [];
  const objects = pricingObjectRecords(pricingObjects);
  if (!rows.length || !objects.length) return null;

  const groups = new Map<string, PrimaryTicketFeeGroup>();
  const totals = {
    serviceFee: 0,
    facilityFee: 0,
    salesTax: 0,
    processingFee: 0,
    chargeBackProtection: 0,
  };
  let paidCount = 0;

  for (const ticket of rows) {
    if (!ticket || typeof ticket !== "object") return null;
    const row = ticket as Record<string, unknown>;
    const label = primaryTicketOfferLabel(row);
    const recordedCost = finiteMoney(row.cost) ?? 0;
    const cost = recordedCost > 0 ? recordedCost : ticketUnitAmount(row);

    if (isComplimentaryTicket(row) || cost <= 0) {
      const key = `${label}:0.00`;
      const existing = groups.get(key);
      if (existing) {
        existing.quantity += 1;
      } else {
        groups.set(key, { label, unitPrice: 0, quantity: 1, subtotal: 0 });
      }
      continue;
    }

    const pricingObject = matchPricingObjectForTicket(row, objects);
    if (!pricingObject) return null;

    const parts = pricingObjectFeeParts(pricingObject);
    if (parts.ticketPrice === undefined) return null;

    const summed = roundToCents(
      parts.ticketPrice +
        parts.serviceFee +
        parts.facilityFee +
        parts.salesTax +
        parts.processingFee +
        parts.chargeBackProtection,
    );
    if (toCents(summed) !== toCents(cost)) return null;

    paidCount += 1;
    totals.serviceFee += parts.serviceFee;
    totals.facilityFee += parts.facilityFee;
    totals.salesTax += parts.salesTax;
    totals.processingFee += parts.processingFee;
    totals.chargeBackProtection += parts.chargeBackProtection;

    const unitPrice = roundToCents(parts.ticketPrice);
    const key = `${label}:${unitPrice.toFixed(2)}`;
    const existing = groups.get(key);
    if (existing) {
      existing.quantity += 1;
      existing.subtotal = roundToCents(existing.subtotal + unitPrice);
    } else {
      groups.set(key, {
        label,
        unitPrice,
        quantity: 1,
        subtotal: unitPrice,
      });
    }
  }

  const hasItemizedAmount =
    totals.serviceFee > 0 ||
    totals.facilityFee > 0 ||
    totals.salesTax > 0 ||
    totals.processingFee > 0 ||
    totals.chargeBackProtection > 0;
  if (!paidCount || !hasItemizedAmount) return null;

  return {
    groups: [...groups.values()],
    serviceFee: roundToCents(totals.serviceFee),
    facilityFee: roundToCents(totals.facilityFee),
    salesTax: roundToCents(totals.salesTax),
    processingFee: roundToCents(totals.processingFee),
    chargeBackProtection: roundToCents(totals.chargeBackProtection),
  };
}

export type CheckoutFeeCart = {
  tickets?: unknown;
  am_pricing_objects?: unknown;
  serviceFee?: number;
  processingFee?: number;
  estimatedProcessingFee?: number;
  salesTax?: number;
  totalTax?: number;
};

function pricingObjectsForCart(cart: CheckoutFeeCart): unknown {
  const root = cart.am_pricing_objects;
  if (pricingObjectRecords(root).length) return root;
  if (!Array.isArray(cart.tickets)) return root;
  const fromTickets: Array<Record<string, unknown>> = [];
  for (const ticket of cart.tickets) {
    if (!ticket || typeof ticket !== "object") continue;
    const row = ticket as Record<string, unknown>;
    for (const key of ["am_pricing_object", "priceObject", "pricingObject"]) {
      fromTickets.push(...pricingObjectRecords(row[key]));
    }
  }
  return fromTickets.length ? fromTickets : root;
}

export function resolveCheckoutFeeLines(cart: CheckoutFeeCart) {
  const pricingObjects = pricingObjectsForCart(cart);
  const primary = getPrimaryTicketFeeBreakdown(cart.tickets, pricingObjects);
  const included = includedTicketPriceBreakdown(cart.tickets, pricingObjects);

  const estimatedProcessing = Number(cart.estimatedProcessingFee);
  const processingFee = primary
    ? primary.processingFee
    : estimatedProcessing > 0
      ? estimatedProcessing
      : Number(cart.processingFee || 0) || included.processingFee;
  const serviceFee = primary
    ? primary.serviceFee
    : Number(cart.serviceFee || 0) || included.serviceFee;

  const additiveTax = Number(cart.totalTax ?? 0);
  const tax =
    additiveTax > 0
      ? additiveTax
      : Number(cart.salesTax ?? 0) || primary?.salesTax || included.tax;

  return { primary, processingFee, serviceFee, tax };
}