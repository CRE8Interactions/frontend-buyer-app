import { afterEach, describe, expect, it } from "vitest";
import type { TicketGroup } from "@/stores/filtersStore";
import {
  getAccessCodeTokens,
  hydrateTicketingFromSearch,
  offerNamesFromSearchParams,
  resetSeasonInventoryForTests,
  seedSeasonInventoryForTests,
} from "./SeasonSeatmap";

const falconsGroup = (): TicketGroup =>
  ({
    id: "g-falcons",
    GA: false,
    seatIds: ["s1"],
    price: 31.68,
    sectionId: "club-d",
    sectionName: "Club D",
    rowName: "C",
    seatNumber: 9,
    offer: {
      id: 2225,
      name: "St. Catharines Jr. Falcons U14 AA",
      accessCode: "FALCONSU14",
      unlocked: false,
    },
  }) as TicketGroup;

describe("tickets page offer URL bootstrap", () => {
  afterEach(() => {
    resetSeasonInventoryForTests();
  });

  it("resolves offer names from ?offers= ids in cached inventory", () => {
    seedSeasonInventoryForTests([falconsGroup()]);
    const names = offerNamesFromSearchParams(
      new URLSearchParams("offers=2225"),
    );
    expect(names).toEqual(["St. Catharines Jr. Falcons U14 AA"]);
  });

  it("resolves offer names from access_code tokens when offers param is absent", () => {
    seedSeasonInventoryForTests([falconsGroup()]);
    const names = offerNamesFromSearchParams(
      new URLSearchParams("access_code=2225:FALCONSU14"),
    );
    expect(names).toEqual(["St. Catharines Jr. Falcons U14 AA"]);
  });

  it("returns no names when the URL references an unknown offer id", () => {
    seedSeasonInventoryForTests([falconsGroup()]);
    expect(
      offerNamesFromSearchParams(new URLSearchParams("offers=9999")),
    ).toEqual([]);
  });

  it("hydrates access tokens from the URL before inventory fetch", () => {
    resetSeasonInventoryForTests();
    hydrateTicketingFromSearch(
      new URLSearchParams("access_code=2225:FALCONSU14"),
    );
    expect(getAccessCodeTokens()).toEqual(["2225:FALCONSU14"]);
  });
});