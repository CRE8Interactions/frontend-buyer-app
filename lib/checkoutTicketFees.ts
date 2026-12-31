import {
  flexPackQuotedProcessingFee,
  getFlexPackVoucherServiceFee,
} from "@/lib/flexPackFees";
import { ticketGroupIsResale } from "@/lib/resaleInventory";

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

function ticketNestedPricingObject(
  ticket: Record<string, unknown>,
): Record<string, unknown> | null {
  for (const key of ["am_pricing_object", "priceObject", "pricingObject"]) {
    const nested = ticket[key];
    if (nested && typeof nested === "object") {
      return nested as Record<string, unknown>;
    }
  }
  return null;
}

function pricingObjectForTicket(
  ticket: Record<string, unknown>,
  pricingObjects: Array<Record<string, unknown>>,
): Record<string, unknown> | null {
  const matched = matchPricingObjectForTicket(ticket, pricingObjects);
  const nested = ticketNestedPricingObject(ticket);
  if (matched && nested) return { ...matched, ...nested };
  return matched ?? nested;
}

function pricingObjectMatchesTicketCost(
  pricingObject: Record<string, unknown>,
  ticketCost: number,
): boolean {
  return ticketCostMatchesFeeParts(
    ticketCost,
    pricingObjectFeeParts(pricingObject),
    pricingObject,
  );
}

function matchPricingObjectForTicket(
  ticket: Record<string, unknown>,
  pricingObjects: Array<Record<string, unknown>>,
): Record<string, unknown> | null {
  if (!pricingObjects.length) return null;

  const nestedRecord = ticketNestedPricingObject(ticket);
  const pricingLevelRef =
    ticket.pricingLevel && typeof ticket.pricingLevel === "object"
      ? (ticket.pricingLevel as Record<string, unknown>)
      : ticket.pricing_level && typeof ticket.pricing_level === "object"
        ? (ticket.pricing_level as Record<string, unknown>)
        : null;
  const ticketCost = Number(ticket.cost);
  const hasCost = Number.isFinite(ticketCost) && ticketCost > 0;

  if (pricingObjects.length === 1) {
    const only = pricingObjects[0];
    if (hasCost && !pricingObjectMatchesTicketCost(only, ticketCost)) {
      if (nestedRecord && pricingObjectMatchesTicketCost(nestedRecord, ticketCost)) {
        return nestedRecord;
      }
    }
    return only;
  }

  const pricingLevelId = Number(
    nestedRecord?.id ??
      pricingLevelRef?.id ??
      ticket.pricingLevelId ??
      ticket.pricing_level_id,
  );
  if (Number.isFinite(pricingLevelId) && pricingLevelId > 0) {
    const byId = pricingObjects.find((entry) => Number(entry.id) === pricingLevelId);
    if (byId) return byId;
  }

  if (hasCost) {
    const byTotalDue = pricingObjects.find(
      (entry) => toCents(Number(entry.totalDue)) === toCents(ticketCost),
    );
    if (byTotalDue) return byTotalDue;

    for (const key of ["ticketCostWithFees", "ticketCostWithFeesAndTax"]) {
      const byAllIn = pricingObjects.find(
        (entry) => toCents(Number(entry[key])) === toCents(ticketCost),
      );
      if (byAllIn) return byAllIn;
    }

    const byReconciledCost = pricingObjects.find((entry) =>
      pricingObjectMatchesTicketCost(entry, ticketCost),
    );
    if (byReconciledCost) return byReconciledCost;

    const byOfferPrice = pricingObjects.find(
      (entry) => toCents(Number(entry.offerPrice)) === toCents(ticketCost),
    );
    if (byOfferPrice) return byOfferPrice;
  }

  const plName =
    ticket.PLName ||
    ticket.plName ||
    ticket.pricingLevelName ||
    ticket.pricing_level_name ||
    pricingLevelRef?.name ||
    nestedRecord?.name;
  if (typeof plName === "string" && plName) {
    const sameName = pricingObjects.filter((entry) => entry.name === plName);
    if (sameName.length === 1) return sameName[0];
    if (hasCost) {
      const byNameAndDue = sameName.find(
        (entry) => toCents(Number(entry.totalDue)) === toCents(ticketCost),
      );
      if (byNameAndDue) return byNameAndDue;
      const byNameAndCost = sameName.find((entry) =>
        pricingObjectMatchesTicketCost(entry, ticketCost),
      );
      if (byNameAndCost) return byNameAndCost;
    }
  }

  if (nestedRecord) return nestedRecord;

  return pricingObjects[0];
}

export type CheckoutTicketUnitPriceContext = {
  am_pricing_objects?: unknown;
  /** Resale all-in can be face plus cart-level fees when pricing totalDue matches face only. */
  feeCart?: CheckoutFeeCart;
};

function isResaleCartTicket(ticket: Record<string, unknown>): boolean {
  if (ticketGroupIsResale(ticket)) return true;
  if (ticket.listingId != null && String(ticket.listingId) !== "") return true;
  return Boolean(ticket.listing);
}

function resaleListingAsking(ticket: Record<string, unknown>): number {
  const listing = ticket.listing as Record<string, unknown> | undefined;
  return (
    positiveAmount(ticket.listingAskingPrice) ||
    positiveAmount(ticket.listingPrice) ||
    positiveAmount(listing?.askingPrice) ||
    positiveAmount(listing?.price) ||
    0
  );
}

function pricingObjectAllInCandidates(
  pricingObject: Record<string, unknown>,
): number[] {
  const explicit: number[] = [];
  for (const key of ["totalDue", "ticketCostWithFeesAndTax", "ticketCostWithFees"]) {
    const amount = finiteMoney(pricingObject[key]);
    if (amount != null && amount > 0) explicit.push(roundToCents(amount));
  }

  const parts = pricingObjectFeeParts(pricingObject);
  if (parts.ticketPrice === undefined) return explicit;

  const withFacility = roundToCents(
    parts.ticketPrice +
      parts.serviceFee +
      parts.facilityFee +
      parts.salesTax +
      parts.processingFee +
      parts.chargeBackProtection,
  );
  const withoutFacility = roundToCents(
    parts.ticketPrice +
      parts.serviceFee +
      parts.salesTax +
      parts.processingFee +
      parts.chargeBackProtection,
  );
  const withoutProcessing = roundToCents(
    parts.ticketPrice +
      parts.serviceFee +
      parts.facilityFee +
      parts.salesTax +
      parts.chargeBackProtection,
  );
  const withFacilityNoProcessing = roundToCents(
    parts.ticketPrice + parts.serviceFee + parts.facilityFee + parts.salesTax,
  );
  return [
    ...new Set(
      [...explicit, withFacility, withoutFacility, withoutProcessing, withFacilityNoProcessing].filter(
        (amount) => amount > 0,
      ),
    ),
  ];
}

function resaleFaceFromPricing(
  pricingObject: Record<string, unknown>,
  faceHint: number,
): number | undefined {
  const parts = pricingObjectFeeParts(pricingObject);
  return (
    parts.ticketPrice ??
    finiteMoney(pricingObject.offerPrice) ??
    finiteMoney(pricingObject.basePrice) ??
    (faceHint > 0 ? faceHint : undefined)
  );
}

function resaleBundledFromPricingParts(
  pricingObject: Record<string, unknown>,
  faceHint = 0,
): number | undefined {
  const face = resaleFaceFromPricing(pricingObject, faceHint);
  if (face == null || face <= 0) return undefined;
  const parts = pricingObjectFeeParts(pricingObject);
  const feeTotal = roundToCents(
    parts.serviceFee +
      parts.facilityFee +
      parts.salesTax +
      parts.processingFee +
      parts.chargeBackProtection,
  );
  if (feeTotal <= 0) return undefined;
  return roundToCents(face + feeTotal);
}

function resaleFaceAmount(ticket: Record<string, unknown>): number {
  const cost = finiteMoney(ticket.cost) ?? 0;
  const asking = resaleListingAsking(ticket);
  return cost > 0 ? cost : asking;
}

function resaleAllInFromCheckoutCart(
  ticket: Record<string, unknown>,
  cart: CheckoutFeeCart,
): number | undefined {
  const rows = Array.isArray(cart.tickets) ? cart.tickets : [];
  const resaleRows = rows.filter(
    (entry): entry is Record<string, unknown> =>
      Boolean(entry) &&
      typeof entry === "object" &&
      isResaleCartTicket(entry as Record<string, unknown>),
  );
  if (!resaleRows.length || !resaleRows.includes(ticket)) return undefined;

  const face = resaleFaceAmount(ticket);
  if (face <= 0) return undefined;

  const fees = resolveCheckoutFeeLines(cart);
  const feeTotal = roundToCents(
    fees.serviceFee + fees.processingFee + fees.tax + fees.facilityFee,
  );
  if (feeTotal <= 0) return undefined;

  const faceSubtotal = resaleRows.reduce(
    (sum, row) => sum + resaleFaceAmount(row),
    0,
  );
  const cartTotal = finiteMoney(cart.total) ?? 0;
  const itemizedFace =
    fees.primary?.groups.some((group) => toCents(group.unitPrice) === toCents(face)) ??
    false;
  const reconcilesTotal =
    cartTotal > 0 && toCents(faceSubtotal + feeTotal) === toCents(cartTotal);

  if (!itemizedFace && !reconcilesTotal) return undefined;

  return roundToCents(face + feeTotal / resaleRows.length);
}

function resaleCartTicketAllInUnit(
  ticket: Record<string, unknown>,
  pricingObjects?: unknown,
): number | undefined {
  const objects = pricingObjectRecords(pricingObjects);
  const nested = ticketNestedPricingObject(ticket);
  const pricingObject =
    (objects.length ? pricingObjectForTicket(ticket, objects) : null) ?? nested;

  const cost = finiteMoney(ticket.cost) ?? 0;
  const asking = resaleListingAsking(ticket);
  const faceHint = cost > 0 ? cost : asking;

  if (pricingObject) {
    const parts = pricingObjectFeeParts(pricingObject);
    const bundled = resaleBundledFromPricingParts(pricingObject, faceHint);

    const reconciledAsAllIn =
      cost > 0 && ticketCostMatchesFeeParts(cost, parts, pricingObject);

    if (reconciledAsAllIn) {
      if (bundled != null && toCents(bundled) > toCents(cost)) return bundled;
      return cost;
    }

    if (bundled != null && bundled > 0) {
      const face = resaleFaceFromPricing(pricingObject, faceHint) ?? faceHint;
      const costIsFace =
        cost > 0 && face > 0 && toCents(cost) === toCents(face);
      const askingIsFace =
        asking > 0 && face > 0 && toCents(asking) === toCents(face);
      if (cost <= 0 || costIsFace || askingIsFace) {
        if (toCents(bundled) > toCents(cost)) return bundled;
      }
    }

    const preferred =
      finiteMoney(pricingObject.totalDue) ??
      finiteMoney(pricingObject.ticketCostWithFeesAndTax) ??
      finiteMoney(pricingObject.ticketCostWithFees);
    const candidates = pricingObjectAllInCandidates(pricingObject);
    let allIn =
      preferred != null && preferred > 0
        ? roundToCents(preferred)
        : candidates.length
          ? roundToCents(Math.max(...candidates))
          : undefined;

    if (allIn != null && bundled != null && toCents(bundled) > toCents(allIn)) {
      allIn = bundled;
    }

    if (allIn != null && allIn > 0) {
      if (cost > 0) {
        if (
          toCents(cost) === toCents(allIn) &&
          bundled != null &&
          toCents(bundled) > toCents(allIn)
        ) {
          return bundled;
        }
        if (toCents(cost) === toCents(allIn)) return cost;
        if (
          asking > 0 &&
          toCents(cost) === toCents(asking) &&
          toCents(allIn) > toCents(asking)
        ) {
          return allIn;
        }
        if (asking <= 0 && bundled == null) return cost;
      } else if (asking <= 0 || toCents(allIn) >= toCents(asking)) {
        return allIn;
      }
    }
  }

  return undefined;
}

/**
 * Per-seat amount for checkout seat lines. Primary tickets use cart `cost` when set.
 * Resale listings prefer the all-in buyer total from pricing objects over asking price.
 */
export function checkoutTicketUnitPrice(
  ticket?: Record<string, unknown> | null,
  context?: CheckoutTicketUnitPriceContext,
): number {
  if (!ticket) return 0;
  const row = ticket as Record<string, unknown>;
  if (isResaleCartTicket(row)) {
    const candidates = [
      resaleCartTicketAllInUnit(row, context?.am_pricing_objects),
      context?.feeCart
        ? resaleAllInFromCheckoutCart(row, context.feeCart)
        : undefined,
    ].filter((amount): amount is number => amount != null && amount > 0);
    if (candidates.length) {
      return candidates.reduce((best, amount) =>
        toCents(amount) > toCents(best) ? amount : best,
      );
    }
  }
  return ticketUnitAmount(ticket);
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

function explicitFacilityOnPricingObject(
  pricingObject: Record<string, unknown>,
): number {
  const amount =
    finiteMoney(pricingObject.ticketFacilityFee) ??
    finiteMoney(pricingObject.facilityFee) ??
    finiteMoney(pricingObject.ticket_facility_fee) ??
    finiteMoney(pricingObject.facility_fee) ??
    finiteMoney(pricingObject.facilityFeePerSeat) ??
    finiteMoney(pricingObject.fee);
  return amount != null && amount > 0 ? amount : 0;
}

function resolveFacilityWhenCostExcludesIt(
  cost: number,
  parts: ReturnType<typeof pricingObjectFeeParts>,
  pricingObject: Record<string, unknown>,
): number {
  const explicit = explicitFacilityOnPricingObject(pricingObject);
  if (explicit <= 0) return 0;
  if (parts.ticketPrice === undefined) return explicit;

  const withoutFacility = roundToCents(
    parts.ticketPrice +
      parts.serviceFee +
      parts.salesTax +
      parts.processingFee +
      parts.chargeBackProtection,
  );
  if (toCents(withoutFacility) === toCents(cost)) return explicit;

  const withFacilityNoProcessing = roundToCents(
    parts.ticketPrice + parts.serviceFee + explicit + parts.salesTax,
  );
  if (toCents(withFacilityNoProcessing) === toCents(cost)) return explicit;

  const withFees = finiteMoney(pricingObject.ticketCostWithFees);
  if (
    withFees != null &&
    toCents(roundToCents(withFees)) === toCents(roundToCents(cost + explicit))
  ) {
    return explicit;
  }

  return 0;
}

function facilityFromTotalFees(pricingObject: Record<string, unknown>): number {
  const totalFees = finiteMoney(pricingObject.totalFees);
  if (totalFees == null) return 0;
  const service = finiteMoney(pricingObject.serviceFee) ?? 0;
  const proc =
    finiteMoney(pricingObject.paymentProcessingFee) ??
    finiteMoney(pricingObject.estimatedPaymentProcessingFee) ??
    0;
  const tax =
    finiteMoney(pricingObject.taxPerTicket) ??
    finiteMoney(pricingObject.salesTax) ??
    0;
  const chargeback = finiteMoney(pricingObject.chargeBackProtection) ?? 0;
  const remainder = roundToCents(totalFees - service - proc - tax - chargeback);
  return remainder > 0 ? remainder : 0;
}

function facilityFeeForPaidTicket(
  cost: number,
  parts: ReturnType<typeof pricingObjectFeeParts>,
  pricingObject: Record<string, unknown>,
): number {
  if (parts.facilityFee > 0) return parts.facilityFee;
  const fromCost = resolveFacilityWhenCostExcludesIt(cost, parts, pricingObject);
  if (fromCost > 0) return fromCost;
  return facilityFromTotalFees(pricingObject);
}

function pricingObjectFeeParts(pricingObject: Record<string, unknown>) {
  return {
    ticketPrice:
      finiteMoney(pricingObject.offerPrice) ?? finiteMoney(pricingObject.basePrice),
    serviceFee: finiteMoney(pricingObject.serviceFee) ?? 0,
    facilityFee:
      finiteMoney(pricingObject.ticketFacilityFee) ??
      finiteMoney(pricingObject.facilityFee) ??
      finiteMoney(pricingObject.ticket_facility_fee) ??
      finiteMoney(pricingObject.facility_fee) ??
      finiteMoney(pricingObject.facilityFeePerSeat) ??
      finiteMoney(pricingObject.fee) ??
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

function ticketCostMatchesFeeParts(
  cost: number,
  parts: ReturnType<typeof pricingObjectFeeParts>,
  pricingObject: Record<string, unknown>,
): boolean {
  if (parts.ticketPrice === undefined) return false;
  const costCents = toCents(cost);
  const withFacility = roundToCents(
    parts.ticketPrice +
      parts.serviceFee +
      parts.facilityFee +
      parts.salesTax +
      parts.processingFee +
      parts.chargeBackProtection,
  );
  const withoutFacility = roundToCents(
    parts.ticketPrice +
      parts.serviceFee +
      parts.salesTax +
      parts.processingFee +
      parts.chargeBackProtection,
  );
  const withoutProcessing = roundToCents(
    parts.ticketPrice +
      parts.serviceFee +
      parts.facilityFee +
      parts.salesTax +
      parts.chargeBackProtection,
  );
  const withFacilityNoProcessing = roundToCents(
    parts.ticketPrice + parts.serviceFee + parts.facilityFee + parts.salesTax,
  );
  const candidates = [
    withFacility,
    withoutFacility,
    withoutProcessing,
    withFacilityNoProcessing,
  ];
  if (candidates.some((amount) => toCents(amount) === costCents)) return true;
  for (const key of [
    "totalDue",
    "ticketCostWithFees",
    "ticketCostWithFeesAndTax",
  ]) {
    const ref = finiteMoney(pricingObject[key]);
    if (ref != null && toCents(ref) === costCents) return true;
  }
  return false;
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
    const pricingObject = pricingObjectForTicket(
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

    const pricingObject = pricingObjectForTicket(row, objects);
    if (!pricingObject) return null;

    const parts = pricingObjectFeeParts(pricingObject);
    if (!ticketCostMatchesFeeParts(cost, parts, pricingObject)) return null;

    paidCount += 1;
    totals.serviceFee += parts.serviceFee;
    totals.facilityFee += facilityFeeForPaidTicket(cost, parts, pricingObject);
    totals.salesTax += parts.salesTax;
    totals.processingFee += parts.processingFee;
    totals.chargeBackProtection += parts.chargeBackProtection;

    if (parts.ticketPrice === undefined) return null;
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
  if (!paidCount && groups.size > 0) {
    return {
      groups: [...groups.values()],
      serviceFee: 0,
      facilityFee: 0,
      salesTax: 0,
      processingFee: 0,
      chargeBackProtection: 0,
    };
  }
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
  total?: number;
  tickets?: unknown;
  am_pricing_objects?: unknown;
  priceObject?: Record<string, unknown> | null;
  serviceFee?: number;
  processingFee?: number;
  estimatedProcessingFee?: number;
  salesTax?: number;
  totalTax?: number;
  facilityFee?: number;
  facility_fee?: number;
  flex_pack?: {
    price?: unknown;
    gameTickets?: unknown;
  } | null;
  packageWebsiteFeeSnapshot?: unknown;
};

function mergePricingObjectRecords(
  ...sources: unknown[]
): Array<Record<string, unknown>> {
  const byId = new Map<number, Record<string, unknown>>();
  const orphans: Array<Record<string, unknown>> = [];
  const ingest = (entry: Record<string, unknown>) => {
    const id = Number(entry.id);
    if (Number.isFinite(id) && id > 0) {
      const prev = byId.get(id);
      byId.set(id, prev ? { ...prev, ...entry } : { ...entry });
    } else {
      orphans.push(entry);
    }
  };
  for (const source of sources) {
    for (const entry of pricingObjectRecords(source)) ingest(entry);
  }
  return [...byId.values(), ...orphans];
}

function sumPerTicketFacilityFees(
  tickets: unknown,
  pricingObjects: unknown,
): number {
  const rows = Array.isArray(tickets) ? tickets : [];
  const objects = pricingObjectRecords(pricingObjects);
  if (!rows.length || !objects.length) return 0;

  let total = 0;
  for (const ticket of rows) {
    if (!ticket || typeof ticket !== "object") continue;
    const row = ticket as Record<string, unknown>;
    const recordedCost = finiteMoney(row.cost) ?? 0;
    const cost = recordedCost > 0 ? recordedCost : ticketUnitAmount(row);
    if (isComplimentaryTicket(row) || cost <= 0) continue;

    const pricingObject = pricingObjectForTicket(row, objects);
    if (!pricingObject) continue;
    const parts = pricingObjectFeeParts(pricingObject);
    total += facilityFeeForPaidTicket(cost, parts, pricingObject);
  }
  return roundToCents(total);
}

function cartFacilityFeeTotal(cart: CheckoutFeeCart): number {
  const root = cart as Record<string, unknown>;
  const priceObject =
    (cart.priceObject as Record<string, unknown> | undefined) ??
    (root.priceObject as Record<string, unknown> | undefined);
  const candidates = [
    cart.facilityFee,
    cart.facility_fee,
    root.facilityFee,
    root.facility_fee,
    root.fee,
    root.totalFacilityFee,
    root.ticketFacilityFee,
    priceObject?.facilityFee,
    priceObject?.facility_fee,
    priceObject?.fee,
    priceObject?.totalFacilityFee,
    priceObject?.ticketFacilityFee,
  ];
  for (const value of candidates) {
    const amount = finiteMoney(value);
    if (amount != null && amount > 0) return roundToCents(amount);
  }
  return 0;
}

function pricingObjectsForCart(cart: CheckoutFeeCart): unknown {
  const root = cart as Record<string, unknown>;
  const priceObject =
    (cart.priceObject as Record<string, unknown> | undefined) ??
    (root.priceObject as Record<string, unknown> | undefined);
  const event = root.event as Record<string, unknown> | undefined;
  const sources: unknown[] = [
    cart.am_pricing_objects,
    priceObject?.am_pricing_objects,
    event?.am_pricing_objects,
    event?.priceObject,
    priceObject,
  ];
  if (Array.isArray(cart.tickets)) {
    for (const ticket of cart.tickets) {
      if (!ticket || typeof ticket !== "object") continue;
      const row = ticket as Record<string, unknown>;
      for (const key of [
        "am_pricing_object",
        "priceObject",
        "pricingObject",
        "pricingLevel",
        "pricing_level",
      ]) {
        sources.push(row[key]);
      }
    }
  }
  return mergePricingObjectRecords(...sources);
}

export function resolveCheckoutFeeLines(cart: CheckoutFeeCart) {
  const pricingObjects = pricingObjectsForCart(cart);
  const primary = getPrimaryTicketFeeBreakdown(cart.tickets, pricingObjects);
  const included = includedTicketPriceBreakdown(cart.tickets, pricingObjects);

  const estimatedProcessing = Number(cart.estimatedProcessingFee);
  const quotedFlexProcessing = flexPackQuotedProcessingFee(cart);
  const processingFee =
    quotedFlexProcessing != null
      ? roundToCents(quotedFlexProcessing)
      : primary
        ? primary.processingFee
        : estimatedProcessing > 0
          ? estimatedProcessing
          : Number(cart.processingFee || 0) || included.processingFee;
  const flexVoucherFee = cart.flex_pack
    ? getFlexPackVoucherServiceFee(cart.flex_pack)
    : 0;
  const serviceFee = cart.flex_pack
    ? Number(cart.serviceFee || 0) || flexVoucherFee
    : primary
      ? primary.serviceFee
      : Number(cart.serviceFee || 0) || included.serviceFee;
  const facilityFromPrimary = primary?.facilityFee ?? 0;
  const facilityFromTickets = sumPerTicketFacilityFees(
    cart.tickets,
    pricingObjects,
  );
  const facilityFromCart = cartFacilityFeeTotal(cart);
  const facilityFee = Math.max(
    facilityFromPrimary,
    facilityFromTickets,
    facilityFromCart,
  );

  const additiveTax = Number(cart.totalTax ?? 0);
  const tax =
    additiveTax > 0
      ? additiveTax
      : Number(cart.salesTax ?? 0) || primary?.salesTax || included.tax;

  return { primary, processingFee, serviceFee, facilityFee, tax };
}