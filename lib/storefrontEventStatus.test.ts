import { describe, expect, it, vi } from "vitest";
import { mapStorefrontEventAvailability, storefrontEventStatusLabel } from "./storefrontEventStatus";

describe("storefrontEventStatus", () => {
  it("maps sold out inventory to Sold out, not Few left", () => {
    expect(storefrontEventStatusLabel({ soldOut: true, status: "on_sale" })).toBe("Sold out");
    expect(mapStorefrontEventAvailability({ soldOut: true, status: "on_sale" })).toMatchObject({
      status: "Sold out",
      soldOut: true,
    });
  });

  it("maps future general on-sale to Presale, not stale presale status alone", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-01T12:00:00Z"));
    expect(
      storefrontEventStatusLabel({
        status: "presale",
        generalOnsale: "2026-03-15T19:00:00-05:00",
        venue: { timezone: "America/New_York" },
      }),
    ).toBe("Presale");
    expect(storefrontEventStatusLabel({ status: "presale" })).toBe("On sale");
    expect(
      storefrontEventStatusLabel({
        status: "published",
        generalOnsale: "2026-03-15T19:00:00-05:00",
        venue: { timezone: "America/New_York" },
      }),
    ).toBe("Presale");
    expect(storefrontEventStatusLabel({ status: "published" })).toBe("On sale");
    vi.useRealTimers();
  });

  it("keeps few_left as Few left", () => {
    expect(storefrontEventStatusLabel({ status: "few_left" })).toBe("Few left");
  });
});