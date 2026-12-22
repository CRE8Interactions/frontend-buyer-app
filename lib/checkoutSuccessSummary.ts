import { orderLedgerRows } from "@/lib/checkoutLedger";
import { formatCurrency } from "@/lib/helpers";

export type CheckoutSuccessOrderLike = Record<string, unknown> & {
  total?: number;
  paymentProcessor?: string;
  paymentMethodType?: string;
  last4?: string;
  cardBrand?: string;
  brand?: string;
};

/** Paid-with line on checkout success and the receipt. */
export function checkoutSuccessPaymentMethodLabel(
  order: CheckoutSuccessOrderLike | null | undefined,
): string {
  if (!order) return "";
  const complimentary =
    order.paymentProcessor === "free" ||
    order.paymentMethodType === "complimentary";
  if (complimentary) return "Complimentary";
  const brand = String(order.cardBrand ?? order.brand ?? "");
  if (order.last4) {
    const card = brand
      ? `${brand.charAt(0).toUpperCase()}${brand.slice(1)} `
      : "Card ";
    return `${card}ending ${order.last4}`;
  }
  return String(order.paymentMethodType || "Card");
}

export type CheckoutSuccessSummaryRow = {
  label: string;
  value: string;
  strong?: boolean;
};

/** Order breakdown rows on checkout success (matches payment step labels). */
export function buildCheckoutSuccessSummaryRows(
  order: CheckoutSuccessOrderLike,
  paymentIntentId?: string,
): CheckoutSuccessSummaryRow[] {
  const ledger = orderLedgerRows(order, 0, paymentIntentId);
  return [
    { label: "Paid with", value: checkoutSuccessPaymentMethodLabel(order) },
    ...ledger,
    {
      label: "Total",
      value: formatCurrency(Number(order.total ?? 0)),
      strong: true,
    },
  ];
}