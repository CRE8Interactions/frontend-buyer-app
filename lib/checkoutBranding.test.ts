import { describe, expect, it } from "vitest";
import { checkoutAccentColor } from "@/lib/checkoutBranding";

describe("checkoutAccentColor", () => {
  it("prefers cart org over session cache", () => {
    expect(
      checkoutAccentColor(
        [{ branding: { primaryColor: "#111111" } }],
        { slug: "x", name: "X", primaryColor: "#c8102e", logoSrc: null },
      ),
    ).toBe("#111111");
  });

  it("falls back to session cache when cart omits branding", () => {
    expect(
      checkoutAccentColor([null], {
        slug: "x",
        name: "X",
        primaryColor: "#c8102e",
        logoSrc: null,
      }),
    ).toBe("#c8102e");
  });
});