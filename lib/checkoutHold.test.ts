import { describe, expect, it } from "vitest";
import {
  CHECKOUT_HOLD_SECONDS,
  checkoutHoldSeconds,
} from "@/lib/checkoutHold";

describe("checkoutHoldSeconds", () => {
  it("matches CHECKOUT_HOLD_SECONDS", () => {
    expect(checkoutHoldSeconds()).toBe(CHECKOUT_HOLD_SECONDS);
  });
});