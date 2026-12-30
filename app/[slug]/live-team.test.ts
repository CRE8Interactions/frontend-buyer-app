import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/accent-color", () => ({
  accentColor: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/api", () => ({
  getTicketGroups: vi.fn(),
}));

vi.mock("@/lib/demo/server", () => ({
  demoGet: vi.fn(),
}));

import { getTicketGroups } from "@/lib/api";
import { formatCurrency } from "@/lib/helpers";
import { demoGet } from "@/lib/demo/server";

describe("loadTeam", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_DEMO", "true");
    vi.mocked(getTicketGroups).mockResolvedValue({
      data: { soldout: false, ticketGroups: [{ id: 1 }] },
    } as never);
    vi.mocked(demoGet).mockImplementation(async (p) => {
      if (!/\/organizations\/storefront\//.test(p)) return null;
      return {
        organization: { name: "Demo Org", branding: { primaryColor: "#112233" } },
        venues: [{ name: "Demo Arena", slug: "demo-arena" }],
        events: [
          {
            uuid: "evt-demo-1",
            name: "Demo Org vs Visitor",
            start: "2026-03-01T19:00:00-05:00",
            slug: "demo-org-vs-visitor",
            shortCode: "abc12",
            venue: { name: "Demo Arena", timezone: "America/New_York" },
            attractions: [
              { name: "Demo Org", primary: true, order: 0 },
              { name: "Visitor", primary: false, order: 1 },
            ],
          },
        ],
        flexPacks: [
          {
            uuid: "flex-1",
            name: "Test pack",
            price: 35.53,
            gameTickets: 2,
            description: "None",
          },
        ],
        packages: [],
      } as never;
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
    vi.mocked(getTicketGroups).mockReset();
  });

  it("maps storefront events without from-prices", async () => {
    const { loadTeam } = await import("./live-team");
    const team = await loadTeam("demo-org");
    expect(team?.events).toHaveLength(1);
    expect(team?.events[0].p).toBe(0);
    const paths = vi.mocked(demoGet).mock.calls.map(([path]) => path);
    expect(paths.some((path) => /\/events\/offers/.test(path))).toBe(false);
  });

  it("maps sold-out storefront events without a purchase link", async () => {
    vi.mocked(demoGet).mockImplementation(async (p) => {
      if (!/\/organizations\/storefront\//.test(p)) return null;
      return {
        organization: { name: "Demo Org", branding: { primaryColor: "#112233" } },
        venues: [{ name: "Demo Arena", slug: "demo-arena" }],
        events: [
          {
            uuid: "evt-sold",
            name: "Sold Out Game",
            start: "2026-03-01T19:00:00-05:00",
            soldOut: true,
            status: "on_sale",
            slug: "sold-out-game",
            shortCode: "sold1",
            venue: { name: "Demo Arena", timezone: "America/New_York" },
          },
        ],
        flexPacks: [],
        packages: [],
      } as never;
    });
    const { loadTeam } = await import("./live-team");
    const team = await loadTeam("demo-org");
    expect(team?.events[0]).toMatchObject({ status: "Sold out", soldOut: true, href: "" });
  });

  it("marks GA-only events sold out from ticket-group inventory", async () => {
    vi.mocked(getTicketGroups).mockResolvedValue({
      data: { soldout: true, ticketGroups: [] },
    } as never);
    vi.mocked(demoGet).mockImplementation(async (p) => {
      if (!/\/organizations\/storefront\//.test(p)) return null;
      return {
        organization: { name: "Demo Org", branding: { primaryColor: "#112233" } },
        venues: [{ name: "Demo Arena", slug: "demo-arena" }],
        events: [
          {
            uuid: "evt-ga-sold",
            name: "GA Sold Out",
            start: "2026-03-01T19:00:00-05:00",
            status: "on_sale",
            slug: "ga-sold-out",
            shortCode: "ga001",
            seatmap: { ga_only: true },
            venue: { name: "Demo Arena", timezone: "America/New_York" },
          },
        ],
        flexPacks: [],
        packages: [],
      } as never;
    });
    const { loadTeam } = await import("./live-team");
    const team = await loadTeam("demo-org");
    expect(team?.events[0]).toMatchObject({ status: "Sold out", soldOut: true, href: "" });
    expect(getTicketGroups).toHaveBeenCalled();
  });

  it("maps presale events and future on-sale badges", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-01T12:00:00Z"));
    vi.mocked(demoGet).mockImplementation(async (p) => {
      if (!/\/organizations\/storefront\//.test(p)) return null;
      return {
        organization: { name: "Demo Org", branding: { primaryColor: "#112233" } },
        venues: [{ name: "Demo Arena", slug: "demo-arena" }],
        events: [
          {
            uuid: "evt-presale",
            name: "Presale Game",
            start: "2026-04-01T19:00:00-04:00",
            status: "published",
            generalOnsale: "2026-03-20T19:00:00-04:00",
            slug: "presale-game",
            shortCode: "pre1",
            venue: { name: "Demo Arena", timezone: "America/New_York" },
          },
          {
            uuid: "evt-soon",
            name: "Future Onsale",
            start: "2026-04-01T19:00:00-04:00",
            status: "on_sale",
            generalOnsale: "2026-03-15T19:00:00-05:00",
            slug: "future-onsale",
            shortCode: "fut1",
            venue: { name: "Demo Arena", timezone: "America/New_York" },
          },
        ],
        flexPacks: [],
        packages: [],
      } as never;
    });
    const { loadTeam } = await import("./live-team");
    const team = await loadTeam("demo-org");
    expect(team?.events[0].status).toBe("Presale");
    expect(team?.events[1].onSaleLabel).toMatch(/^On sale /);
    vi.useRealTimers();
  });

  it("maps flex pack display prices like the legacy fan app", async () => {
    const { loadTeam } = await import("./live-team");
    const team = await loadTeam("demo-org");
    expect(team?.flex).toHaveLength(1);
    expect(team?.flex[0].price).toBe(formatCurrency(35.53));
    expect(team?.flex[0].each).toBe(17.77);
  });

  it("maps storefront packages into season passes", async () => {
    vi.mocked(demoGet).mockImplementation(async (p) => {
      if (!/\/organizations\/storefront\//.test(p)) return null;
      return {
        organization: { name: "Demo Org", branding: { primaryColor: "#112233" } },
        venues: [{ name: "Demo Arena", slug: "demo-arena" }],
        events: [],
        flexPacks: [],
        packages: [
          {
            uuid: "pkg-demo",
            name: "Demo season package",
            price: 250,
            category: { name: "Hockey" },
            start: "2026-10-01T19:00:00-04:00",
            end: "2027-03-01T19:00:00-05:00",
            venue: { name: "Demo Arena", timezone: "America/New_York" },
          },
        ],
      } as never;
    });
    const { loadTeam } = await import("./live-team");
    const team = await loadTeam("demo-org");
    expect(team?.passes).toHaveLength(1);
    expect(team?.passes[0]).toMatchObject({
      href: "/demo-org/package/pkg-demo/",
      title: "Demo season package",
      kicker: "Hockey",
    });
  });

  it("loads online access passes from the venue endpoint (legacy fan path)", async () => {
    vi.mocked(demoGet).mockImplementation(async (p) => {
      if (/\/organizations\/storefront\//.test(p)) {
        return {
          organization: { name: "Demo Org", branding: { primaryColor: "#112233" } },
          venues: [{ name: "Demo Arena", slug: "demo-arena", uuid: "venue-demo-uuid" }],
          events: [],
          flexPacks: [],
          packages: [],
        } as never;
      }
      if (/\/access-pass-templates\/get-venue-access-passes/.test(p)) {
        return [
          {
            uuid: "ap-demo",
            name: "All-access",
            price: 99,
            venue: { name: "Demo Arena" },
          },
        ] as never;
      }
      return null;
    });
    const { loadTeam } = await import("./live-team");
    const team = await loadTeam("demo-org");
    expect(team?.passes).toHaveLength(1);
    expect(team?.passes[0]).toMatchObject({
      href: "/demo-org/access-pass/ap-demo/",
      kicker: "Access pass",
      venues: ["Demo Arena"],
    });
  });

  it("includes tax and fees in flex display when storefront sends org pricing", async () => {
    vi.mocked(demoGet).mockImplementation(async (p) => {
      if (!/\/organizations\/storefront\//.test(p)) return null;
      return {
        organization: { name: "Demo Org", branding: { primaryColor: "#112233" } },
        venues: [],
        events: [],
        flexPacks: [
          {
            uuid: "flex-tax",
            name: "Taxed pack",
            price: 30,
            gameTickets: 2,
            organization: {
              isTaxable: true,
              taxRate: { estimatedCombinedRate: 0.07 },
              fee_structure: { stripeCharge: "0.30", stripeServicePecentage: "0.029" },
            },
          },
        ],
        packages: [],
      } as never;
    });
    const { loadTeam } = await import("./live-team");
    const { flexPackDisplayPrice } = await import("@/lib/flexPackPrice");
    const team = await loadTeam("demo-tax-org");
    const display = flexPackDisplayPrice({
      price: 30,
      gameTickets: 2,
      organization: {
        isTaxable: true,
        taxRate: { estimatedCombinedRate: 0.07 },
        fee_structure: { stripeCharge: "0.30", stripeServicePecentage: "0.029" },
      },
    });
    expect(team?.flex[0].price).toBe(formatCurrency(display));
    expect(team?.flex[0].each).toBe(Math.round((display / 2) * 100) / 100);
  });
});

describe("loadVenue", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_DEMO", "true");
    vi.mocked(getTicketGroups).mockResolvedValue({
      data: { soldout: false, ticketGroups: [{ id: 1 }] },
    } as never);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("loads org access passes for the venue uuid (legacy venue Packages tab)", async () => {
    vi.mocked(demoGet).mockImplementation(async (p) => {
      if (/\/venues\/find-on-sale/.test(p)) {
        return [
          {
            name: "Pan American Center",
            slug: "pan-american-center",
            uuid: "pan-am-uuid",
            allEvents: [{ organization: { slug: "nm-state" } }],
          },
        ] as never;
      }
      if (/\/organizations\/storefront\/nm-state/.test(p)) {
        return {
          organization: { name: "NM State Athletics", branding: { primaryColor: "#8c0b42" } },
          venues: [
            {
              name: "Pan American Center",
              slug: "pan-american-center",
              uuid: "pan-am-uuid",
            },
          ],
          events: [
            {
              uuid: "evt-1",
              name: "Aggies vs UTEP",
              start: "2026-11-12T18:00:00-07:00",
              venue: { name: "Pan American Center" },
            },
          ],
          flexPacks: [],
          packages: [],
        } as never;
      }
      if (/\/access-pass-templates\/get-venue-access-passes/.test(p)) {
        return [
          {
            uuid: "aggie-pass",
            name: "Aggie Country Pass",
            price: 150,
            venue: { name: "NMSU Soccer Field", slug: "nmsu-soccer-field" },
            events: [{}, {}],
          },
        ] as never;
      }
      return null;
    });
    const { loadVenue } = await import("./live-team");
    const v = await loadVenue("pan-american-center");
    expect(v?.team.passes).toHaveLength(1);
    expect(v?.team.passes[0]).toMatchObject({
      kicker: "Access pass",
      title: "Aggie Country Pass",
      venues: ["NMSU Soccer Field"],
    });
  });
});