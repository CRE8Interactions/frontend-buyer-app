import { formatCurrency } from "@/lib/helpers";
import { resolveCheckoutFeeLines, type CheckoutFeeCart } from "@/lib/checkoutTicketFees";

export type LedgerRow = { label: string; value: string; strike?: boolean };

export type LedgerCart = Omit<CheckoutFeeCart, "tickets"> & {
  tickets?: Array<Record<string, unknown>>;
  package?: { events?: Array<unknown> } | null;
  flex_pack?: { gameTickets?: number } | null;
  access_pass_template?: unknown | null;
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

/** What the total is made of: items, fees, tax (always shown), donation. */
export function ledgerOf(
  cart: LedgerCart,
  donation: number,
  was: number | null,
): LedgerRow[] {
  const { count, label } = itemsOf(cart);
  const fees = resolveCheckoutFeeLines(cart);
  const rows: LedgerRow[] = [
    {
      label: `${count} ${label}`,
      value: was != null ? formatCurrency(was) : "",
      strike: true,
    },
  ];
  if (
    was == null &&
    !cart.flex_pack &&
    !cart.access_pass_template &&
    !cart.package &&
    count > 0
  ) {
    const primary = fees.primary;
    if (primary?.groups.length === 1) {
      const group = primary.groups[0];
      rows[0] = {
        label: `Tickets: ${formatCurrency(group.unitPrice)} × ${group.quantity}`,
        value: formatCurrency(group.subtotal),
      };
    } else {
      const sub =
        Number(cart.total ?? 0) -
        fees.serviceFee -
        fees.processingFee -
        fees.tax;
      if (sub > 0) {
        rows[0] = {
          label: `Tickets: ${formatCurrency(sub / count)} × ${count}`,
          value: formatCurrency(sub),
        };
      }
    }
  }
  if (fees.processingFee > 0) {
    rows.push({
      label: "Processing Fee",
      value: formatCurrency(fees.processingFee),
    });
  }
  if (fees.serviceFee > 0) {
    rows.push({ label: "Service Fee", value: formatCurrency(fees.serviceFee) });
  }
  rows.push({
    label: "Tax",
    value: formatCurrency(fees.tax),
  });
  if (donation > 0) rows.push({ label: "Donation", value: formatCurrency(donation) });
  return rows.filter((r) => r.value || r.label === "Tax");
}