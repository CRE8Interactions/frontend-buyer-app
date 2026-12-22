import { describe, expect, it } from "vitest";
import { listingPrice } from "./money";

describe("listingPrice", () => {
  it("shows $0.00 for zero", () => {
    expect(listingPrice(0)).toBe("$0.00");
  });

  it("formats paid amounts like money", () => {
    expect(listingPrice(2.87)).toBe("$2.87");
  });
});