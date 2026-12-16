import {
  parseFlexPackPrice,
  quoteFlexPackPurchase,
  type FlexPackQuoteInput,
} from "@/lib/flexPackFees";

function roundMoney(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

type FlexPackCustomFeeLine = {
  id: unknown;
  name: string;
  option: string;
  amount: number;
};

export function flexPackCustomFeeLines(flexPack: FlexPackQuoteInput): FlexPackCustomFeeLine[] {
  const raw = Array.isArray(flexPack?.customFees) ? flexPack.customFees : [];
  return raw
    .map((fee): FlexPackCustomFeeLine | null => {
      const attrs =
        fee && typeof fee === "object" && "attributes" in fee && fee.attributes && typeof fee.attributes === "object"
          ? { ...(fee as Record<string, unknown>), ...(fee.attributes as Record<string, unknown>) }
          : (fee as Record<string, unknown> | null);
      if (!attrs) return null;
      const amount = Number(attrs.feeAmount ?? attrs.fee_amount);
      if (!Number.isFinite(amount) || amount <= 0) return null;
      const name = String(attrs.name || "Custom fee").trim() || "Custom fee";
      return {
        id: attrs.id ?? name,
        name,
        option: String(attrs.option || "amount").toLowerCase(),
        amount,
      };
    })
    .filter((line): line is FlexPackCustomFeeLine => line != null);
}

function customFeeDollars(line: { option: string; amount: number }, price: number) {
  if (line.option === "percent") {
    return roundMoney((price * line.amount) / 100);
  }
  return line.amount;
}

function flexPackPriceBeforeTaxes(flexPack: FlexPackQuoteInput) {
  const base = roundMoney(parseFlexPackPrice(flexPack));
  const extra = flexPackCustomFeeLines(flexPack).reduce(
    (sum, line) => sum + customFeeDollars(line, base),
    0,
  );
  return roundMoney(base + extra);
}

/**
 * Price shown to fans (legacy fan app). When the pack includes the org tax rate
 * and card fees, this is the checkout total. Otherwise pack price plus custom fees.
 */
export function flexPackDisplayPrice(flexPack: FlexPackQuoteInput) {
  const quote = quoteFlexPackPurchase(flexPack);
  if (quote.pricedWithTaxesAndFees) return quote.buyerTotal;
  return flexPackPriceBeforeTaxes(flexPack);
}

export function flexPackPriceIncludesTaxesAndFees(flexPack: FlexPackQuoteInput) {
  return quoteFlexPackPurchase(flexPack).pricedWithTaxesAndFees;
}