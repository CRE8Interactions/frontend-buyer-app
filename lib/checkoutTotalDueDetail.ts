import type { Line } from "@/app/[slug]/Checkout";
import type { FlexPackQuoteInput } from "@/lib/flexPackFees";
import { flexPackDisplayPrice, flexPackPriceIncludesTaxesAndFees } from "@/lib/flexPackPrice";
import { moneyPerUnit } from "@/lib/money";

/** Fine print under checkout Total due; empty when flex pack list price is not all-in. */
export function checkoutTotalDueFinePrint(
  flexPack?: FlexPackQuoteInput | null,
): string {
  if (flexPack && !flexPackPriceIncludesTaxesAndFees(flexPack)) return "";
  return "taxes and fees included";
}

/** Copy before "taxes and fees included" under checkout Total due (seats or flex vouchers). */
export function checkoutTotalDueDetailPrefix(
  lines: Line[],
  total: number,
  flexPack?: FlexPackQuoteInput | null,
): string {
  const seatLines = lines.filter((l) => l.seat);
  const plainLines = lines.filter((l) => !l.seat);
  const seatCount = seatLines.reduce((n, l) => n + (l.seat?.count ?? 0), 0);
  const sectionCount = new Set(seatLines.map((l) => l.seat?.section)).size;

  if (seatLines.length === 1) return `${seatLines[0].note} · `;
  if (seatLines.length > 1) {
    return `${seatCount} seats in ${sectionCount === 1 ? "one section" : `${sectionCount} sections`} · `;
  }

  const unitLine = plainLines.find((l) => l.unitCount != null && l.unitCount > 0);
  if (unitLine?.unitCount) {
    const labels = unitLine.unitLabels ?? { one: "item", other: "items" };
    const noun = unitLine.unitCount === 1 ? labels.one : labels.other;
    const unitBasis =
      flexPack && unitLine.unitLabels?.other === "vouchers"
        ? flexPackDisplayPrice(flexPack)
        : total;
    return `${unitLine.unitCount} ${noun} × ${moneyPerUnit(unitBasis, unitLine.unitCount)} · `;
  }

  return "";
}