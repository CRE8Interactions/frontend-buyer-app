import type { Status as GameStatus, TeamEvent } from "@/app/[slug]/teams";

type StatusColor = "success" | "warning" | "danger" | "purple" | "neutral";

export const TEAM_EVENT_STATUS_COLOR: Record<GameStatus, StatusColor> = {
  "On sale": "success",
  "Few left": "warning",
  Presale: "purple",
  "Sold out": "danger",
};

/** Presale or a scheduled public on-sale time still in the future. */
export function teamEventSoon(e: Pick<TeamEvent, "soldOut" | "status" | "onSaleLabel">) {
  return !e.soldOut && (e.status === "Presale" || Boolean(e.onSaleLabel));
}

/** Schedule rows that should not link, animate, or show a purchase CTA (sold out or not on sale yet). */
export function teamEventScheduleInert(e: Pick<TeamEvent, "soldOut" | "status" | "onSaleLabel">) {
  return Boolean(e.soldOut) || teamEventSoon(e);
}

/** Disabled stub label on ticket rows (matches sold-out treatment). */
export function teamEventStubStatusLabel(e: Pick<TeamEvent, "soldOut" | "status" | "onSaleLabel">) {
  if (e.soldOut) return "Sold out";
  if (teamEventSoon(e)) return "Not on sale yet";
  return null;
}

export function teamEventStatusChip(e: TeamEvent): { color: StatusColor; label: string } {
  if (e.soldOut) return { color: "danger", label: "Sold out" };
  if (e.onSaleLabel) return { color: "neutral", label: e.onSaleLabel };
  if (e.status === "Presale") return { color: "purple", label: "Presale" };
  return { color: TEAM_EVENT_STATUS_COLOR[e.status], label: e.status };
}