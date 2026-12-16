import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api", () => ({
  getTicketGroups: vi.fn(),
}));

import { getTicketGroups } from "@/lib/api";
import { isEventSoldOut, isGaOnlyEvent, isNotYetOnSale, onSaleBadgeLabel, withGaInventorySoldOut } from "./eventSoldOut";

describe("eventSoldOut", () => {
  it("treats soldOut on the record as sold out even when status is on_sale", () => {
    expect(isEventSoldOut({ status: "on_sale", soldOut: true })).toBe(true);
  });

  it("treats soldout status as sold out", () => {
    expect(isEventSoldOut({ status: "sold_out" })).toBe(true);
  });

  it("uses general on-sale date, not API status, for not-yet-on-sale", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-01T12:00:00Z"));
    expect(
      isNotYetOnSale({
        status: "presale",
        generalOnsale: "2026-03-15T19:00:00-05:00",
        venue: { timezone: "America/New_York" },
      }),
    ).toBe(true);
    expect(
      isNotYetOnSale({
        status: "presale",
        generalOnsale: "2020-01-01T12:00:00Z",
        venue: { timezone: "America/New_York" },
      }),
    ).toBe(false);
    expect(
      isNotYetOnSale({
        status: "on_sale",
        generalOnsale: "2026-03-15T19:00:00-05:00",
        venue: { timezone: "America/New_York" },
      }),
    ).toBe(true);
    expect(isNotYetOnSale({ status: "presale" })).toBe(false);
    expect(
      isNotYetOnSale({
        status: "published",
        generalOnsale: "2026-03-15T19:00:00-05:00",
        venue: { timezone: "America/New_York" },
      }),
    ).toBe(true);
    expect(
      isNotYetOnSale({
        status: "published",
        generalOnsale: "2020-01-01T12:00:00Z",
        venue: { timezone: "America/New_York" },
      }),
    ).toBe(false);
    vi.useRealTimers();
  });

  it("respects hideGeneralOnsale for the public on-sale badge", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-01T12:00:00Z"));
    expect(
      onSaleBadgeLabel({
        status: "on_sale",
        generalOnsale: "2026-03-15T19:00:00-05:00",
        hideGeneralOnsale: true,
        venue: { timezone: "America/New_York" },
      }),
    ).toBe("");
    vi.useRealTimers();
  });

  it("returns an on-sale badge when general on-sale is still ahead", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-01T12:00:00Z"));
    const label = onSaleBadgeLabel({
      status: "on_sale",
      generalOnsale: "2026-03-15T19:00:00-05:00",
      venue: { timezone: "America/New_York" },
    });
    expect(label).toMatch(/^On sale /);
    vi.useRealTimers();
  });

  it("omits the on-sale badge when the event is sold out", () => {
    expect(onSaleBadgeLabel({ soldOut: true, generalOnsale: "2099-01-01T12:00:00Z" })).toBe("");
  });

  it("detects GA-only events from the seatmap flag", () => {
    expect(isGaOnlyEvent({ seatmap: { ga_only: true } })).toBe(true);
    expect(isGaOnlyEvent({ seatmap: { ga_only: false } })).toBe(false);
  });

  it("marks GA events sold out when ticket-group inventory is empty", async () => {
    vi.mocked(getTicketGroups).mockResolvedValue({
      data: { soldout: true, ticketGroups: [] },
    } as never);
    const [row] = await withGaInventorySoldOut([
      { uuid: "ga-evt-1", status: "on_sale", seatmap: { ga_only: true }, shortCode: "ga001" },
    ]);
    expect(row).toMatchObject({ soldOut: true });
    expect(getTicketGroups).toHaveBeenCalled();
  });

  it("skips ticket-group calls for seated events", async () => {
    vi.mocked(getTicketGroups).mockClear();
    await withGaInventorySoldOut([{ uuid: "seat-1", status: "on_sale", seatmap: { ga_only: false } }]);
    expect(getTicketGroups).not.toHaveBeenCalled();
  });
});