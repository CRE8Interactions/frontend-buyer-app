import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/accent-color", () => ({
  accentColor: vi.fn().mockResolvedValue("#112233"),
}));

vi.mock("@/lib/api", () => ({
  getTicketGroups: vi.fn(),
  getResaleTickets: vi.fn(),
}));

vi.mock("@/lib/venue-photos", () => ({
  venuePhoto: vi.fn().mockResolvedValue(""),
}));

const eventPayload = {
  event: {
    uuid: "evt-1",
    name: "Home vs Away",
    start: "2026-11-01T19:00:00-04:00",
    slug: "icedogs",
    shortCode: "abc12",
    status: "on_sale",
    organization: {
      name: "Niagara IceDogs",
      slug: "niagara-icedogs",
      branding: { primaryColor: "#bf0c26", logo: { url: "/logo.png" } },
    },
    venue: {
      name: "Meridian Centre",
      slug: "meridian-centre",
      timezone: "America/Toronto",
      address: [{ city: "St. Catharines", state: "ON", address_1: "1 Main" }],
    },
    attractions: [
      { name: "Niagara IceDogs", primary: true, order: 0 },
      { name: "Visitor", primary: false, order: 1 },
    ],
    seatmap: { ga_only: false },
    globalTicketLimit: 8,
    ticketLimit: true,
  },
};

describe("loadEvent (tickets page)", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_DEMO", "false");
    vi.stubEnv("NEXT_PUBLIC_API", "https://api.example.com");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("/events/offers")) {
          return {
            ok: true,
            json: async () => ({
              offers: [
                {
                  uuid: "off-open",
                  name: "Standard",
                  isLocked: false,
                  prices: [25, 30],
                },
                {
                  uuid: "off-lock",
                  name: "Club Presale",
                  isLocked: true,
                  prices: [40],
                },
              ],
            }),
          };
        }
        if (url.includes("/events/icedogs/abc12")) {
          return { ok: true, json: async () => eventPayload };
        }
        return { ok: false, json: async () => ({}) };
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("returns null when the event API responds 404", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ status: 404 }),
    } as Response);
    const { loadEvent } = await import("./event");
    await expect(loadEvent("icedogs", "missing", "0")).resolves.toBeNull();
  });

  it("maps open and locked offer counts for a seated event", async () => {
    const { loadEvent } = await import("./event");
    const info = await loadEvent("icedogs", "abc12", "0");
    expect(info?.name).toBe("Home vs Away");
    expect(info?.limit).toBe(8);
    expect(info?.prices).toEqual([25, 30]);
    expect(info?.lockedOffers).toBe(1);
    expect(info?.offers?.map((o) => o.name)).toEqual(["Standard", "Club Presale"]);
    expect(info?.gaOnly).toBe(false);
  });

  it("maps the admin global ticket limit onto the tickets page cap", async () => {
    vi.mocked(fetch).mockImplementation(async (url: string) => {
      if (url.includes("/events/offers")) {
        return {
          ok: true,
          json: async () => ({
            offers: [
              {
                uuid: "off-open",
                name: "Standard",
                isLocked: false,
                prices: [25],
              },
            ],
          }),
        };
      }
      if (url.includes("/events/icedogs/abc12")) {
        return {
          ok: true,
          json: async () => ({
            event: {
              ...eventPayload.event,
              ticketLimit: true,
              globalTicketLimit: 19,
            },
          }),
        };
      }
      return { ok: false, json: async () => ({}) };
    });
    const { loadEvent } = await import("./event");
    const info = await loadEvent("icedogs", "abc12", "0");
    expect(info?.limit).toBe(19);
  });

  it("uses the seated default order cap when the event has no global limit", async () => {
    vi.mocked(fetch).mockImplementation(async (url: string) => {
      if (url.includes("/events/offers")) {
        return {
          ok: true,
          json: async () => ({
            offers: [
              {
                uuid: "off-open",
                name: "Standard",
                isLocked: false,
                prices: [25],
              },
            ],
          }),
        };
      }
      if (url.includes("/events/icedogs/abc12")) {
        return {
          ok: true,
          json: async () => ({
            event: {
              ...eventPayload.event,
              ticketLimit: false,
              globalTicketLimit: undefined,
            },
          }),
        };
      }
      return { ok: false, json: async () => ({}) };
    });
    const { loadEvent } = await import("./event");
    const { DEFAULT_SEATED_TICKET_LIMIT } = await import(
      "@/lib/ticketQuantityLimits"
    );
    const info = await loadEvent("icedogs", "abc12", "0");
    expect(info?.limit).toBe(DEFAULT_SEATED_TICKET_LIMIT);
  });
});