import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ticketsPageExitPath } from "@/lib/ticketsPageExit";

describe("ticketsPageExitPath", () => {
  beforeEach(() => {
    vi.stubGlobal("window", {
      location: { origin: "https://block.test" },
    } as Window & typeof globalThis);
    vi.stubGlobal("document", { referrer: "" } as Document);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defaults to team then venue then browse", () => {
    vi.stubGlobal("document", { referrer: "" } as Document);
    expect(
      ticketsPageExitPath({ teamSlug: "niagara-icedogs", venueSlug: "meridian" }),
    ).toBe("/niagara-icedogs/");
    expect(ticketsPageExitPath({ venueSlug: "meridian" })).toBe("/venue/meridian/");
    expect(ticketsPageExitPath({})).toBe("/browse/");
  });

  it("ignores login and checkout referrers", () => {
    vi.stubGlobal("document", {
      referrer: "https://block.test/login/?from=%2Fcheckout%2F",
    } as Document);
    expect(ticketsPageExitPath({ teamSlug: "niagara-icedogs" })).toBe(
      "/niagara-icedogs/",
    );
  });

  it("uses browse referrer when present", () => {
    vi.stubGlobal("document", {
      referrer: "https://block.test/browse/?q=hockey",
    } as Document);
    expect(ticketsPageExitPath({ teamSlug: "niagara-icedogs" })).toBe("/browse/");
  });

  it("uses venue referrer when present", () => {
    vi.stubGlobal("document", {
      referrer: "https://block.test/venue/meridian-centre",
    } as Document);
    expect(ticketsPageExitPath({ teamSlug: "niagara-icedogs" })).toBe(
      "/venue/meridian-centre/",
    );
  });
});