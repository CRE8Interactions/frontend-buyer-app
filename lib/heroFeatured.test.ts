import { describe, expect, it, vi } from "vitest";
import { isHeroSlideEligible, isHeroSlideEligibleRow, isStorefrontResaleEnabled } from "@/lib/heroFeatured";

describe("heroFeatured", () => {
  it("excludes not-yet-on-sale events from hero slides", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-01T12:00:00Z"));
    expect(
      isHeroSlideEligible({
        status: "published",
        generalOnsale: "2026-03-15T19:00:00-05:00",
        venue: { timezone: "America/New_York" },
      }),
    ).toBe(false);
    vi.useRealTimers();
  });

  it("excludes sold-out events when resale is off", () => {
    expect(isHeroSlideEligible({ soldOut: true, enableResale: false })).toBe(false);
    expect(isHeroSlideEligible({ soldOut: true, organization: { enableResale: true } })).toBe(true);
  });

  it("includes on-sale events", () => {
    expect(isHeroSlideEligible({ status: "on_sale", soldOut: false })).toBe(true);
  });

  it("maps resale and row helpers", () => {
    expect(isStorefrontResaleEnabled({ enableResale: true })).toBe(true);
    expect(isHeroSlideEligibleRow({ status: "Presale" })).toBe(false);
    expect(isHeroSlideEligibleRow({ soldOut: true, resaleEnabled: false })).toBe(false);
    expect(isHeroSlideEligibleRow({ soldOut: true, resaleEnabled: true })).toBe(true);
    expect(
      isHeroSlideEligibleRow({
        status: "Sold out",
        soldOut: false,
        resaleEnabled: false,
      }),
    ).toBe(false);
    expect(
      isHeroSlideEligibleRow({
        status: "On sale",
        onSaleLabel: "On sale Friday · 10 AM",
      }),
    ).toBe(false);
  });
});