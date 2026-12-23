import moment from "moment-timezone";

export const COUNTDOWN_NUM = 9;
export const COUNTDOWN_DURATION = 1000;

const ABBR_TO_IANA: Record<string, string> = {
  EDT: "America/New_York",
  EST: "America/New_York",
  CDT: "America/Chicago",
  CST: "America/Chicago",
  MDT: "America/Denver",
  MST: "America/Denver",
  PDT: "America/Los_Angeles",
  PST: "America/Los_Angeles",
  AKDT: "America/Anchorage",
  AKST: "America/Anchorage",
  HST: "Pacific/Honolulu",
};

/** Venue abbr (MDT), IANA string, or API timezone config object from utility.timezones(). */
export type TimezoneLike =
  | string
  | {
      abbr?: string;
      iana?: string;
      utc?: string[];
      value?: string;
    }
  | null
  | undefined;

/** Normalize abbr / IANA / timezone config objects for moment.tz. */
export const toIanaTimezone = (timezone?: TimezoneLike) => {
  if (!timezone) return undefined;

  if (typeof timezone === "object") {
    if (typeof timezone.iana === "string" && timezone.iana.includes("/")) {
      return timezone.iana;
    }
    if (Array.isArray(timezone.utc) && typeof timezone.utc[0] === "string") {
      return timezone.utc[0];
    }
    if (typeof timezone.abbr === "string") {
      return ABBR_TO_IANA[timezone.abbr.toUpperCase()] ?? timezone.abbr;
    }
    if (typeof timezone.value === "string") {
      return ABBR_TO_IANA[timezone.value.toUpperCase()] ?? timezone.value;
    }
    return undefined;
  }

  if (typeof timezone !== "string") return undefined;
  if (timezone.includes("/")) return timezone;
  return ABBR_TO_IANA[timezone.toUpperCase()] ?? timezone;
};

/** IANA zone safe for `Intl.DateTimeFormat` (maps API abbr like EDT → America/New_York). */
export function intlTimeZone(timezone?: TimezoneLike): string | undefined {
  const iana = toIanaTimezone(timezone);
  if (!iana) return undefined;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: iana });
    return iana;
  } catch {
    return undefined;
  }
}

/** Venue timezone from event or order payloads (flat or Strapi nested). */
export function eventVenueTimezone(event: unknown): TimezoneLike {
  if (!event || typeof event !== "object") return undefined;
  const e = event as Record<string, unknown>;
  const venue = e.venue;
  if (!venue || typeof venue !== "object") return undefined;
  const v = venue as Record<string, unknown>;
  if (v.timezone != null) return v.timezone as TimezoneLike;
  const data = v.data;
  if (data && typeof data === "object") {
    const attrs = (data as Record<string, unknown>).attributes;
    if (attrs && typeof attrs === "object") {
      return (attrs as Record<string, unknown>).timezone as TimezoneLike;
    }
  }
  return undefined;
}

/** Comp/sponsorship flex packs: package price $0 and no voucher fees. */
export const isZeroFeeCompFlexPackCart = (
  flexPack?: { price?: unknown; gameTickets?: unknown } | null,
) => {
  const raw = flexPack?.price;
  if (raw === null || raw === undefined || raw === "") return true;
  const parsed = Number(raw);
  return (Number.isFinite(parsed) ? parsed : 0) === 0;
};

const cartErrorStatus = (err: unknown) =>
  err &&
  typeof err === "object" &&
  "response" in err
    ? (err as { response?: { status?: number } }).response?.status
    : undefined;

/** Server still has the cart row but marks it abandoned/timed out. */
export const isCartExpiredResponse = (err: unknown) =>
  cartErrorStatus(err) === 410;

/** Cart is unusable — timed out (410) or missing for this session/IP (404). */
export const isCartGoneResponse = (err: unknown) => {
  const status = cartErrorStatus(err);
  return status === 410 || status === 404;
};

export const stateOpt = [
  { value: "AK", name: "Alaska" },
  { value: "AL", name: "Alabama" },
  { value: "AR", name: "Arkansas" },
  { value: "AZ", name: "Arizona" },
  { value: "CA", name: "California" },
  { value: "CO", name: "Colorado" },
  { value: "CT", name: "Connecticut" },
  { value: "DC", name: "District Of Columbia" },
  { value: "DE", name: "Delaware" },
  { value: "FL", name: "Florida" },
  { value: "GA", name: "Georgia" },
  { value: "HI", name: "Hawaii" },
  { value: "IA", name: "Iowa" },
  { value: "ID", name: "Idaho" },
  { value: "IL", name: "Illinois" },
  { value: "IN", name: "Indiana" },
  { value: "KS", name: "Kansas" },
  { value: "KY", name: "Kentucky" },
  { value: "LA", name: "Louisiana" },
  { value: "MA", name: "Massachusetts" },
  { value: "MD", name: "Maryland" },
  { value: "ME", name: "Maine" },
  { value: "MI", name: "Michigan" },
  { value: "MN", name: "Minnesota" },
  { value: "MO", name: "Missouri" },
  { value: "MS", name: "Mississippi" },
  { value: "MT", name: "Montana" },
  { value: "NC", name: "North Carolina" },
  { value: "ND", name: "North Dakota" },
  { value: "NE", name: "Nebraska" },
  { value: "NH", name: "New Hampshire" },
  { value: "NJ", name: "New Jersey" },
  { value: "NM", name: "New Mexico" },
  { value: "NV", name: "Nevada" },
  { value: "NY", name: "New York" },
  { value: "OH", name: "Ohio" },
  { value: "OK", name: "Oklahoma" },
  { value: "OR", name: "Oregon" },
  { value: "PA", name: "Pennsylvania" },
  { value: "RI", name: "Rhode Island" },
  { value: "SC", name: "South Carolina" },
  { value: "SD", name: "South Dakota" },
  { value: "TN", name: "Tennessee" },
  { value: "TX", name: "Texas" },
  { value: "UT", name: "Utah" },
  { value: "VA", name: "Virginia" },
  { value: "VT", name: "Vermont" },
  { value: "WA", name: "Washington" },
  { value: "WI", name: "Wisconsin" },
  { value: "WV", name: "West Virginia" },
  { value: "WY", name: "Wyoming" },
];

export const namePatternMatch = "^[A-Za-z'\\- ]+$";

export const isPlural = (amount: number) => amount === 0 || amount > 1;

export const getSingularOrPluralWord = (amount: number, text = "Ticket") => {
  const pluralChars = text === "Guest Pass" ? "es" : "s";
  return isPlural(amount) ? `${text}${pluralChars}` : `${text}`;
};

export const formatCurrency = (num?: number | string | null) =>
  parseFloat(String(num ?? 0)).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const formatOfferListPrice = (
  amount: number,
  offer?: { freeOffer?: boolean } | null,
) => formatCurrency(offer?.freeOffer ? 0 : amount);

export const formatNumber = (num?: number | string | null) =>
  parseFloat(String(num ?? 0)).toLocaleString("en-US");

export const emailPatternMatch = (val?: string | null) => {
  const emailPattern = /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,})+$/g;
  return val ? new RegExp(emailPattern).test(val) : true;
};

export const isBlockedEmail = (email?: string) => {
  if (!email) return false;
  const blocked = ["mailinator.com", "guerrillamail.com", "tempmail.com"];
  const domain = email.split("@")[1]?.toLowerCase();
  return Boolean(domain && blocked.includes(domain));
};

export const getUrl = (link: string, isGAOnlyEvent?: boolean) =>
  isGAOnlyEvent ? link : `${link}/tickets`;

export const RESERVED_ORG_SLUGS = new Set([
  "browse",
  "login",
  "search",
  "checkout",
  "settings",
  "www",
  "menu",
  "group",
  "fundraise",
  "privacy-policy",
  "terms-conditions",
  "purchase-policy",
  "cookies-policy",
  "disclaimer",
  "my-events",
  "my-transfers",
  "my-listings",
  "my-collectables",
  "my-packages",
  "guest-passes",
  "event-details",
  "our-story",
  "sell-with-us",
  "sell",
  "case-study",
  "design-system",
  "e",
  "venue",
]);

export const isOrganizationLandingPage = (url: string) => {
  const match = url.match(/^\/([^/]+)\/?$/);
  if (!match) return false;
  return !RESERVED_ORG_SLUGS.has(match[1].toLowerCase());
};

export const shouldHideNav = (url: string) =>
  /(\/e\/|\/tickets|\/checkout|\/menu\/)/g.test(url);

export const shouldFullyHideNav = (url: string) => /\/menu\//g.test(url);

export const sortByDate = <T extends { start?: string; startDate?: string }>(
  items: T[] = [],
) =>
  [...items].sort((a, b) => {
    const aDate = moment(a.start || a.startDate);
    const bDate = moment(b.start || b.startDate);
    return aDate.valueOf() - bDate.valueOf();
  });

export const formatEventWhen = (
  start?: string,
  timezone?: TimezoneLike,
  format = "ddd, MMM D, YYYY h:mm A",
) => {
  if (!start) return "";
  const tz = toIanaTimezone(timezone);
  const m = tz ? moment.tz(start, tz) : moment(start);
  return m.format(format);
};

export const dateChip = (start?: string, timezone?: TimezoneLike) => {
  if (!start) return { m: "—", d: "—" };
  const tz = toIanaTimezone(timezone);
  const m = tz ? moment.tz(start, tz) : moment(start);
  return { m: m.format("MMM"), d: m.format("D") };
};

export const formatOnSaleBadge = (
  start?: string,
  timezone?: TimezoneLike,
  now?: string | number | Date,
) => {
  if (!start) return "";
  const tz = toIanaTimezone(timezone);
  const m = tz ? moment.tz(start, tz) : moment(start);
  if (!m.isValid()) return "";
  const current = tz
    ? now != null
      ? moment.tz(now, tz)
      : moment.tz(tz)
    : now != null
      ? moment(now)
      : moment();
  if (!current.isValid()) return "";
  const minutesAway = m.diff(current, "minutes", true);
  const withinDay = minutesAway >= 0 && minutesAway <= 24 * 60;
  const clock = m.minute() === 0 ? m.format("h A") : m.format("h:mm A");
  const abbr = m.zoneAbbr();
  const time = abbr ? `${clock} ${abbr}` : clock;
  if (!withinDay) return `On sale ${m.format("MMM D")}`;
  if (m.isSame(current, "day")) return `On sale today · ${time}`;
  if (m.isSame(current.clone().add(1, "day"), "day")) {
    return `On sale tomorrow · ${time}`;
  }
  return `On sale ${m.format("MMM D")} · ${time}`;
};

export const eventPurchasePath = (event: {
  slug?: string;
  seoUrl?: string;
  shortcode?: string;
  shortCode?: string;
  attrs?: { shortcode?: string; shortCode?: string };
  isGeneralAdmissionOnly?: boolean;
  generalAdmissionOnly?: boolean;
  seatmap?: { ga_only?: boolean };
  venue?: { isGeneralAdmissionOnly?: boolean };
}) => {
  const slug = event.slug || event.seoUrl || "";
  const code =
    event.shortcode ||
    event.shortCode ||
    event.attrs?.shortcode ||
    event.attrs?.shortCode ||
    "";
  const base = `/e/${slug}/${code}`;
  const gaOnly =
    event.isGeneralAdmissionOnly ||
    event.generalAdmissionOnly ||
    event.seatmap?.ga_only ||
    event.venue?.isGeneralAdmissionOnly;
  return getUrl(base, Boolean(gaOnly));
};

export type ApiImage =
  | string
  | { url?: string; formats?: { small?: { url?: string }; thumbnail?: { url?: string } } }
  | null
  | undefined;

export const imageUrl = (img?: ApiImage, fallback = "/blocktickets-logo.svg") => {
  if (!img) return fallback;
  if (typeof img === "string") return img;
  return img.url || img.formats?.small?.url || img.formats?.thumbnail?.url || fallback;
};

function seatIdCount(value: unknown): number {
  if (Array.isArray(value)) return value.length;
  if (value && typeof value === "object") return Object.keys(value).length;
  return 0;
}

/**
 * How full a listing's sellable inventory is (sold / capacity).
 * Returns null when capacity is unknown so the UI can hide the bar.
 */
export const getInventoryFill = (group: {
  GA?: boolean;
  availableCount?: number;
  seatIds?: unknown;
  allSeatIds?: unknown;
}): { available: number; capacity: number; fullPct: number } | null => {
  const capacity = seatIdCount(group.allSeatIds);
  if (capacity <= 0) return null;

  const available = group.GA
    ? Math.max(0, Number(group.availableCount) || 0)
    : seatIdCount(group.seatIds);

  const sold = Math.max(0, capacity - Math.min(available, capacity));
  const fullPct = Math.min(100, Math.round((sold / capacity) * 100));
  return { available, capacity, fullPct };
};
