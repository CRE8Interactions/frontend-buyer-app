import { categoryFor } from "@/app/browse/category";
import { accentColor } from "@/lib/accent-color";
import { formatEventWhen, formatOnSaleBadge, imageUrl, type ApiImage } from "@/lib/helpers";
import { sides } from "@/app/[slug]/live-team";
import { venuePhoto } from "@/lib/venue-photos";
import type { Team } from "@/app/[slug]/teams";
import { getResaleTickets, getTicketGroups } from "@/lib/api";
import { isEventSoldOut, isNotYetOnSale, onSaleBadgeLabel } from "@/lib/eventSoldOut";
import { groupsToGaTiers, normalizeGlobalTicketLimit, parseTicketGroupInventory } from "@/lib/offerCatalog";
import { DEFAULT_SEATED_TICKET_LIMIT } from "@/lib/ticketQuantityLimits";
import { withResaleInventory } from "@/lib/resaleInventory";
import type { GaTier } from "@/app/map-studio/ui/GaStudio";

/* The ticket page is filled on the server, so the page is in the first HTML and there is nothing to wait behind: no loader, no spinner.
   Everything on the front door comes from the event itself (its sides, time, doors, venue, price levels and limits); the seat map is
   fetched later, in the background, only when the buyer is close to asking for it. */

type Attraction = { name?: string; primary?: boolean; order?: number; artwork?: ApiImage };
type ApiAddress = { address_1?: string | null; city?: string | null; state?: string | null; zipcode?: string | null };
type ApiEvent = {
  id?: string | number;
  uuid: string; name: string; start: string; doorsOpen?: string; end?: string; soldOut?: boolean; summary?: string | null;
  slug?: string; shortCode?: string; image?: ApiImage; attractions?: Attraction[];
  includeFees?: boolean; globalTicketLimit?: number; ticketLimit?: boolean; allAges?: boolean; is18andUp?: boolean; is21andUp?: boolean; ageMinimum?: number | null;
  scheduled?: boolean | null; scheduledTime?: string | null; generalOnsale?: string | null; status?: string | null;
  organizationUUID?: string;
  organization?: { uuid?: string; name?: string; slug?: string; image?: ApiImage; branding?: { primaryColor?: string; logo?: ApiImage } };
  seatmap?: { ga_only?: boolean };
  venue?: { name?: string; slug?: string; timezone?: string; image?: ApiImage | ApiImage[]; capacity?: number; address?: ApiAddress[] };
};

export type EventInfo = {
  slug: string; code: string;
  /** Strapi primary key — required by place-tickets-into-cart (same as main PremiumTicketing). */
  id?: string | number;
  uuid: string; name: string; sport: string; verb: string;
  home: { name: string; art?: string }; away: { name: string; art?: string; mono: string; color?: string };
  startISO: string; doorsISO?: string; endISO?: string;
  day: string; date: string; time: string; doors?: string; tz: string;
  venue: { name: string; slug: string; address: string; line: string; maps: string; photo?: string; capacity?: number };
  org: { name: string; logo: string; color: string; /** the organisation's storefront address, when the API gives one */ slug?: string; uuid?: string };
  /** every price an open (not code-locked) offer sells at, lowest first; empty when the API did not say */
  prices: number[]; lockedOffers: number;
  fees: boolean; limit: number; age: string; soldOut: boolean; summary?: string;
  /** tickets are not on sale yet (inventory or event record) */
  scheduled?: boolean;
  /** shopper-facing on-sale time in the venue timezone */
  scheduledAt?: string;
  /** the lineup set in admin (the event's attractions), in order; the sides above are two of these */
  lineup?: { name: string; art?: string; primary?: boolean }[];
  /** an event with no seat map (general admission only): its page is the GA page, and these are its offers, as the API lists them */
  gaOnly?: boolean;
  /** GA tiers from ticket-group inventory when available */
  gaTiers?: GaTier[];
  offers?: { id: string; name: string; locked: boolean; price: number }[];
};

const base = () => (process.env.NEXT_PUBLIC_API || "").replace(/\/+$/, "");
async function get<T>(path: string): Promise<T | null> {
  if (process.env.NEXT_PUBLIC_DEMO === "true") return (await import("@/lib/demo/server")).demoGet<T>(path);
  if (!base()) return null;
  try {
    const res = await fetch(`${base()}${path}`, { next: { revalidate: 30 }, headers: { Accept: "application/json" } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

const initials = (n: string) => {
  const w = n.split(/\s+/).filter((x) => /^[A-Za-z]/.test(x) && !/^(of|the|and|at)$/i.test(x));
  if (!w.length) return "";
  if (w.length === 1) return (w[0].length <= 4 ? w[0] : w[0].slice(0, 2)).toUpperCase();
  return w.slice(0, 2).map((x) => x[0].toUpperCase()).join("");
};
const titleCase = (s?: string | null) => (s || "").split(" ").filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(" ");


/* what the start of each kind of event is called */
const VERB: Record<string, string> = { Hockey: "Puck drop", Basketball: "Tip-off", Football: "Kickoff", Soccer: "Kickoff", Baseball: "First pitch", MMA: "First bout", Volleyball: "First serve", Comedy: "Showtime", Music: "Showtime" };

export async function loadEvent(slug: string, code: string, access: string): Promise<EventInfo | null> {
  const res = await get<{ event?: ApiEvent; status?: number }>(`/events/${encodeURIComponent(slug)}/${encodeURIComponent(code)}/?code=${encodeURIComponent(access || "0")}`);
  const ev = res?.event;
  if (!ev || res?.status === 404) return null;

  const tz = ev.venue?.timezone;
  const { home, away } = sides(ev);
  const m = /^(.*?)\s+vs\.?\s+(.*)$/i.exec(ev.name);
  const awayName = away?.name ?? (m ? m[2].trim() : "");
  const homeName = home?.name ?? (m ? m[1].trim() : ev.organization?.name?.trim() ?? ev.name);
  const orgName = (ev.organization?.name ?? "").trim() || "Blocktickets";
  const awayArt = away?.artwork ? imageUrl(away.artwork, "") : "";
  /* 2026-11-28 the home side is often the organiser itself and is then not listed as a team (no attraction, so no artwork): the organiser's own logo stands in
     when the home name belongs to it ("Niagara IceDogs" in "Niagara IceDogs Hockey Club"), so the home crest is the club's logo and not two initials */
  const orgLogo = imageUrl(ev.organization?.branding?.logo ?? ev.organization?.image, "");
  const homeKey = homeName.toLowerCase().split(/\s+/).filter(Boolean).pop() ?? "";
  const homeArt = home?.artwork ? imageUrl(home.artwork, "") : orgLogo && homeKey && orgName.toLowerCase().includes(homeKey) ? orgLogo : "";
  const orgColor = ev.organization?.branding?.primaryColor ?? "#1f419c";

  type ApiOffer = {
    name?: string; uuid?: string; isLocked?: boolean; prices?: number[];
    isHidden?: boolean | null; isConnectedOffer?: boolean | null;
  };
  const [offers, awayColor] = await Promise.all([
    get<{ offers?: ApiOffer[] }>(`/events/offers?uuid=${ev.uuid}`),
    awayArt ? accentColor(awayArt) : Promise.resolve(undefined),
  ]);
  const catalogOffers = (offers?.offers ?? []).filter((o) => o.uuid && o.name && o.isHidden !== true && o.isConnectedOffer !== true);
  const open = catalogOffers.filter((o) => !o.isLocked).flatMap((o) => o.prices ?? []).filter((p) => p > 0);
  const prices = [...new Set(open)].sort((a, b) => a - b);

  let soldOut = isEventSoldOut(ev);
  let scheduled = isNotYetOnSale(ev);
  let scheduledAt = onSaleBadgeLabel(ev) || undefined;
  let gaTiers: GaTier[] | undefined;

  if (ev.seatmap?.ga_only) {
    try {
      const gr = await getTicketGroups({
        event: ev,
        quantity: 0,
        offerIds: [],
        priceRange: [0, 500],
        accessCodes: access && access !== "0" ? [access] : [],
        accessible: false,
        sort: "price",
        returnLocked: true,
      });
      let inv = parseTicketGroupInventory(gr?.data);
      inv = {
        ...inv,
        groups: await withResaleInventory(ev, inv.groups, (id) =>
          getResaleTickets(id),
        ),
      };
      if (inv.scheduled) {
        scheduled = true;
        if (inv.scheduledTime) scheduledAt = formatOnSaleBadge(inv.scheduledTime, tz) || scheduledAt;
      }
      soldOut = inv.soldOut;
      gaTiers = groupsToGaTiers(inv.groups, {
        globalMax: normalizeGlobalTicketLimit(ev.globalTicketLimit),
        includeLocked: true,
      });
    } catch {
      /* offers endpoint fallback below */
    }
  }

  const a = ev.venue?.address?.[0];
  const city = titleCase(a?.city);
  const state = (a?.state || "").toUpperCase();
  const street = a?.address_1 ?? "";
  const venueName = ev.venue?.name ?? "the venue";
  const photoImg = Array.isArray(ev.venue?.image) ? ev.venue?.image[0] : ev.venue?.image;
  /* a picture we hold (lib/venue-photos) wins; the API's own venue image is used only when it is wide like a photograph (here it is the team logo, a square) */
  const wide = (i: unknown) => { const o = i as { width?: number; height?: number } | null | undefined; return !!o && typeof i === "object" && !!o.width && !!o.height && o.width / o.height >= 1.3; };
  const photo = (await venuePhoto(ev.venue?.slug)) || (wide(photoImg) ? imageUrl(photoImg, "") : "") || "";

  const age = ev.is21andUp ? "21 and over" : ev.is18andUp ? "18 and over" : ev.ageMinimum ? `Ages ${ev.ageMinimum} and up` : ev.allAges ? "All ages" : "";
  const sport = categoryFor(ev.name, `${orgName} ${venueName}`);

  return {
    slug, code, id: ev.id, uuid: ev.uuid, name: ev.name, sport, verb: VERB[sport] ?? "Starts",
    home: { name: homeName, art: homeArt || undefined },
    away: { name: awayName, art: awayArt || undefined, mono: initials(awayName), color: awayColor },
    startISO: ev.start, doorsISO: ev.doorsOpen, endISO: ev.end,
    day: formatEventWhen(ev.start, tz, "dddd"), date: formatEventWhen(ev.start, tz, "MMM D"), time: formatEventWhen(ev.start, tz, "h:mm A"),
    doors: ev.doorsOpen ? formatEventWhen(ev.doorsOpen, tz, "h:mm A") : undefined, tz: tz ?? "",
    venue: { name: venueName, slug: ev.venue?.slug || venueName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), address: [street, city, [state, a?.zipcode].filter(Boolean).join(" ")].filter(Boolean).join(", "), line: [venueName, [city, state].filter(Boolean).join(", ")].filter(Boolean).join(", "), maps: `${venueName} ${street} ${city} ${state}`.trim(), photo: photo || undefined, capacity: ev.venue?.capacity },
    org: {
      name: orgName,
      logo: imageUrl(ev.organization?.branding?.logo ?? ev.organization?.image, "/blocktickets-logo.svg"),
      color: orgColor,
      slug: ev.organization?.slug || undefined,
      uuid: ev.organization?.uuid || ev.organizationUUID || undefined,
    },
    prices, lockedOffers: catalogOffers.filter((o) => o.isLocked).length,
    fees: ev.includeFees !== false,
    limit:
      ev.ticketLimit && ev.globalTicketLimit
        ? ev.globalTicketLimit
        : DEFAULT_SEATED_TICKET_LIMIT,
    age, soldOut, scheduled: scheduled || undefined, scheduledAt,
    summary: ev.summary?.trim() || undefined,
    gaOnly: !!ev.seatmap?.ga_only,
    gaTiers,
    offers: catalogOffers.map((o) => ({ id: o.uuid as string, name: o.name as string, locked: !!o.isLocked, price: Math.min(...((o.prices ?? []).filter((p) => p > 0).concat(Infinity))) })).map((o) => ({ ...o, price: Number.isFinite(o.price) ? o.price : 0 })),
    lineup: [...(ev.attractions ?? [])].sort((x, y) => (x.order ?? 0) - (y.order ?? 0)).filter((x) => x.name).map((x) => ({ name: x.name as string, art: x.artwork ? imageUrl(x.artwork, "") || undefined : undefined, primary: x.primary })),
  };
}

/** a Team the storefront shell and the seat scene can read, made from the event's own organisation */
export function teamOf(e: EventInfo): Team {
  return {
    slug: e.slug, name: e.org.name, city: "", color: e.org.color, logo: e.org.logo, crest: e.home.art ?? e.org.logo, photo: e.venue.photo ?? e.home.art ?? e.org.logo,
    venueHref: "", months: {}, featured: [], events: [], passes: [], flex: [],
  };
}
