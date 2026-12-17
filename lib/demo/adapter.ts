/**
 * Demo axios adapter — used when NEXT_PUBLIC_DEMO=true.
 * Serves real captured snapshots (read-only, one-time pull) from /public/demo,
 * plus a few synthetic responses for login/cart. No request leaves the machine;
 * there is no backend and nothing touches a database.
 *
 * Snapshots cover two real events:
 *   • KpIeUYbz — New Mexico State Soccer (GA)
 *   • W50prW0I — Mesa Ridge Rockets vs. Long Beach Coast (seated, full seatmap)
 */
import type { AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { DEMO_SESSION, demoCart } from "./fixtures";
import {
  buildEvent,
  demoAllVenues,
  demoBrowseList,
  demoEventBySlug,
  demoOfferCodeForUuid,
  demoOrgs,
  demoStorefront,
  demoVenuesFindOnSale,
  snapOf,
  SNAPSHOTS,
} from "./catalog";

type DemoResult = { data: unknown; status?: number };
type Route = {
  methods: string[];
  match: (path: string) => boolean;
  handle: (path: string, config: InternalAxiosRequestConfig) => DemoResult | Promise<DemoResult>;
};

const endsWith = (suffix: string) => (path: string) => path.split("?")[0].endsWith(suffix);
const GA_CODE = "KpIeUYbz";
const SEATED_CODE = "W50prW0I";
/** Only two events are snapshotted; map any shortcode onto the right one. */
const mapCode = (sc?: string) => snapOf(sc);
const lastSeg = (path: string) => {
  const segs = path.split("?")[0].split("/").filter(Boolean);
  return segs[segs.length - 1];
};

/** Fetch a staged snapshot from /public/demo (same-origin static file), cached. */
const snapCache = new Map<string, Promise<unknown>>();
function snap(file: string): Promise<unknown> {
  let p = snapCache.get(file);
  if (!p) {
    p = fetch(`/demo/${file}`).then((r) => r.json());
    snapCache.set(file, p);
  }
  return p;
}

let uuidMapP: Promise<Record<string, string>> | null = null;
function uuidToCode(): Promise<Record<string, string>> {
  if (!uuidMapP) {
    uuidMapP = Promise.all(SNAPSHOTS.map((c) => snap(`event-${c}.json`))).then((all) => {
      const m: Record<string, string> = {};
      all.forEach((x, i) => { const u = (x as { event?: { uuid?: string } })?.event?.uuid; if (u) m[u] = SNAPSHOTS[i]; });
      return m;
    });
  }
  return uuidMapP;
}

function parseBody(config: InternalAxiosRequestConfig): Record<string, unknown> {
  const d = config.data;
  if (!d) return {};
  if (typeof d === "string") {
    try {
      return JSON.parse(d);
    } catch {
      return {};
    }
  }
  return d as Record<string, unknown>;
}

const routes: Route[] = [
  // ---- Browse / discovery (real snapshots) ----
  { methods: ["get"], match: endsWith("/organizations/on-sale"), handle: async () => ({ data: demoOrgs((await snap("organizations-on-sale.json")) as never) }) },
  { methods: ["get"], match: endsWith("/events/on-sale"), handle: async () => ({ data: demoBrowseList(Object.fromEntries(await Promise.all(SNAPSHOTS.map(async (c) => [c, await snap(`event-${c}.json`)]))) as never) }) },
  {
    methods: ["get"],
    match: (p) => /\/organizations\/storefront\/[^/]+\/?(\?|$)/.test(p),
    handle: async (p) => {
      const slug = decodeURIComponent(p.split("?")[0].split("/").filter(Boolean).pop() ?? "");
      const bases = Object.fromEntries(await Promise.all(SNAPSHOTS.map(async (c) => [c, await snap(`event-${c}.json`)])));
      const data = demoStorefront(slug, bases as never, (await snap("organizations-on-sale.json")) as never);
      return data ? { data } : { data: [], status: 404 };
    },
  },
  {
    methods: ["get"],
    match: endsWith("/venues/find-on-sale"),
    handle: async () => {
      const bases = Object.fromEntries(await Promise.all(SNAPSHOTS.map(async (c) => [c, await snap(`event-${c}.json`)])));
      return { data: demoVenuesFindOnSale(bases as never) };
    },
  },
  {
    methods: ["get"],
    match: (p) => {
      const path = p.split("?")[0];
      return (path.endsWith("/venues") || path === "venues") && !path.includes("find-on-sale");
    },
    handle: async () => ({ data: demoAllVenues() }),
  },

  // ---- Seatmap (must come before the event route) ----
  {
    methods: ["get"],
    match: (p) => /\/events\/seatmap\//.test(p),
    handle: async (p) => ({ data: await snap(`seatmap-${mapCode(lastSeg(p))}.json`) }),
  },

  // ---- Offers ----
  {
    methods: ["get"],
    match: (p) => /\/events\/offers(\?|$)/.test(p),
    handle: async (p) => {
      const uuid = new URLSearchParams(p.split("?")[1] || "").get("uuid") || "";
      const demoCode = demoOfferCodeForUuid(uuid);
      const code = demoCode ?? ((await uuidToCode())[uuid] || SEATED_CODE);
      return { data: await snap(`offers-${code}.json`) };
    },
  },

  // ---- Event detail: GET /events/{slug}/{shortcode} ----
  {
    methods: ["get"],
    match: (p) =>
      /\/events\/[^/?]+\/[^/?]+\/?(\?|$)/.test(p) &&
      !/\/events\/(seatmap|on-sale|search|offers|my)/.test(p),
    handle: async (p) => {
      const base = await snap(`event-${mapCode(lastSeg(p))}.json`);
      const slug = decodeURIComponent(p.split("?")[0].split("/").filter(Boolean).slice(-2)[0] ?? "");
      const e = demoEventBySlug(slug);
      return { data: e ? buildEvent(base as never, e) : base };
    },
  },

  // ---- Ticket groups: POST /ticket-group/get-ticket-groups (GA + seated inventory) ----
  {
    methods: ["post"],
    match: endsWith("/ticket-group/get-ticket-groups"),
    handle: async (_p, config) => {
      const body = parseBody(config);
      const ev = (body.event || {}) as { shortcode?: string; shortCode?: string; seatmap?: { ga_only?: boolean } };
      const code = ev.seatmap?.ga_only ? GA_CODE : mapCode(ev.shortcode || ev.shortCode);
      return { data: await snap(`ticketgroups-${code}.json`) };
    },
  },

  // ---- Cart / checkout stubs ----
  { methods: ["post"], match: endsWith("/events/place-ga-tickets-into-cart"), handle: () => ({ data: demoCart() }) },
  { methods: ["post"], match: endsWith("/events/place-tickets-into-cart"), handle: () => ({ data: demoCart() }) },
  { methods: ["post"], match: endsWith("/tickets/checkAccessCode/"), handle: () => ({ data: true }) },

  // ---- Login (any code works) ----
  { methods: ["post"], match: endsWith("/registration/validate-email"), handle: () => ({ data: { verdict: "Valid" } }) },
  { methods: ["post"], match: endsWith("/verifies/emailValid"), handle: () => ({ data: { verdict: "Valid" } }) },
  { methods: ["post"], match: endsWith("/verifies/phone-unique"), handle: () => ({ data: { unique: true } }) },
  { methods: ["post"], match: endsWith("/verifies/by-phone-or-email"), handle: () => ({ data: DEMO_SESSION }) },
  { methods: ["post"], match: endsWith("/verifies/newUser"), handle: () => ({ data: DEMO_SESSION }) },
  { methods: ["post"], match: endsWith("/verifies"), handle: () => ({ data: { status: "sent" } }) },
];

async function resolve(config: InternalAxiosRequestConfig): Promise<DemoResult> {
  const method = (config.method || "get").toLowerCase();
  const path = config.url || "";
  const route = routes.find((r) => r.methods.includes(method) && r.match(path));
  if (route) return route.handle(path, config);
  if (typeof console !== "undefined") {
    console.debug(`[demo] no fixture for ${method.toUpperCase()} ${path.split("?")[0]} — returning empty list`);
  }
  return { data: [] };
}

export const demoAdapter = async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
  const { data, status = 200 } = await resolve(config);
  return {
    data,
    status,
    statusText: status === 200 ? "OK" : String(status),
    headers: {},
    config,
    request: {},
  } as AxiosResponse;
};
