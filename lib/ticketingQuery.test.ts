import { describe, expect, it } from "vitest";
import {
  accessCodesFromTokens,
  hasListingQueryFilters,
  listingFiltersFromSearch,
  listingSearchMatchesFilters,
  offerIdFromAccessToken,
  parseTicketingSearchParams,
  ticketingFiltersFetchKey,
  ticketingSearchFromFilters,
  ticketingSearchHref,
} from "./ticketingQuery";

describe("parseTicketingSearchParams", () => {
  it("reads quantity, sort, accessibility, offers, and access_code tokens", () => {
    const p = new URLSearchParams(
      "quantity=4&sort=bestseat&accessible=true&offers=2225,99&access_code=2225%3AFALCONSU14",
    );
    expect(parseTicketingSearchParams(p)).toEqual({
      quantity: 4,
      sort: "bestseat",
      accessible: true,
      offerIds: ["2225", "99"],
      accessCodeTokens: ["2225:FALCONSU14"],
    });
  });

  it("ignores invalid quantity and unknown sort values", () => {
    const p = new URLSearchParams("quantity=0&sort=match");
    expect(parseTicketingSearchParams(p)).toEqual({
      offerIds: [],
      accessCodeTokens: [],
    });
  });
});

describe("ticketingSearchHref", () => {
  it("writes only shopper choices into the query string", () => {
    const href = ticketingSearchHref(
      "/e/icedogs/abc/tickets",
      {
        quantity: 4,
        accessible: false,
        sort: "price",
        offerIds: ["2225"],
        accessCodes: ["FALCONSU14"],
        defaultQuantity: 2,
      },
      ["2225:FALCONSU14"],
    );
    expect(href).toContain("quantity=4");
    expect(href).toContain("offers=2225");
    expect(href).toContain("access_code=2225%3AFALCONSU14");
  });

  it("omits default quantity and default sort from the URL", () => {
    const href = ticketingSearchHref(
      "/e/icedogs/abc/tickets",
      {
        quantity: 2,
        accessible: false,
        sort: "price",
        offerIds: [],
        accessCodes: [],
        defaultQuantity: 2,
      },
      [],
    );
    expect(href).toBe("/e/icedogs/abc/tickets");
  });
});

describe("listingSearchMatchesFilters", () => {
  it("returns true when the bar already matches filters and tokens", () => {
    const filters = listingFiltersFromSearch(
      new URLSearchParams("quantity=3&offers=1&access_code=1%3ACODE"),
    );
    const current = new URLSearchParams("access_code=1:CODE&offers=1&quantity=3");
    expect(
      listingSearchMatchesFilters(filters, ["1:CODE"], current),
    ).toBe(true);
  });

  it("returns false when offer selection drifted", () => {
    const filters = listingFiltersFromSearch(new URLSearchParams("offers=2"));
    expect(
      listingSearchMatchesFilters(filters, [], new URLSearchParams("offers=1")),
    ).toBe(false);
  });
});

describe("access code token helpers", () => {
  it("splits offer id and code from tokens", () => {
    expect(offerIdFromAccessToken("2225:FALCONSU14")).toBe("2225");
    expect(accessCodesFromTokens(["2225:FALCONSU14", "PLAIN"])).toEqual([
      "FALCONSU14",
      "PLAIN",
    ]);
  });

  it("builds a stable inventory fetch key from filters and tokens", () => {
    const keyA = ticketingFiltersFetchKey(
      {
        quantity: 0,
        accessible: false,
        sort: "price",
        offerIds: [2, 1],
        accessCodes: [],
      },
      ["b:1", "a:2"],
    );
    const keyB = ticketingFiltersFetchKey(
      {
        quantity: 0,
        accessible: false,
        sort: "price",
        offerIds: [1, 2],
        accessCodes: [],
      },
      ["a:2", "b:1"],
    );
    expect(keyA).toBe(keyB);
  });
});

describe("hasListingQueryFilters", () => {
  it("detects when the URL carries listing state", () => {
    expect(hasListingQueryFilters(new URLSearchParams("quantity=2"))).toBe(true);
    expect(hasListingQueryFilters(new URLSearchParams())).toBe(false);
  });
});

describe("ticketingSearchFromFilters", () => {
  it("serializes accessibility without echoing raw accessCodes array", () => {
    const params = ticketingSearchFromFilters(
      {
        quantity: 0,
        accessible: true,
        sort: "price",
        offerIds: [],
        accessCodes: ["ignored"],
      },
      ["9:SECRET"],
    );
    expect(params.get("accessible")).toBe("true");
    expect(params.get("access_code")).toBe("9:SECRET");
  });
});