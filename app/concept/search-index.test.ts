import { describe, expect, it } from "vitest";
import { searchHits } from "./search-index";

describe("search-index demo hits", () => {
  it("marks sold-out GA and seated demo events for search status chips", () => {
    const desert = searchHits("desert sessions", "", 10).events.find((e) => /desert sessions/i.test(e.title));
    expect(desert).toMatchObject({ status: "Sold out", soldOut: true });
    expect(desert?.href).toBe("");
  });
});