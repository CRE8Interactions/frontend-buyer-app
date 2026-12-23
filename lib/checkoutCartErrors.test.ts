import { describe, expect, it } from "vitest";
import { isCartExpiredResponse, isCartGoneResponse } from "@/lib/helpers";

describe("checkout cart HTTP errors", () => {
  it("treats 410 as expired", () => {
    expect(isCartExpiredResponse({ response: { status: 410 } })).toBe(true);
    expect(isCartExpiredResponse({ response: { status: 404 } })).toBe(false);
  });

  it("treats 404 and 410 as gone for checkout reload", () => {
    expect(isCartGoneResponse({ response: { status: 404 } })).toBe(true);
    expect(isCartGoneResponse({ response: { status: 410 } })).toBe(true);
    expect(isCartGoneResponse({ response: { status: 500 } })).toBe(false);
    expect(isCartGoneResponse(new Error("offline"))).toBe(false);
  });
});