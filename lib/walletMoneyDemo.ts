/** Demo data for Money (activity, payouts, bank account, giving). Dates count back from the demo's today, Jul 23, 2026. */

import { dayOf } from "@/lib/walletDemo";

export type BankState = "none" | "incomplete" | "verifying" | "linked";
export const BANK_STATES: { id: BankState; label: string }[] = [
  { id: "none", label: "Not linked" },
  { id: "incomplete", label: "Incomplete" },
  { id: "verifying", label: "Verifying" },
  { id: "linked", label: "Linked" },
];

export type ActivityKind = "purchase" | "refund" | "resale" | "pass" | "flex";
export type ActivityRow = { id: string; kind: ActivityKind; title: string; inDays: number; amount: number; fail?: boolean };

const TITLES = [
  "Niagara IceDogs vs Brantford Bulldogs", "Houston Bulls vs. Shreveport Mudbugs", "Niagara IceDogs vs North Bay Battalion",
  "Des Moines Buccaneers vs. Cedar Rapids Roughriders", "Aggie Football Season Seats", "North Iowa Bulls vs. Minnesota Vulcans",
  "North Iowa Bulls vs. Willmar WarHawks", "Aggie Pick-4 Flex Pack", "Aggie Club Access Pass", "Houston Bulls vs. Shreveport Mudbugs",
];
const KINDS: ActivityKind[] = ["purchase", "purchase", "purchase", "resale", "purchase", "refund", "purchase", "flex", "pass", "purchase"];

export const ACTIVITY_ROWS: ActivityRow[] = Array.from({ length: 28 }, (_, i) => {
  const kind = KINDS[i % KINDS.length];
  const base = 28 + ((i * 7) % 6) * 12;
  const amount = kind === "refund" ? base : kind === "resale" ? base * 0.9 : kind === "pass" ? 240 : kind === "flex" ? 180 : -base;
  return { id: `a${i}`, kind, title: TITLES[i % TITLES.length], inDays: -(i * 6 + 1), amount, fail: i === 4 };
});

export type Payout = { id: string; title: string; amount: number; status: "hold" | "processing" | "deposited" | "failed"; note: string };
export const PAYOUTS: Payout[] = [
  { id: "p1", title: "Niagara IceDogs vs North Bay Battalion", amount: 42, status: "hold", note: "Held until the event ends, then deposited to your bank." },
  { id: "p2", title: "Houston Bulls vs. Shreveport Mudbugs", amount: 85.5, status: "processing", note: "Deposit started. It usually lands in 1–2 business days." },
  { id: "p3", title: "Des Moines Buccaneers vs. Cedar Rapids Roughriders", amount: 54, status: "deposited", note: "Deposited May 18 to the account ending 6021." },
  { id: "p4", title: "North Iowa Bulls vs. Minnesota Vulcans", amount: 60, status: "failed", note: "Your bank returned this deposit. Check the account details and we’ll retry." },
];

export type Gift = { id: string; fund: string; amount: number; inDays: number };
export const GIFTS: Gift[] = [
  { id: "g1", fund: "Aggie Club — Annual Fund", amount: 250, inDays: -41 },
  { id: "g2", fund: "Football Excellence Fund", amount: 100, inDays: -118 },
  { id: "g3", fund: "Aggie Club — Annual Fund", amount: 250, inDays: -310 },
];

export const usd = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(n).toFixed(2)}`;
export const monthOf = (inDays: number) => dayOf(inDays).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
export const shortDate = (inDays: number) => dayOf(inDays).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/* The signed-in wallet puts the buyer's real activity, payouts and gifts where the sample ones are (the lists read these arrays). */
const SAMPLE = { activity: [...ACTIVITY_ROWS], payouts: [...PAYOUTS], gifts: [...GIFTS] };
export function setMoneyData(activity: ActivityRow[], payouts: Payout[], gifts: Gift[]) {
  ACTIVITY_ROWS.splice(0, ACTIVITY_ROWS.length, ...activity); PAYOUTS.splice(0, PAYOUTS.length, ...payouts); GIFTS.splice(0, GIFTS.length, ...gifts);
}
export const resetMoneyData = () => setMoneyData(SAMPLE.activity, SAMPLE.payouts, SAMPLE.gifts);
