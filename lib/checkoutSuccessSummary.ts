import {
  checkoutPaymentIntentId,
  orderWithCheckoutPaymentMethod,
} from "@/lib/checkoutPaymentMethod";
import { orderLedgerRows } from "@/lib/checkoutLedger";
import { formatCurrency } from "@/lib/helpers";

export type CheckoutSuccessOrderLike = Record<string, unknown> & {
  total?: number;
  paymentProcessor?: string;
  paymentMethodType?: string;
  paymentOption?: string;
  paymentIntentId?: string;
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
  const methodType = String(
    order.paymentMethodType ?? order.paymentOption ?? "",
  ).trim();
  if (methodType && methodType.toLowerCase() !== "card") return methodType;
  return "Card";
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
  const intentKey = checkoutPaymentIntentId(order, paymentIntentId);
  const paidOrder = orderWithCheckoutPaymentMethod(order, intentKey);
  const ledger = orderLedgerRows(paidOrder, 0, intentKey);
  return [
    {
      label: "Paid with",
      value: checkoutSuccessPaymentMethodLabel(paidOrder),
    },
    ...ledger,
    {
      label: "Total",
      value: formatCurrency(Number(paidOrder.total ?? 0)),
      strong: true,
    },
  ];
}