import type { Cat } from "./data";

/* The API has no sport or category on an event, so it is read from the names. Shared by Browse and the team pages. */
const CATEGORY_RULES: [Cat, RegExp][] = [
  ["Hockey", /\bhockey\b|\bice\b|\bicedogs\b|\bbulls\b|\bbuccaneers\b|\bsaints\b|\botters\b|\bcapitols\b|\bspirit\b/i],
  ["Basketball", /basketball|globetrotters|\bwbb\b|\bmbb\b/i],
  ["MMA", /\bmma\b|boxing|cage|fight night/i],
  ["Football", /football|aggies vs|stadium/i],
  ["Baseball", /baseball/i],
  ["Soccer", /soccer/i],
  ["Volleyball", /volleyball/i],
  ["Comedy", /comedy|stand-?up/i],
  ["Music", /concert|live at|tour|orchestra|band|music/i],
];
const match = (text: string): Cat | undefined => CATEGORY_RULES.find(([, re]) => re.test(text))?.[0];
/* the event's own name decides first; the team and venue names only help when the name says nothing (a touring show booked under a hockey club is not hockey) */
/** the backend's own words for the kind of event (sub_categories names the sport, category a show such as "globetrotters"), when the event carries them */
type Backend = { category?: { name?: string } | null; sub_categories?: { name?: string }[] | null };
const fromBackend = (b?: Backend): Cat | undefined => {
  const words = [...(b?.sub_categories ?? []).map((x) => x.name), b?.category?.name].filter((w): w is string => !!w && w !== "sports");
  for (const w of words) { const c = match(w); if (c) return c; }
  return undefined;
};
export const categoryFor = (text: string, context = "", backend?: Backend): Cat => fromBackend(backend) ?? match(text) ?? match(context) ?? "Other";
