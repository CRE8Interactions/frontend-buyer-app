import { afterEach, describe, expect, it } from "vitest";
import type { TicketGroup } from "@/stores/filtersStore";
import {
  getAccessCodeTokens,
  hydrateTicketingFromSearch,
  mergeOfferSelection,
  offerIdsForNames,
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

describe("mergeOfferSelection", () => {
  it("adds unlocked ticket types without removing chips already picked", () => {
    expect(
      mergeOfferSelection(["Standard"], ["St. Catharines Jr. Falcons U14 AA"]),
    ).toEqual(["Standard", "St. Catharines Jr. Falcons U14 AA"]);
    expect(
      mergeOfferSelection(
        ["Standard", "St. Catharines Jr. Falcons U14 AA"],
        ["St. Catharines Jr. Falcons U14 AA"],
      ),
    ).toEqual(["Standard", "St. Catharines Jr. Falcons U14 AA"]);
  });
});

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

  it("resolves several offer ids in chip-pick order, including locked rows", () => {
    const standard = {
      id: "g-standard",
      GA: false,
      seatIds: ["s0"],
      price: 21.39,
      sectionId: "sec-111",
      offer: { id: 111, name: "Standard" },
    } as TicketGroup;
    seedSeasonInventoryForTests([standard, falconsGroup()]);
    const falconsName = "St. Catharines Jr. Falcons U14 AA";
    expect(offerIdsForNames(["Standard", falconsName])).toEqual([111, 2225]);
    expect(
      offerNamesFromSearchParams(new URLSearchParams("offers=111,2225")),
    ).toEqual(["Standard", falconsName]);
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

  it("hydrates every access_code token from the URL on reload", () => {
    resetSeasonInventoryForTests();
    hydrateTicketingFromSearch(
      new URLSearchParams(
        "offers=111,2225&access_code=2225%3AFALCONSU14%2C3333%3ACANUCKS7",
      ),
    );
    expect(getAccessCodeTokens()).toEqual([
      "2225:FALCONSU14",
      "3333:CANUCKS7",
    ]);
    const standard = {
      id: "g-standard",
      GA: false,
      seatIds: ["s0"],
      price: 21.39,
      sectionId: "sec-111",
      offer: { id: 111, name: "Standard" },
    } as TicketGroup;
    seedSeasonInventoryForTests([standard, falconsGroup()]);
    expect(
      offerNamesFromSearchParams(
        new URLSearchParams("offers=111,2225&access_code=2225:FALCONSU14"),
      ),
    ).toEqual(["Standard", "St. Catharines Jr. Falcons U14 AA"]);
  });

  it("hydrates access tokens from the URL before inventory fetch", () => {
    resetSeasonInventoryForTests();
    hydrateTicketingFromSearch(
      new URLSearchParams("access_code=2225:FALCONSU14"),
    );
    expect(getAccessCodeTokens()).toEqual(["2225:FALCONSU14"]);
  });
});