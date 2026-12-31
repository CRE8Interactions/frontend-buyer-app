/** Storefront package sport labels — ported from legacy OrganizationLanding eventSport.js */

export const BASKETBALL = "basketball";
const MENS_BASKETBALL = "men's basketball";
const WOMENS_BASKETBALL = "women's basketball";

export type SportPackage = {
  name?: string | null;
  category?: { name?: string | null } | null;
  sub_categories?: Array<{ name?: string | null }> | null;
  attractions?: Array<{ name?: string | null }> | null;
};

export function normalizeFilterValue(value?: string | null) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ");
}

function isBasketballSport(label?: string | null) {
  return normalizeFilterValue(label) === BASKETBALL;
}

function basketballGenderFromText(
  text?: string | null,
  { includeGenderWords = false }: { includeGenderWords?: boolean } = {},
) {
  const value = normalizeFilterValue(text);
  if (!value) return null;

  const hits: { label: string; index: number }[] = [];
  const add = (label: string, pattern: RegExp) => {
    const match = pattern.exec(value);
    if (match) hits.push({ label, index: match.index });
  };
  add(WOMENS_BASKETBALL, /\bwbb\b/);
  add(MENS_BASKETBALL, /\bmbb\b/);
  add(WOMENS_BASKETBALL, /\bwomens basketball\b/);
  add(MENS_BASKETBALL, /\bmens basketball\b/);
  if (includeGenderWords) {
    add(WOMENS_BASKETBALL, /\bwomens\b/);
    add(MENS_BASKETBALL, /\bmens\b/);
  }
  if (!hits.length) return null;
  hits.sort((a, b) => a.index - b.index);
  return hits[0].label;
}

function eventSport(event: {
  name?: string | null;
  category?: { name?: string | null } | null;
  sub_categories?: Array<{ name?: string | null }> | null;
  attractions?: Array<{ name?: string | null }> | null;
}) {
  const base =
    event?.sub_categories?.[0]?.name ||
    event?.category?.name ||
    event?.attractions?.[0]?.name ||
    "Events";

  if (!isBasketballSport(base)) {
    return basketballGenderFromText(base) || base;
  }

  return (
    basketballGenderFromText(event?.name, { includeGenderWords: true }) ||
    basketballGenderFromText(
      (event?.attractions || [])
        .map((attraction) => attraction?.name)
        .filter(Boolean)
        .join(" "),
    ) ||
    BASKETBALL
  );
}

export function packageSport(pkg?: SportPackage | null) {
  const base = pkg?.category?.name || pkg?.sub_categories?.[0]?.name || null;
  if (!base || !String(base).trim()) return null;
  /* Org-level Strapi category "sports" is not a schedule sport — keep the pass visible on venue tabs. */
  if (normalizeFilterValue(base) === "sports") return null;
  return eventSport({
    name: pkg?.name,
    category: { name: base },
    attractions: pkg?.attractions,
  });
}

/** Legacy matchesSport: uncategorized packages stay visible under every sport filter. */
export function passMatchesSportFilter(
  passSport: string | null | undefined,
  selected: string,
) {
  if (selected === "All") return true;
  if (!passSport) return true;
  return normalizeFilterValue(passSport) === normalizeFilterValue(selected);
}

/** Team/Venue season-pass rows: API `sport`, legacy uncategorized, or static demo `kicker`. */
export function passVisibleForSportFilter(
  pass: { sport?: string | null; kicker: string },
  selected: string,
) {
  if (selected === "All" || pass.kicker === "All sports") return true;
  if (pass.sport === null) return true;
  if (pass.sport != null && String(pass.sport).trim()) {
    return passMatchesSportFilter(pass.sport, selected);
  }
  return normalizeFilterValue(pass.kicker) === normalizeFilterValue(selected);
}