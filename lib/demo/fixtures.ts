/**
 * Demo fixtures — local dummy data used when NEXT_PUBLIC_DEMO=true.
 * Nothing here touches a backend or network; images are local /public assets.
 * Shapes mirror what the pages/components consume (see EventCard / OrganizationCard).
 */

import {
  GA_CODE,
  HOCKEY_CODE,
  SEATED_CODE,
  demoAllVenues,
  demoBrowseList,
  demoOrgs,
  demoStorefront,
  demoVenuesFindOnSale,
} from "./catalog";

export type DemoImage = { url: string };

export const DEMO_USER = {
  id: 1,
  uuid: "demo-user-0001",
  email: "fan@blocktickets.xyz",
  firstName: "Demo",
  lastName: "Fan",
  phoneNumber: "+14155552671",
  dob: "01/01/1995",
  role: { name: "Authenticated" },
};

export const DEMO_SESSION = { jwt: "demo-jwt-token", user: DEMO_USER };

/** Organizations shown on Browse + org storefronts. */
export const DEMO_ORGS = [
  {
    name: "Niagara IceDogs",
    slug: "niagara-icedogs",
    uuid: "org-icedogs",
    subtitle: "OHL · St. Catharines, ON",
    image: { url: "/clients/icedogs.svg" },
    venue: { name: "Meridian Centre", city: "St. Catharines", state: "ON" },
    events: DEMO_ORG_EVENT_COUNT(6),
  },
  {
    name: "Des Moines Buccaneers",
    slug: "des-moines-buccaneers",
    uuid: "org-buccaneers",
    subtitle: "USHL · Des Moines, IA",
    image: { url: "/clients/buccaneers.svg" },
    venue: { name: "Buccaneer Arena", city: "Urbandale", state: "IA" },
    events: DEMO_ORG_EVENT_COUNT(4),
  },
  {
    name: "Mesa Ridge Rockets",
    slug: "mesa-ridge-rockets",
    uuid: "org-rockets",
    subtitle: "Pioneer League · Mesa Ridge, UT",
    image: { url: "/clients/rockets.svg" },
    venue: { name: "Ridgeline Park", city: "Mesa Ridge", state: "UT" },
    events: DEMO_ORG_EVENT_COUNT(5),
  },
  {
    name: "NM State Athletics",
    slug: "nm-state",
    uuid: "org-nmstate",
    subtitle: "Conference USA · Las Cruces, NM",
    image: { url: "/clients/nmstate.png" },
    venue: { name: "Aggie Memorial Stadium", city: "Las Cruces", state: "NM" },
    events: DEMO_ORG_EVENT_COUNT(7),
  },
];

function DEMO_ORG_EVENT_COUNT(n: number) {
  // some org cards show an upcoming-event count; keep it a simple array of stubs
  return Array.from({ length: n }, (_, i) => ({ id: i + 1 }));
}

/** Events shown on Browse (trending) + event detail. */
export const DEMO_EVENTS = [
  {
    id: 101,
    uuid: "evt-icedogs-vs-otters",
    shortcode: "ICEDOG1",
    name: "IceDogs vs. Erie Otters",
    slug: "icedogs-vs-otters",
    start: "2026-08-15T23:00:00.000Z",
    image: { url: "/cases/icedogs.jpg" },
    venue: { name: "Meridian Centre", city: "St. Catharines", state: "ON" },
    seatmap: { ga_only: true },
    attractions: [
      { name: "Niagara IceDogs", order: 0, primary: true, artwork: { url: "/clients/icedogs.svg" } },
      { name: "Erie Otters", order: 1, primary: false, artwork: { url: "/clients/pjhl.png" } },
    ],
    organization: { name: "Niagara IceDogs", slug: "niagara-icedogs" },
  },
  {
    id: 102,
    uuid: "evt-bucs-vs-fighting-saints",
    shortcode: "BUCS002",
    name: "Buccaneers vs. Dubuque Fighting Saints",
    slug: "bucs-vs-fighting-saints",
    start: "2026-08-22T00:05:00.000Z",
    image: { url: "/cases/buccaneers.jpg" },
    venue: { name: "Buccaneer Arena", city: "Urbandale", state: "IA" },
    seatmap: { ga_only: true },
    attractions: [
      { name: "Des Moines Buccaneers", order: 0, primary: true, artwork: { url: "/clients/buccaneers.svg" } },
      { name: "Dubuque Fighting Saints", order: 1, primary: false, artwork: { url: "/clients/iowa-bulls.png" } },
    ],
    organization: { name: "Des Moines Buccaneers", slug: "des-moines-buccaneers" },
  },
  {
    id: 103,
    uuid: "evt-rockets-vs-voyagers",
    shortcode: "RAPT003",
    name: "Rockets vs. Great Falls Voyagers",
    slug: "rockets-vs-voyagers",
    start: "2026-08-09T01:35:00.000Z",
    image: { url: "/cases/buccaneers.jpg" },
    venue: { name: "Ridgeline Park", city: "Mesa Ridge", state: "UT" },
    seatmap: { ga_only: true },
    attractions: [
      { name: "Mesa Ridge Rockets", order: 0, primary: true, artwork: { url: "/clients/rockets.svg" } },
      { name: "Great Falls Voyagers", order: 1, primary: false, artwork: { url: "/clients/houston-bulls.png" } },
    ],
    organization: { name: "Mesa Ridge Rockets", slug: "mesa-ridge-rockets" },
  },
  {
    id: 104,
    uuid: "evt-nmstate-vs-liberty",
    shortcode: "NMST004",
    name: "NM State Aggies vs. Liberty Flames",
    slug: "nmstate-vs-liberty",
    start: "2026-09-05T23:00:00.000Z",
    image: { url: "/cases/nmstate.jpg" },
    venue: { name: "Aggie Memorial Stadium", city: "Las Cruces", state: "NM" },
    seatmap: { ga_only: true },
    attractions: [
      { name: "NM State Aggies", order: 0, primary: true, artwork: { url: "/clients/nmstate.png" } },
      { name: "Liberty Flames", order: 1, primary: false, artwork: { url: "/clients/pjhl.png" } },
    ],
    organization: { name: "NM State Athletics", slug: "nm-state" },
  },
  {
    id: 105,
    uuid: "evt-icedogs-vs-spitfires",
    shortcode: "ICEDOG5",
    name: "IceDogs vs. Windsor Spitfires",
    slug: "icedogs-vs-spitfires",
    start: "2026-08-29T23:00:00.000Z",
    image: { url: "/cases/icedogs.jpg" },
    venue: { name: "Meridian Centre", city: "St. Catharines", state: "ON" },
    seatmap: { ga_only: true },
    attractions: [
      { name: "Niagara IceDogs", order: 0, primary: true, artwork: { url: "/clients/icedogs.svg" } },
      { name: "Windsor Spitfires", order: 1, primary: false, artwork: { url: "/clients/iowa-bulls.png" } },
    ],
    organization: { name: "Niagara IceDogs", slug: "niagara-icedogs" },
  },
  {
    id: 106,
    uuid: "evt-rockets-vs-chukars",
    shortcode: "RAPT006",
    name: "Rockets vs. Idaho Falls Chukars",
    slug: "rockets-vs-chukars",
    start: "2026-08-16T01:35:00.000Z",
    image: { url: "/cases/buccaneers.jpg" },
    venue: { name: "Ridgeline Park", city: "Mesa Ridge", state: "UT" },
    seatmap: { ga_only: true },
    attractions: [
      { name: "Mesa Ridge Rockets", order: 0, primary: true, artwork: { url: "/clients/rockets.svg" } },
      { name: "Idaho Falls Chukars", order: 1, primary: false, artwork: { url: "/clients/houston-bulls.png" } },
    ],
    organization: { name: "Mesa Ridge Rockets", slug: "mesa-ridge-rockets" },
  },
];

/** Full event-detail payload for GET /events/{slug}/{shortcode} (getEventByShortCode). */
export function demoEventDetail(shortcode: string) {
  const base = DEMO_EVENTS.find((e) => e.shortcode === shortcode);
  if (!base) return { status: 404 };
  return {
    event: {
      ...base,
      summary:
        "Dummy event for UI/UX review — all data here is local demo content, not real inventory.",
      status: "on_sale",
      venue: {
        name: base.venue.name,
        timezone: "America/Denver",
        address: [{ city: base.venue.city, state: base.venue.state }],
      },
    },
  };
}

/** GA ticket groups for GET/POST ticket-group lookups. Prices are in dollars. */
export function demoTicketGroups() {
  return {
    soldout: false,
    ticketGroups: [
      {
        id: "grp-ga",
        price: 25,
        availableCount: 240,
        sectionName: "General Admission",
        sectionNumber: "GA",
        GA: true,
      },
      {
        id: "grp-vip",
        price: 75,
        availableCount: 24,
        sectionName: "VIP Club",
        sectionNumber: "VIP",
        GA: true,
        offer: { id: "off-vip", name: "VIP Club", description: "Premium club access + in-seat service." },
      },
      {
        id: "grp-family",
        price: 18,
        availableCount: 96,
        sectionName: "Family Zone (alcohol-free)",
        sectionNumber: "FAM",
        GA: true,
      },
      {
        id: "grp-presale",
        price: 30,
        availableCount: 40,
        sectionName: "Season-Ticket Holder Presale",
        sectionNumber: "PRE",
        GA: true,
        offer: { id: "off-presale", name: "STH Presale", accessCode: "GO2026", unlocked: false, description: "Locked — enter your presale code." },
      },
    ],
  };
}

/** One seated cart ticket for checkout seat lines. Override price fields per case. */
export function demoCheckoutSeatTicket(
  overrides: Record<string, unknown> = {},
) {
  return {
    sectionName: "105",
    rowNumber: "J",
    seatNumber: "10",
    cost: 25,
    ...overrides,
  };
}

/** Cart stub returned when adding GA tickets to cart. */
export function demoCart() {
  return { cartId: "demo-cart-0001", sessionId: "demo-session-0001", freeOffer: false };
}

/** Org uuid used with demo carts and ticket-page branding seeds. */
export const DEMO_CHECKOUT_ORG_UUID = "001ba6b5-0595-4133-8ec9-1fa29df4154c";

/**
 * Cart payload from getCart after place-tickets-into-cart — enough for warmLiveCheckout.
 */
export function demoLiveCheckoutCart(
  overrides: Record<string, unknown> = {},
) {
  const ev = DEMO_EVENTS[0];
  return {
    id: "demo-cart-0001",
    tickets: [{ sectionId: "108", rowId: "m3", seatId: "s1" }],
    event: {
      uuid: ev.uuid,
      name: ev.name,
      slug: ev.slug,
      shortCode: ev.shortcode,
      start: ev.start,
      organization: {
        uuid: DEMO_CHECKOUT_ORG_UUID,
        slug: ev.organization.slug,
        name: ev.organization.name,
      },
    },
    ...overrides,
  };
}

/** Storefront flex pack listing used by FlexStudio buy tests. */
export const DEMO_FLEX_PACK = {
  uuid: "flex-pick-4",
  count: 4,
  price: "$25.00",
  each: 6.25,
  href: `/${DEMO_ORGS[0].slug}/flex-pack/flex-pick-4`,
  name: "Pick-4 Flex Pack",
};

/** API payload for getFlexPack / add-to-cart. */
export function demoFlexPackApi(overrides: Record<string, unknown> = {}) {
  return {
    id: 99,
    uuid: DEMO_FLEX_PACK.uuid,
    name: DEMO_FLEX_PACK.name,
    price: 25,
    gameTickets: DEMO_FLEX_PACK.count,
    isSoldOut: false,
    ...overrides,
  };
}

/** Flex pack cart: pack face value in `flex_pack.price`, $1 voucher fees in `total`. */
export function demoFlexPackCheckoutCart(
  overrides: Record<string, unknown> = {},
) {
  return demoLiveCheckoutCart({
    tickets: [],
    event: null,
    flex_pack: {
      name: "Pick-4 Flex Pack",
      price: 25,
      gameTickets: 4,
    },
    total: 29,
    processingFee: 1.14,
    salesTax: 0,
    totalTax: 0,
    ...overrides,
  });
}

/** Stripe payment-intent shape returned during checkout warm-up. */
export function demoPaymentIntentPayload() {
  return {
    id: "pi_demo_0001",
    client_secret: "cs_test_demo_secret",
  };
}

/**
 * Ticket page EventInfo-shaped stub for checkout-path unit tests (branding seed, cart ids).
 */
export function demoTicketPageEventInfo(
  overrides: Record<string, unknown> = {},
) {
  const ev = DEMO_EVENTS[0];
  return {
    slug: ev.slug,
    code: ev.shortcode,
    id: ev.id,
    uuid: ev.uuid,
    name: ev.name,
    sport: "Hockey",
    verb: "Puck drop",
    home: { name: ev.organization.name, art: "/clients/icedogs.svg" },
    away: { name: "Erie Otters", mono: "EO" },
    startISO: ev.start,
    day: "Sat",
    date: "Aug 15",
    time: "7:00 PM",
    tz: "America/Toronto",
    venue: {
      name: ev.venue.name,
      slug: "meridian-centre",
      address: "",
      line: "",
      maps: "",
    },
    org: {
      name: ev.organization.name,
      slug: ev.organization.slug,
      uuid: DEMO_CHECKOUT_ORG_UUID,
      color: "#c8102e",
      logo: "/clients/icedogs.svg",
    },
    prices: [25],
    lockedOffers: 0,
    fees: true,
    limit: 8,
    age: "All ages",
    soldOut: false,
    gaOnly: Boolean(ev.seatmap?.ga_only),
    ...overrides,
  };
}

/** Browse / discovery API shapes — same catalog helpers as the demo axios adapter. */
export { demoEventUuid, demoEvents, demoOfferCodeForUuid } from "./catalog";

/** Snapshot stubs for tests — no fetch from /public/demo. */
export const DEMO_BROWSE_SNAPSHOT_BASES = {
  [SEATED_CODE]: { event: { uuid: "snap-seated", venue: { name: "Ridgeline Park", address: [{}] } } },
  [GA_CODE]: { event: { uuid: "snap-ga", venue: { name: "NMSU Soccer Field", address: [{}] } } },
  [HOCKEY_CODE]: { event: { uuid: "snap-hockey", venue: { name: "Meridian Centre", address: [{}] } } },
} as const;

const DEMO_ORGS_ON_SALE_BASE = [
  { slug: "nm-state", name: "NM State Athletics" },
  { slug: "niagara-icedogs", name: "Niagara IceDogs Hockey Club" },
] as const;

export function demoBrowseEvents() {
  return demoBrowseList(DEMO_BROWSE_SNAPSHOT_BASES as never);
}

export function demoBrowseOrgs() {
  return demoOrgs(DEMO_ORGS_ON_SALE_BASE as never);
}

export function demoBrowseVenues() {
  return demoVenuesFindOnSale(DEMO_BROWSE_SNAPSHOT_BASES as never);
}

export function demoBrowseStorefront(slug: string) {
  return demoStorefront(slug, DEMO_BROWSE_SNAPSHOT_BASES as never, DEMO_ORGS_ON_SALE_BASE as never);
}

export function demoBrowseAllVenues() {
  return demoAllVenues();
}
