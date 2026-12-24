export const FLEX_PACK_VOUCHER_SERVICE_FEE = 1;

export type FlexPackFeeInput =
  | {
      price?: unknown;
      gameTickets?: unknown;
    }
  | null
  | undefined;

export function parseFlexPackPrice(flexPack: FlexPackFeeInput): number {
  const raw = flexPack?.price;
  if (raw === null || raw === undefined || raw === "") return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Sponsorship/comp flex packs have package price $0 and waive per-voucher fees. */
export function isCompFlexPack(flexPack: FlexPackFeeInput): boolean {
  return parseFlexPackPrice(flexPack) === 0;
}

export function getFlexPackVoucherCount(flexPack: FlexPackFeeInput): number {
  return Math.max(0, Math.floor(Number(flexPack?.gameTickets) || 0));
}

/** Blocktickets service fee: $1 per included voucher unless comp/sponsorship. */
export function getFlexPackVoucherServiceFee(flexPack: FlexPackFeeInput): number {
  if (isCompFlexPack(flexPack)) return 0;
  return getFlexPackVoucherCount(flexPack) * FLEX_PACK_VOUCHER_SERVICE_FEE;
}

export function getFlexPackCartSubtotal(flexPack: FlexPackFeeInput): number {
  return parseFlexPackPrice(flexPack) + getFlexPackVoucherServiceFee(flexPack);
}

export function isZeroFeeCompFlexPackCart(flexPack: FlexPackFeeInput): boolean {
  return getFlexPackCartSubtotal(flexPack) === 0;
}

export type FlexPackQuoteInput = FlexPackFeeInput & {
  customFees?: unknown;
  custom_fees?: unknown;
  organization?: {
    isTaxable?: unknown;
    taxRate?: { estimatedCombinedRate?: unknown } | null;
    tax_rate?: { estimatedCombinedRate?: unknown } | null;
    fee_structure?: {
      stripeCharge?: unknown;
      stripeServicePecentage?: unknown;
    } | null;
    feeStructure?: {
      stripeCharge?: unknown;
      stripeServicePecentage?: unknown;
    } | null;
  } | null;
};

export type FlexPackCustomFeeLine = {
  id: number;
  name: string;
  amount: number;
};

export type FlexPackPurchaseQuote = {
  basePrice: number;
  voucherFee: number;
  subtotal: number;
  salesTax: number;
  processingFee: number;
  customFeeAmount: number;
  total: number;
  totalTax: number;
  buyerTotal: number;
  /** True when org tax rate and card-fee settings were on the pack. */
  pricedWithTaxesAndFees: boolean;
  packageWebsiteFeeSnapshot: {
    source: "package-custom-fee";
    processingFee: number;
    totalPrice: number;
    customFeeId: number;
    customFeeName: string;
    customFeeAmount: number;
    customFeeLines: FlexPackCustomFeeLine[];
    customFeePercentBase: number;
    customFeeIds: number[];
  } | null;
};

function roundMoney(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

/** Matches flex-pack checkout, which rounds card math with toFixed. */
function roundTo2(value: unknown): number {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return 0;
  return Number(n.toFixed(2));
}

function normalizeRate(value: unknown): number {
  const numeric = Number(value || 0);
  if (!Number.isFinite(numeric)) return 0;
  return numeric > 1 ? numeric / 100 : numeric;
}

function recordAttributes(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const attributes = record.attributes;
  if (attributes && typeof attributes === "object") {
    return { ...record, ...(attributes as Record<string, unknown>) };
  }
  return record;
}

function readCustomFees(flexPack: FlexPackQuoteInput): Array<{
  id: number;
  name: string;
  option: string;
  feeAmount: number;
}> {
  const rawSource = flexPack?.customFees ?? flexPack?.custom_fees;
  const raw = Array.isArray(rawSource) ? rawSource : [];
  return raw
    .map((fee) => {
      const attrs = recordAttributes(fee);
      if (!attrs) return null;
      const id = Number(attrs.id);
      const feeAmount = Number(attrs.feeAmount ?? attrs.fee_amount);
      if (!Number.isFinite(id) || id <= 0) return null;
      if (!Number.isFinite(feeAmount) || feeAmount <= 0) return null;
      const name = String(attrs.name || "Custom fee").trim() || "Custom fee";
      return {
        id,
        name,
        option: String(attrs.option || "amount").toLowerCase(),
        feeAmount,
      };
    })
    .filter((fee): fee is NonNullable<typeof fee> => Boolean(fee));
}

function customFeeLineAmount(
  fee: { option: string; feeAmount: number },
  percentBase: number,
): number {
  if (fee.option === "percent") {
    return roundMoney((percentBase * fee.feeAmount) / 100);
  }
  return roundMoney(fee.feeAmount);
}

/**
 * Fan charge for a flex pack. Same numbers checkout stores on the cart:
 * pack price, $1 per voucher, sales tax on that subtotal, then card
 * processing. Custom fees are added once and processing is recalculated
 * on the new charge. `total` stays the cart subtotal (pack + voucher fees
 * + custom fees). `buyerTotal` is what the fan pays.
 */
function customFeeLinesFromWebsiteSnapshot(
  snapshot: unknown,
): FlexPackCustomFeeLine[] {
  if (!snapshot || typeof snapshot !== "object") return [];
  const raw = (snapshot as { customFeeLines?: unknown }).customFeeLines;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((line): FlexPackCustomFeeLine | null => {
      if (!line || typeof line !== "object") return null;
      const row = line as Record<string, unknown>;
      const amount = roundMoney(row.amount);
      if (amount <= 0) return null;
      const name = String(row.name || "Custom fee").trim() || "Custom fee";
      const id = Number(row.id);
      return {
        id: Number.isFinite(id) ? id : 0,
        name,
        amount,
      };
    })
    .filter((line): line is FlexPackCustomFeeLine => line != null);
}

/** Checkout ledger rows: one line per pack custom fee (quoted dollar amounts). */
export function flexPackLedgerCustomFeeRows(
  flexPack: FlexPackQuoteInput | null | undefined,
): FlexPackCustomFeeLine[] {
  if (!flexPack) return [];
  return quoteFlexPackPurchase(flexPack).packageWebsiteFeeSnapshot?.customFeeLines ?? [];
}

/** Card processing from checkout quote — overrides stale `processingFee` on paid orders. */
export function flexPackQuotedProcessingFee(cart: {
  flex_pack?: unknown;
  packageWebsiteFeeSnapshot?: unknown;
  priceObject?: Record<string, unknown> | null;
}): number | null {
  if (!cart.flex_pack) return null;
  for (const snapshot of [
    cart.packageWebsiteFeeSnapshot,
    cart.priceObject?.packageWebsiteFeeSnapshot,
  ]) {
    if (!snapshot || typeof snapshot !== "object") continue;
    const fee = roundMoney(
      (snapshot as { processingFee?: unknown }).processingFee,
    );
    if (Number.isFinite(fee)) return fee;
  }
  return null;
}

/** Cart API stores quoted custom fees on `packageWebsiteFeeSnapshot`, not always on `flex_pack`. */
export function flexPackLedgerCustomFeeRowsForCart(cart: {
  flex_pack?: FlexPackQuoteInput | null;
  packageWebsiteFeeSnapshot?: unknown;
  priceObject?: Record<string, unknown> | null;
}): FlexPackCustomFeeLine[] {
  for (const snapshot of [
    cart.packageWebsiteFeeSnapshot,
    cart.priceObject?.packageWebsiteFeeSnapshot,
  ]) {
    const lines = customFeeLinesFromWebsiteSnapshot(snapshot);
    if (lines.length) return lines;
  }
  return flexPackLedgerCustomFeeRows(cart.flex_pack);
}

export function quoteFlexPackPurchase(flexPack: FlexPackQuoteInput): FlexPackPurchaseQuote {
  const comp = isCompFlexPack(flexPack);
  const basePrice = parseFlexPackPrice(flexPack);
  const voucherFee = getFlexPackVoucherServiceFee(flexPack);
  const subtotal = getFlexPackCartSubtotal(flexPack);
  const organization = recordAttributes(flexPack?.organization);
  const taxRateRecord = recordAttributes(organization?.taxRate ?? organization?.tax_rate);
  const feeStructure = recordAttributes(organization?.fee_structure ?? organization?.feeStructure);
  const pricedWithTaxesAndFees = Boolean(taxRateRecord && feeStructure);
  const taxRate = Number(taxRateRecord?.estimatedCombinedRate);
  const salesTax =
    organization?.isTaxable && !comp && Number.isFinite(taxRate) ? roundTo2(subtotal * taxRate) : 0;
  const stripeCharge = Number(feeStructure?.stripeCharge || 0);
  const stripeRate = normalizeRate(feeStructure?.stripeServicePecentage);
  const processingFor = (amount: number) => {
    if (comp) return 0;
    const charge = Number(amount) || 0;
    if (charge <= 0) return 0;
    return roundTo2(stripeCharge + charge * stripeRate);
  };
  const processingBeforeCustomFees = processingFor(subtotal + salesTax);
  const chargedBeforeCustom = roundMoney(subtotal + salesTax + processingBeforeCustomFees);
  const fees = comp || chargedBeforeCustom <= 0 ? [] : readCustomFees(flexPack);
  const customFeeLines = fees
    .map((fee) => {
      const amount = customFeeLineAmount(fee, chargedBeforeCustom);
      if (amount <= 0) return null;
      return { id: fee.id, name: fee.name, amount };
    })
    .filter((line): line is FlexPackCustomFeeLine => Boolean(line));
  const customFeeAmount = roundMoney(customFeeLines.reduce((sum, line) => sum + line.amount, 0));

  let processingFee = processingBeforeCustomFees;
  let packageWebsiteFeeSnapshot: FlexPackPurchaseQuote["packageWebsiteFeeSnapshot"] = null;
  if (customFeeAmount > 0) {
    const baseWithoutProcessing = roundMoney(chargedBeforeCustom - processingBeforeCustomFees);
    const chargeBase = roundMoney(baseWithoutProcessing + customFeeAmount);
    processingFee = processingFor(chargeBase);
    const totalPrice = roundMoney(baseWithoutProcessing + customFeeAmount + processingFee);
    packageWebsiteFeeSnapshot = {
      source: "package-custom-fee",
      processingFee,
      totalPrice,
      customFeeId: customFeeLines[0].id,
      customFeeName: customFeeLines[0].name,
      customFeeAmount,
      customFeeLines,
      customFeePercentBase: chargedBeforeCustom,
      customFeeIds: customFeeLines.map((line) => line.id),
    };
  }

  const total = roundMoney(subtotal + customFeeAmount);
  const buyerTotal = roundMoney(total + salesTax + processingFee);

  return {
    basePrice,
    voucherFee,
    subtotal,
    salesTax,
    processingFee,
    customFeeAmount,
    total,
    totalTax: salesTax,
    buyerTotal,
    pricedWithTaxesAndFees,
    packageWebsiteFeeSnapshot,
  };
}