import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api", () => ({
  getEvents: vi.fn().mockResolvedValue({ data: [] }),
  getOrganizationsOnSale: vi.fn().mockResolvedValue({ data: [] }),
  getVenues: vi.fn().mockResolvedValue({ data: [] }),
  getAllVenues: vi.fn().mockResolvedValue({ data: [] }),
  getOrganizationStorefront: vi.fn(),
}));

import { getOrganizationStorefront, getOrganizationsOnSale } from "@/lib/api";
import { loadBrowse } from "./live";

describe("loadBrowse", () => {
  it("leaves discovery rows without from-prices", async () => {
    const data = await loadBrowse();
    expect(data.events.every((e) => e.p === 0)).toBe(true);
    expect(data.featured.every((f) => f.price === 0)).toBe(true);
  });

  it("maps API soldOut to Sold out, not Resale only", async () => {
    vi.mocked(getOrganizationsOnSale).mockResolvedValue({
      data: [{ name: "Demo Org", slug: "demo-org", upcomingEventsCount: 1 }],
    } as never);
    vi.mocked(getOrganizationStorefront).mockResolvedValue({
      data: {
        events: [
          {
            id: 1,
            uuid: "evt-sold",
            name: "Houston Bulls vs. El Paso Rhinos",
            start: "2027-01-10T00:05:00.000Z",
            soldOut: true,
            status: "on_sale",
            seoUrl: "houston-bulls-vs-el-paso-rhinos",
            venue: { name: "Deep South Ice & Sports Complex", timezone: "America/Chicago" },
          },
        ],
      },
    } as never);
    const data = await loadBrowse();
    const row = data.events.find((e) => e.id === "evt-sold");
    expect(row).toMatchObject({ status: "Sold out", soldOut: true });
    expect(row?.href).toBeUndefined();
    expect(data.featured).toHaveLength(0);
  });

  it("keeps only buyable hero slides (resale when sold out, not presale)", async () => {
    const venue = { name: "Demo Arena", timezone: "America/Chicago" };
    vi.mocked(getOrganizationsOnSale).mockResolvedValue({
      data: [{ name: "Demo Org", slug: "demo-org", upcomingEventsCount: 4 }],
    } as never);
    vi.mocked(getOrganizationStorefront).mockResolvedValue({
      data: {
        organization: { name: "Demo Org", enableResale: false },
        events: [
          {
            id: 1,
            uuid: "evt-sold",
            name: "Sold Out No Resale",
            start: "2027-02-01T01:00:00.000Z",
            soldOut: true,
            status: "on_sale",
            seoUrl: "sold-out",
            venue,
          },
          {
            id: 2,
            uuid: "evt-resale",
            name: "Sold Out With Resale",
            start: "2027-02-02T01:00:00.000Z",
            soldOut: true,
            enableResale: true,
            status: "on_sale",
            seoUrl: "sold-resale",
            venue,
          },
          {
            id: 3,
            uuid: "evt-presale",
            name: "Not On Sale Yet",
            start: "2027-02-03T01:00:00.000Z",
            status: "published",
            generalOnsale: "2099-06-01T18:00:00.000Z",
            seoUrl: "presale",
            venue,
          },
          {
            id: 4,
            uuid: "evt-live",
            name: "On Sale Now",
            start: "2027-02-04T01:00:00.000Z",
            status: "on_sale",
            seoUrl: "live",
            venue,
          },
        ],
      },
    } as never);
    const data = await loadBrowse();
    expect(data.events).toHaveLength(4);
    expect(data.featured.map((f) => f.title).sort()).toEqual(["On Sale Now", "Sold Out With Resale"].sort());
  });

  it("drops events that fail the departed-org filter even if the API still lists them", async () => {
    vi.mocked(getOrganizationsOnSale).mockResolvedValue({
      data: [{ name: "Ogden Raptors", slug: "ogden-raptors", upcomingEventsCount: 1 }],
    } as never);
    vi.mocked(getOrganizationStorefront).mockResolvedValue({
      data: {
        events: [
          {
            id: 9,
            uuid: "evt-gone",
            name: "Ogden Raptors vs. Anyone",
            start: "2027-03-01T01:00:00.000Z",
            status: "on_sale",
            seoUrl: "gone",
            venue: { name: "Arena", timezone: "America/Denver" },
          },
        ],
      },
    } as never);
    const data = await loadBrowse();
    expect(data.events.some((e) => e.id === "evt-gone")).toBe(false);
  });
});