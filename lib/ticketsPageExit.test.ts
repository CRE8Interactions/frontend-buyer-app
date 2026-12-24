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

  it("uses remembered browse path when referrer is empty (client navigation)", () => {
    const sessionStorage = {
      store: { "bt:shopReturn": "/browse/?q=hockey" } as Record<string, string>,
      getItem(key: string) {
        return this.store[key] ?? null;
      },
      setItem(key: string, value: string) {
        this.store[key] = value;
      },
    };
    vi.stubGlobal("sessionStorage", sessionStorage);
    vi.stubGlobal("document", { referrer: "" } as Document);
    expect(ticketsPageExitPath({ teamSlug: "niagara-icedogs-vs-guelph-storm" })).toBe(
      "/browse/?q=hockey",
    );
  });

  it("falls back to org team slug, not event slug, when nothing else is known", () => {
    vi.stubGlobal("document", { referrer: "" } as Document);
    vi.stubGlobal("sessionStorage", {
      getItem: () => null,
      setItem: () => {},
    } as unknown as Storage);
    expect(
      ticketsPageExitPath({
        teamSlug: "niagara-icedogs",
        venueSlug: "meridian-centre",
      }),
    ).toBe("/niagara-icedogs/");
  });
});