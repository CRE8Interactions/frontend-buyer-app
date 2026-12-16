import { describe, expect, it } from "vitest";
import { teamEventScheduleInert, teamEventSoon, teamEventStubStatusLabel } from "@/lib/teamEventSchedule";

describe("teamEventSchedule", () => {
  it("treats presale and on-sale labels as not on sale yet", () => {
    expect(teamEventSoon({ status: "Presale", soldOut: false })).toBe(true);
    expect(teamEventSoon({ status: "On sale", soldOut: false, onSaleLabel: "On sale tomorrow · 10 AM" })).toBe(true);
    expect(teamEventSoon({ status: "On sale", soldOut: false })).toBe(false);
  });

  it("marks sold-out and not-on-sale rows inert for schedule UI", () => {
    expect(teamEventScheduleInert({ soldOut: true, status: "Sold out" })).toBe(true);
    expect(teamEventScheduleInert({ status: "Presale", soldOut: false })).toBe(true);
    expect(teamEventScheduleInert({ status: "On sale", soldOut: false })).toBe(false);
  });

  it("stub labels for disabled ticket-row buttons", () => {
    expect(teamEventStubStatusLabel({ soldOut: true, status: "Sold out" })).toBe("Sold out");
    expect(teamEventStubStatusLabel({ status: "Presale", soldOut: false })).toBe("Not on sale yet");
    expect(teamEventStubStatusLabel({ status: "On sale", soldOut: false })).toBe(null);
  });
});