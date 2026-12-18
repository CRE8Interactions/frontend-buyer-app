import { describe, expect, it } from "vitest";
import { searchHits } from "./search-index";

describe("search-index demo hits", () => {
  it("marks sold-out GA and seated demo events for search status chips", () => {
    const desert = searchHits("desert sessions", "", 10).events.find((e) => /desert sessions/i.test(e.title));
    expect(desert).toMatchObject({ status: "Sold out", soldOut: true });
    expect(desert?.href).toBe("");
  });

  it("finds on-sale events by opponent words in any order", () => {
    const hits = searchHits("colts icedogs", "", 10);
    expect(hits.events.some((e) => /barrie colts/i.test(e.title))).toBe(true);
  });

  it("returns no buy link for sold-out events in results", () => {
    const hits = searchHits("desert sessions", "", 10);
    const row = hits.events.find((e) => /desert sessions/i.test(e.title));
    expect(row?.soldOut).toBe(true);
    expect(row?.href).toBe("");
  });

  it("filters events by sport chip without hiding teams and venues", () => {
    const hockey = searchHits("", "Hockey", 20);
    expect(hockey.events.every((e) => e.tag === "Hockey")).toBe(true);
    expect(hockey.teams.length).toBeGreaterThan(0);
    expect(hockey.venues.length).toBeGreaterThan(0);
  });
});