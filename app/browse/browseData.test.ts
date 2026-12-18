import { describe, expect, it } from "vitest";
import { ALL, hrefFor } from "./data";

describe("browse discovery rows", () => {
  it("routes seated games to the ticket page shortcode path", () => {
    const seated = ALL.find((e) => e.kind === "seated");
    expect(seated).toBeTruthy();
    expect(hrefFor("seated", seated!.slug)).toMatch(/^\/e\/.+\/W50prW0I\/tickets$/);
  });

  it("routes GA-only games to the GA event route", () => {
    expect(hrefFor("ga", "nm-state")).toMatch(/^\/e\/nm-state\//);
    expect(hrefFor("ga", "nm-state")).not.toContain("/tickets");
  });

  it("marks sold-out demo browse rows without implying they are on sale", () => {
    const sold = ALL.find((e) => e.soldOut || e.status === "Sold out");
    expect(sold).toBeTruthy();
    expect(sold?.status).toBe("Sold out");
  });
});