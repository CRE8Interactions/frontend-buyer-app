import { describe, expect, it } from "vitest";
import {
  mapStorefrontPackages,
  packageDateRange,
  packageListPrice,
} from "./storefrontPackages";

describe("storefrontPackages", () => {
  it("prefers the first pricing tier over the base price", () => {
    expect(
      packageListPrice({ price: 200, pricingTiers: [{ price: 175 }] }),
    ).toBe(175);
  });

  it("formats the legacy date range arrow", () => {
    expect(
      packageDateRange({
        start: "2026-09-05T19:00:00-04:00",
        end: "2026-11-07T19:00:00-05:00",
        venue: { timezone: "America/New_York" },
      }),
    ).toMatch(/Sep 5.*Nov 7, 2026/);
  });

  it("maps storefront packages into season passes", () => {
    const passes = mapStorefrontPackages("icedogs", [
      {
        uuid: "pkg-1",
        name: "Season seats",
        price: 400,
        category: { name: "Hockey" },
        start: "2026-10-01T19:00:00-04:00",
        end: "2027-04-01T19:00:00-04:00",
        venue: { name: "WFCU Centre", timezone: "America/Toronto" },
      },
      { name: "No id", price: 99 },
    ]);

    expect(passes).toHaveLength(1);
    expect(passes[0]).toMatchObject({
      title: "Season seats",
      href: "/icedogs/package/pkg-1/",
      kicker: "Hockey",
      sport: "Hockey",
      venues: ["WFCU Centre"],
      price: "$400.00",
    });
  });

  it("carries Strapi venue slug from the package venue relation", () => {
    const passes = mapStorefrontPackages("rec", [
      {
        uuid: "pkg-rec",
        name: "Rec season",
        price: 100,
        venue: {
          name: "MidAmerican Energy Company RecPlex",
          slug: "midamerican-energy-company-recplex",
        },
      },
    ]);
    expect(passes[0]).toMatchObject({
      venues: ["MidAmerican Energy Company RecPlex"],
      venueSlugs: ["midamerican-energy-company-recplex"],
    });
  });

  it("lists packages without a price as em dash", () => {
    const passes = mapStorefrontPackages("icedogs", [
      { uuid: "pkg-free", name: "TBD pricing" },
    ]);
    expect(passes[0]?.price).toBe("—");
  });

  it("drops storefront packages that have no uuid", () => {
    const passes = mapStorefrontPackages("icedogs", [
      { uuid: "pkg-1", name: "Listed", price: 100 },
      { name: "Invisible", price: 50 },
    ]);
    expect(passes).toHaveLength(1);
    expect(passes[0]?.title).toBe("Listed");
  });
});