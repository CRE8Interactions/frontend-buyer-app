import { describe, expect, it } from "vitest";
import {
  isAddonOnlyCheckout,
  promoAppliedDisplayLabel,
  promoSummaryLabel,
  saveCheckoutPromoLabelSnapshot,
  showCheckoutPromoCode,
} from "@/lib/checkoutPromo";

describe("checkoutPromo", () => {
  it("hides promo for package, flex, access pass, and addon-only carts", () => {
    expect(showCheckoutPromoCode({ tickets: [{}] })).toBe(true);
    expect(showCheckoutPromoCode({ package: {} })).toBe(false);
    expect(showCheckoutPromoCode({ flex_pack: {} })).toBe(false);
    expect(showCheckoutPromoCode({ access_pass_template: {} })).toBe(false);
    expect(showCheckoutPromoCode({ addon_total: 12 })).toBe(false);
  });

  it("detects addon-only checkout", () => {
    expect(isAddonOnlyCheckout({ addon_total: 10 })).toBe(true);
    expect(isAddonOnlyCheckout({ tickets: [{}], addon_total: 10 })).toBe(
      false,
    );
  });

  it("formats promo summary labels", () => {
    expect(promoSummaryLabel("  Save10  ")).toBe("Save10");
    expect(promoSummaryLabel()).toBe("Promo");
  });

  it("prefers promo name over code for display", () => {
    expect(promoAppliedDisplayLabel("Save10", "XNID2627")).toBe("Save10");
    expect(promoAppliedDisplayLabel("", "XNID2627")).toBe("XNID2627");
    expect(promoAppliedDisplayLabel(null, null)).toBe("Promo");
  });
});