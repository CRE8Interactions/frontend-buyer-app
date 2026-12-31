import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/warmLiveCheckout", () => ({
  warmLiveCheckout: vi.fn(),
}));

import { warmLiveCheckout } from "@/lib/warmLiveCheckout";
import { checkoutCartPath, navigateToCheckoutCart } from "./checkoutNavigation";

const mockedWarm = vi.mocked(warmLiveCheckout);

describe("checkoutNavigation", () => {
  beforeEach(() => {
    mockedWarm.mockReset();
    mockedWarm.mockResolvedValue({} as never);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("builds checkout cart URLs", () => {
    expect(checkoutCartPath("cart-9")).toBe("/checkout/?cartId=cart-9");
    expect(checkoutCartPath("a/b")).toBe("/checkout/?cartId=a%2Fb");
  });

  it("warms then client-navigates by default", async () => {
    const push = vi.fn();
    await navigateToCheckoutCart("cart-1", { push });
    expect(mockedWarm).toHaveBeenCalledWith("cart-1");
    expect(push).toHaveBeenCalledWith("/checkout/?cartId=cart-1");
  });

  it("can skip warm", async () => {
    const push = vi.fn();
    await navigateToCheckoutCart("cart-2", { push }, { warm: false });
    expect(mockedWarm).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith("/checkout/?cartId=cart-2");
  });

  it("still navigates when warm fails", async () => {
    mockedWarm.mockRejectedValue(new Error("offline"));
    const push = vi.fn();
    await navigateToCheckoutCart("cart-3", { push });
    expect(push).toHaveBeenCalledWith("/checkout/?cartId=cart-3");
  });
});