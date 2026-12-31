import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SHOP_RETURN_STORAGE_KEY,
  shopExitFromPathname,
  shopReturnStartOverLabel,
  ticketsPageExitPath,
} from "@/lib/ticketsPageExit";

function mockSessionStore(initial: Record<string, string> = {}) {
  const store = { ...initial };
  const sessionStorage = {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = value;
    },
    removeItem: (key: string) => {
      delete store[key];
    },
  };
  vi.stubGlobal("sessionStorage", sessionStorage);
  return store;
}

describe("shopExitFromPathname", () => {
  it("recognizes browse, search, venue, team, and product subpages", () => {
    expect(shopExitFromPathname("/browse/")).toBe("/browse/");
    expect(shopExitFromPathname("/search/")).toBe("/search/");
    expect(shopExitFromPathname("/venue/meridian/")).toBe("/venue/meridian/");
    expect(shopExitFromPathname("/niagara-icedogs/")).toBe("/niagara-icedogs/");
    expect(shopExitFromPathname("/niagara-icedogs/flex-pack/abc/")).toBe(
      "/niagara-icedogs/flex-pack/abc/",
    );
    expect(shopExitFromPathname("/venue/meridian/flex-pack/abc/")).toBe(
      "/venue/meridian/flex-pack/abc/",
    );
    expect(shopExitFromPathname("/e/foo/bar/tickets")).toBeNull();
    expect(shopExitFromPathname("/checkout/")).toBeNull();
  });
});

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
    mockSessionStore();
    expect(
      ticketsPageExitPath({ teamSlug: "niagara-icedogs", venueSlug: "meridian" }),
    ).toBe("/niagara-icedogs/");
    expect(ticketsPageExitPath({ venueSlug: "meridian" })).toBe("/venue/meridian/");
    expect(ticketsPageExitPath({})).toBe("/browse/");
  });

  it("ignores login and checkout referrers", () => {
    mockSessionStore();
    vi.stubGlobal("document", {
      referrer: "https://block.test/login/?from=%2Fcheckout%2F",
    } as Document);
    expect(ticketsPageExitPath({ teamSlug: "niagara-icedogs" })).toBe(
      "/niagara-icedogs/",
    );
  });

  it("uses browse referrer when storage is empty", () => {
    mockSessionStore();
    vi.stubGlobal("document", {
      referrer: "https://block.test/browse/?q=hockey",
    } as Document);
    expect(ticketsPageExitPath({ teamSlug: "niagara-icedogs" })).toBe(
      "/browse/?q=hockey",
    );
  });

  it("uses venue referrer when storage is empty", () => {
    mockSessionStore();
    vi.stubGlobal("document", {
      referrer: "https://block.test/venue/meridian-centre",
    } as Document);
    expect(ticketsPageExitPath({ teamSlug: "niagara-icedogs" })).toBe(
      "/venue/meridian-centre/",
    );
  });

  it("prefers stored browse over stale venue referrer", () => {
    mockSessionStore({ [SHOP_RETURN_STORAGE_KEY]: "/browse/?q=hockey" });
    vi.stubGlobal("document", {
      referrer: "https://block.test/venue/meridian-centre/",
    } as Document);
    expect(ticketsPageExitPath({ teamSlug: "niagara-icedogs-vs-guelph-storm" })).toBe(
      "/browse/?q=hockey",
    );
  });

  it("uses remembered browse path when referrer is empty (client navigation)", () => {
    mockSessionStore({ [SHOP_RETURN_STORAGE_KEY]: "/browse/?q=hockey" });
    vi.stubGlobal("document", { referrer: "" } as Document);
    expect(ticketsPageExitPath({ teamSlug: "niagara-icedogs-vs-guelph-storm" })).toBe(
      "/browse/?q=hockey",
    );
  });

  it("returns team flex-pack subpage from storage", () => {
    mockSessionStore({
      [SHOP_RETURN_STORAGE_KEY]: "/niagara-icedogs/flex-pack/5c956187/",
    });
    expect(ticketsPageExitPath({ teamSlug: "niagara-icedogs" })).toBe(
      "/niagara-icedogs/flex-pack/5c956187/",
    );
  });

  it("returns search with query from storage", () => {
    mockSessionStore({ [SHOP_RETURN_STORAGE_KEY]: "/search/?query=hockey" });
    expect(ticketsPageExitPath({})).toBe("/search/?query=hockey");
  });

  it("falls back to org team slug, not event slug, when nothing else is known", () => {
    mockSessionStore();
    vi.stubGlobal("document", { referrer: "" } as Document);
    expect(
      ticketsPageExitPath({
        teamSlug: "niagara-icedogs",
        venueSlug: "meridian-centre",
      }),
    ).toBe("/niagara-icedogs/");
  });
});

describe("shopReturnStartOverLabel", () => {
  it("matches common shop destinations", () => {
    expect(shopReturnStartOverLabel("/browse/")).toBe("Back to browse");
    expect(shopReturnStartOverLabel("/search/?query=x")).toBe("Back to search");
    expect(shopReturnStartOverLabel("/venue/foo/")).toBe("Back to venue");
    expect(shopReturnStartOverLabel("/niagara-icedogs/")).toBe("Back to team");
  });
});