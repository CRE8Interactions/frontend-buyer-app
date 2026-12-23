import { phoneWalletKinds } from "@/lib/phoneWallet";

export function walletableOrderTickets(
  tickets?: Array<Record<string, unknown>> | null,
): Array<Record<string, unknown>> {
  return (tickets ?? []).filter((ticket) =>
    String(ticket.checkInCode || "").trim(),
  );
}

export function walletTicketKey(ticket: Record<string, unknown>): string {
  return String(ticket.id ?? ticket.uuid ?? ticket.checkInCode ?? "");
}

export type CheckoutSuccessWalletOrder = {
  package?: unknown;
  access_pass_template?: unknown;
  flex_pack?: unknown;
  organization?: Record<string, unknown>;
  tickets?: Array<Record<string, unknown>>;
};

/** Sticky footer + picker when this is an event ticket order on a phone with walletable tickets. */
export function checkoutSuccessWalletEligible(
  order: CheckoutSuccessWalletOrder | null | undefined,
  event: unknown,
): boolean {
  if (!order || !event) return false;
  if (order.package || order.access_pass_template) return false;
  if (!walletableOrderTickets(order.tickets).length) return false;
  return phoneWalletKinds().length > 0;
}