import { describe, expect, it } from "vitest";
import { productMatchesVenuePage } from "./teams";

describe("productMatchesVenuePage", () => {
  it("matches on Strapi venue.slug from the CMS relation", () => {
    expect(
      productMatchesVenuePage(
        {
          venues: ["MidAmerican Energy Company RecPlex"],
          venueSlugs: ["mid-american-energy-company-rec-plex"],
        },
        "Different display label",
        "midamerican-energy-company-recplex",
      ),
    ).toBe(true);
  });

  it("matches CMS venue name when slug is derived from the same label", () => {
    expect(
      productMatchesVenuePage(
        { venues: ["MidAmerican Energy Company RecPlex"] },
        "Mid-American Energy Company RecPlex",
        "midamerican-energy-company-recplex",
      ),
    ).toBe(true);
  });

  it("treats missing venue scope as good at every venue", () => {
    expect(productMatchesVenuePage({}, "Arena", "arena")).toBe(true);
  });
});