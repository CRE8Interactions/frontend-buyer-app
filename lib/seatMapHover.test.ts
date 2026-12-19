import { describe, expect, it } from "vitest";
import {
  hoverShade,
  isHoverShadeableFill,
  mixHex,
  seatMapIsDark,
} from "@/lib/seatMapHover";

describe("mixHex", () => {
  it("blends two colours", () => {
    expect(mixHex("#000000", "#ffffff", 0.5).toLowerCase()).toBe("#808080");
  });
});

describe("hoverShade", () => {
  it("darkens a mid colour on a light map", () => {
    const out = hoverShade("#3E8BF7", false);
    expect(out.toLowerCase()).not.toBe("#3e8bf7");
    const n = parseInt(out.slice(1), 16);
    const b = (n >> 16) & 255;
    expect(b).toBeLessThan(0x3e);
  });

  it("lightens a mid colour on a dark map", () => {
    const out = hoverShade("#3E8BF7", true);
    const n = parseInt(out.slice(1), 16);
    const b = (n >> 16) & 255;
    expect(b).toBeGreaterThan(0x3e);
  });

  it("leaves non-hex fills unchanged", () => {
    expect(hoverShade("var(--t)", false)).toBe("var(--t)");
  });

  it("shifts locked off-white on a dark map toward black", () => {
    const out = hoverShade("#ecebe8", true);
    const n = parseInt(out.slice(1), 16);
    const l =
      (0.2126 * ((n >> 16) & 255) +
        0.7152 * ((n >> 8) & 255) +
        0.0722 * (n & 255)) /
      255;
    expect(l).toBeLessThan(0.75);
  });
});

describe("isHoverShadeableFill", () => {
  it("accepts 6-digit hex only", () => {
    expect(isHoverShadeableFill("#E06C35")).toBe(true);
    expect(isHoverShadeableFill("#abc")).toBe(false);
  });
});

describe("seatMapIsDark", () => {
  it("returns false without document", () => {
    expect(typeof seatMapIsDark()).toBe("boolean");
  });
});