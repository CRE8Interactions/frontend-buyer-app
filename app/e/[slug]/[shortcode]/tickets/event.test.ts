import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function fetchUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function mockFetchJson(body: unknown, ok = true): Response {
  return {
    ok,
    json: async () => body,
  } as Response;
}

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
    id: 1044,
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
      vi.fn(async (input: RequestInfo | URL) => {
        const url = fetchUrl(input);
        if (url.includes("/events/offers")) {
          return mockFetchJson({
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
          });
        }
        if (url.includes("/events/icedogs/abc12")) {
          return mockFetchJson(eventPayload);
        }
        return mockFetchJson({}, false);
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
    expect(info?.id).toBe(1044);
    expect(info?.name).toBe("Home vs Away");
    expect(info?.limit).toBe(8);
    expect(info?.prices).toEqual([25, 30]);
    expect(info?.lockedOffers).toBe(1);
    expect(info?.offers?.map((o) => o.name)).toEqual(["Standard", "Club Presale"]);
    expect(info?.gaOnly).toBe(false);
  });

  it("maps organization uuid for checkout branding and warm-up", async () => {
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL) => {
      const url = fetchUrl(input);
      if (url.includes("/events/offers")) {
        return mockFetchJson({
          offers: [
            {
              uuid: "off-open",
              name: "Standard",
              isLocked: false,
              prices: [25],
            },
          ],
        });
      }
      if (url.includes("/events/icedogs/abc12")) {
        return mockFetchJson({
          event: {
            ...eventPayload.event,
            organization: {
              ...eventPayload.event.organization,
              uuid: "org-from-nested",
            },
            organizationUUID: "org-from-field",
          },
        });
      }
      return mockFetchJson({}, false);
    });
    const { loadEvent } = await import("./event");
    const info = await loadEvent("icedogs", "abc12", "0");
    expect(info?.org.uuid).toBe("org-from-nested");
  });

  it("falls back to organizationUUID when organization.uuid is missing", async () => {
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL) => {
      const url = fetchUrl(input);
      if (url.includes("/events/offers")) {
        return mockFetchJson({
          offers: [
            {
              uuid: "off-open",
              name: "Standard",
              isLocked: false,
              prices: [25],
            },
          ],
        });
      }
      if (url.includes("/events/icedogs/abc12")) {
        return mockFetchJson({
          event: {
            ...eventPayload.event,
            organization: {
              name: eventPayload.event.organization.name,
              slug: eventPayload.event.organization.slug,
              branding: eventPayload.event.organization.branding,
            },
            organizationUUID: "org-top-level",
          },
        });
      }
      return mockFetchJson({}, false);
    });
    const { loadEvent } = await import("./event");
    const info = await loadEvent("icedogs", "abc12", "0");
    expect(info?.org.uuid).toBe("org-top-level");
  });

  it("maps the admin global ticket limit onto the tickets page cap", async () => {
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL) => {
      const url = fetchUrl(input);
      if (url.includes("/events/offers")) {
        return mockFetchJson({
          offers: [
            {
              uuid: "off-open",
              name: "Standard",
              isLocked: false,
              prices: [25],
            },
          ],
        });
      }
      if (url.includes("/events/icedogs/abc12")) {
        return mockFetchJson({
          event: {
            ...eventPayload.event,
            ticketLimit: true,
            globalTicketLimit: 19,
          },
        });
      }
      return mockFetchJson({}, false);
    });
    const { loadEvent } = await import("./event");
    const info = await loadEvent("icedogs", "abc12", "0");
    expect(info?.limit).toBe(19);
  });

  it("uses the seated default order cap when the event has no global limit", async () => {
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL) => {
      const url = fetchUrl(input);
      if (url.includes("/events/offers")) {
        return mockFetchJson({
          offers: [
            {
              uuid: "off-open",
              name: "Standard",
              isLocked: false,
              prices: [25],
            },
          ],
        });
      }
      if (url.includes("/events/icedogs/abc12")) {
        return mockFetchJson({
          event: {
            ...eventPayload.event,
            ticketLimit: false,
            globalTicketLimit: undefined,
          },
        });
      }
      return mockFetchJson({}, false);
    });
    const { loadEvent } = await import("./event");
    const { DEFAULT_SEATED_TICKET_LIMIT } = await import(
      "@/lib/ticketQuantityLimits"
    );
    const info = await loadEvent("icedogs", "abc12", "0");
    expect(info?.limit).toBe(DEFAULT_SEATED_TICKET_LIMIT);
  });
});