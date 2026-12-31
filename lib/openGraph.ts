/** Legacy fan-app Open Graph copy (@blocktickets/shared-utils openGraph.ts, fan builders only). */

export const OPEN_GRAPH_SITE_NAME = "Blocktickets";

export const OPEN_GRAPH_DEFAULT_IMAGE =
  "https://blocktickets.nyc3.cdn.digitaloceanspaces.com/logo.png";

const ZONE_BY_ABBR: Record<string, string> = {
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

export type OpenGraphKind = "flex-pack" | "package" | "venue" | "event";

export interface OpenGraphMeta {
  title: string;
  description: string;
  image: string;
  siteName: string;
}

type Media = { url?: string | null } | string | null | undefined;

interface AddressLike {
  city?: string | null;
  state?: string | null;
}

interface OrganizationLike {
  name?: string | null;
  image?: Media | Media[] | null;
  branding?: { logo?: Media | Media[] | null } | null;
}

export interface FlexPackOpenGraphInput {
  name?: string | null;
  description?: string | null;
  image?: Media | Media[] | null;
  organization?: OrganizationLike | null;
}

export interface PackageOpenGraphInput {
  name?: string | null;
  description?: string | null;
  image?: Media | Media[] | null;
  venue?: { name?: string | null; image?: Media | Media[] | null } | null;
  organization?: OrganizationLike | null;
}

export interface VenueOpenGraphInput {
  name?: string | null;
  description?: string | null;
  image?: Media | Media[] | null;
  banner?: Media | Media[] | null;
}

export interface EventOpenGraphInput {
  name?: string | null;
  summary?: string | null;
  start?: string | null;
  date_tbd?: boolean | null;
  start_tbd?: boolean | null;
  time_tbd?: boolean | null;
  display_start_time?: boolean | null;
  image?: Media | Media[] | null;
  venue?: {
    name?: string | null;
    timezone?: string | null;
    image?: Media | Media[] | null;
    address?: AddressLike | AddressLike[] | null;
  } | null;
  organization?: OrganizationLike | null;
}

const FALLBACK_COPY: Record<OpenGraphKind | "default", { title: string; description: string }> = {
  "flex-pack": {
    title: "Flex Pack | Blocktickets",
    description: "Buy a flex pack from Blocktickets.",
  },
  package: {
    title: "Season Tickets | Blocktickets",
    description: "Buy season tickets on Blocktickets.",
  },
  venue: {
    title: "Event Calendar | Blocktickets",
    description: "Buy tickets and find event information for upcoming events.",
  },
  event: {
    title: "Event Tickets | Blocktickets",
    description: "Buy event tickets on Blocktickets.",
  },
  default: {
    title: "Blocktickets",
    description: "Buy tickets, season passes, and flex packs on Blocktickets.",
  },
};

export function fallbackOpenGraph(kind: OpenGraphKind | "default" = "default"): OpenGraphMeta {
  const copy = FALLBACK_COPY[kind] || FALLBACK_COPY.default;
  return {
    title: copy.title,
    description: copy.description,
    image: OPEN_GRAPH_DEFAULT_IMAGE,
    siteName: OPEN_GRAPH_SITE_NAME,
  };
}

export function buildFlexPackOpenGraph(flexPack?: FlexPackOpenGraphInput | null): OpenGraphMeta {
  const name = clean(flexPack?.name);
  const organization = clean(flexPack?.organization?.name);
  if (!name && !flexPack) return fallbackOpenGraph("flex-pack");
  return {
    title: name ? `${name} | Blocktickets` : "Flex Pack | Blocktickets",
    description:
      plainText(flexPack?.description) ||
      `Buy a flex pack from ${organization || "Blocktickets"}.`,
    image: pickImage(
      flexPack?.image,
      flexPack?.organization?.branding?.logo,
      flexPack?.organization?.image,
    ),
    siteName: OPEN_GRAPH_SITE_NAME,
  };
}

export function buildPackageOpenGraph(eventPackage?: PackageOpenGraphInput | null): OpenGraphMeta {
  const name = clean(eventPackage?.name);
  if (!name && !eventPackage) return fallbackOpenGraph("package");
  return {
    title: name ? `${name} | Season Tickets` : "Season Tickets | Blocktickets",
    description:
      plainText(eventPackage?.description) ||
      `Buy season tickets for ${name || "this package"}.`,
    image: pickImage(
      eventPackage?.image,
      eventPackage?.venue?.image,
      eventPackage?.organization?.branding?.logo,
      eventPackage?.organization?.image,
    ),
    siteName: OPEN_GRAPH_SITE_NAME,
  };
}

export function buildVenueOpenGraph(venue?: VenueOpenGraphInput | null): OpenGraphMeta {
  const name = clean(venue?.name);
  if (!name && !venue) return fallbackOpenGraph("venue");
  return {
    title: name ? `${name} | Event Calendar` : "Event Calendar | Blocktickets",
    description:
      plainText(venue?.description) ||
      (name
        ? `Calendar | Buy tickets and find event information for upcoming events by ${name}`
        : FALLBACK_COPY.venue.description),
    image: pickImage(venue?.image, venue?.banner),
    siteName: OPEN_GRAPH_SITE_NAME,
  };
}

export function buildEventOpenGraph(event?: EventOpenGraphInput | null): OpenGraphMeta {
  const name = clean(event?.name);
  if (!name) return fallbackOpenGraph("event");

  const address = firstAddress(event?.venue?.address);
  const city = titleCase(address.city);
  const state = stateLabel(address.state);
  const schedule = formatEventSchedule(event, event?.venue?.timezone);
  const venueName = clean(event?.venue?.name);
  const place = [venueName, [city, state].filter(Boolean).join(", ")].filter(Boolean).join(" - ");
  const summary = plainText(event?.summary);

  return {
    title: eventTitle(name, city, schedule),
    description: summary || [name + " Tickets", schedule, place].filter(Boolean).join(", "),
    image: pickImage(
      event?.image,
      event?.organization?.branding?.logo,
      event?.organization?.image,
      event?.venue?.image,
    ),
    siteName: OPEN_GRAPH_SITE_NAME,
  };
}

function plainText(value: unknown, maxLength = 200): string {
  const text = String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

function eventTitle(name: string, city: string, schedule: string): string {
  let title = `Buy Tickets to ${name}`;
  if (city) title += ` in ${city}`;
  if (schedule) title += ` on ${schedule}`;
  return title;
}

function formatEventSchedule(
  event: EventOpenGraphInput | null | undefined,
  timezone?: string | null,
): string {
  if (!event) return "";
  if (event.date_tbd || event.start_tbd) return "Date & Time TBD";
  if (!event.start) return "";
  const date = new Date(event.start);
  if (Number.isNaN(date.getTime())) return "";
  const zone = zoneFor(timezone);
  const dateLabel = formatPart(date, zone, { month: "short", day: "numeric" });
  if (!dateLabel) return "";
  if (event.time_tbd || event.display_start_time === false) return dateLabel;
  const timeLabel = formatPart(date, zone, { hour: "numeric", minute: "2-digit" });
  return timeLabel ? `${dateLabel} · ${timeLabel}` : dateLabel;
}

function formatPart(date: Date, zone: string, options: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat("en-US", { ...options, timeZone: zone })
      .format(date)
      .replace(/\u202f/g, " ")
      .replace(/\u00a0/g, " ");
  } catch {
    return "";
  }
}

function zoneFor(timezone?: string | null): string {
  const raw = String(timezone || "").trim();
  if (raw.includes("/")) {
    try {
      Intl.DateTimeFormat("en-US", { timeZone: raw }).format(new Date());
      return raw;
    } catch {
      return "America/New_York";
    }
  }
  return ZONE_BY_ABBR[raw.toUpperCase()] || "America/New_York";
}

function firstAddress(address?: AddressLike | AddressLike[] | null): AddressLike {
  const entry = Array.isArray(address) ? address[0] : address;
  if (!entry || typeof entry !== "object") return {};
  return entry;
}

function stateLabel(value?: string | null): string {
  const raw = String(value || "").trim();
  if (/^[a-z]{2}$/i.test(raw)) return raw.toUpperCase();
  return titleCase(raw);
}

function titleCase(value?: string | null): string {
  return String(value || "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function pickImage(...images: Array<Media | Media[] | null | undefined>): string {
  for (const image of images) {
    const url = mediaUrl(image);
    if (url) return url;
  }
  return OPEN_GRAPH_DEFAULT_IMAGE;
}

function mediaUrl(image?: Media | Media[] | null): string {
  if (Array.isArray(image)) {
    for (const entry of image) {
      const url = mediaUrl(entry);
      if (url) return url;
    }
    return "";
  }
  if (!image) return "";
  if (typeof image === "string") return cleanUrl(image);
  return cleanUrl(image.url);
}

function cleanUrl(url?: string | null): string {
  const value = String(url || "").trim();
  if (!value || value === "undefined" || value === "null") return "";
  return value;
}

function clean(value?: string | null): string {
  return String(value || "").trim();
}