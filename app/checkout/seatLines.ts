import {
  checkoutTicketUnitPrice,
  type CheckoutTicketUnitPriceContext,
} from "@/lib/checkoutTicketFees";
import { formatCurrency } from "@/lib/helpers";
import { secName } from "@/lib/secName";
import type { TicketGroup } from "@/stores/filtersStore";
import { groupSeats } from "../[slug]/SeasonSeatmap";

/* The seats of an order, as the confirmation and the receipt say them: seats side by side in one row are one line ("Sec 105 · Row J · Seats 10–11"), general admission is one line per
   section or offer. The event is not repeated on each line; it is said once, above them. */
export type SeatLine = { key: string; title: string; note: string; amount: number; /** the place, for the big numerals on the confirmation */ seat?: { section: string; row: string; seats: string; count: number } };

export function seatLinesOf(
  tickets: Array<Record<string, unknown>>,
  context?: CheckoutTicketUnitPriceContext,
): SeatLine[] {
  const seated: TicketGroup[] = [];
  const ga = new Map<string, { n: number; amount: number }>();
  for (const t of tickets) {
    const price = checkoutTicketUnitPrice(t, context);
    if (t.generalAdmission) {
      const k = String(t.sectionName || t.offerName || "General admission");
      const e = ga.get(k) ?? { n: 0, amount: 0 };
      e.n += 1; e.amount += price; ga.set(k, e);
    } else seated.push({ ...(t as object), price } as unknown as TicketGroup);
  }
  const out: SeatLine[] = groupSeats(seated).map((g) => ({
    key: g.key,
    title: `${secName(g.section)} · Row ${g.row} · ${g.count === 1 ? "Seat" : "Seats"} ${g.seats}`,
    note: `${g.count} ${g.count === 1 ? "seat" : "seats"} × ${formatCurrency(g.price)}`,
    amount: g.price * g.count,
    seat: { section: g.section, row: g.row, seats: g.seats, count: g.count },
  }));
  for (const [k, e] of ga) out.push({ key: `ga-${k}`, title: k, note: `${e.n} ${e.n === 1 ? "ticket" : "tickets"} × ${formatCurrency(e.amount / e.n)}`, amount: e.amount });
  return out;
}
