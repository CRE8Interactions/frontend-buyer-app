import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rememberCheckoutEventRoute } from "@/lib/orgBrandingCache";
import {
  checkoutExpiredDescription,
  checkoutLeaveDescription,
  checkoutProductPagePath,
  packageSeatmapStorefrontPath,
  rememberCheckoutPackageSeatmapPath,
  rememberCheckoutFlexPackPath,
  rememberCheckoutAccessPassPath,
  checkoutHoldTimerCopy,
  checkoutLoadingLabel,
  checkoutSceneExpiredCopy,
  checkoutSecuringLabel,
  checkoutSecuringLabelPending,
  checkoutStartOverLabel,
  checkoutStartOverPath,
} from "@/lib/checkoutStartOver";

function mockSessionStorage() {
  const store = new Map<string, string>();
  const sessionStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
  vi.stubGlobal("sessionStorage", sessionStorage);
  vi.stubGlobal("window", { sessionStorage } as Window & typeof globalThis);
}

describe("checkoutStartOver", () => {
  beforeEach(() => {
    mockSessionStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the event ticket route from session when cart event is slim", () => {
    rememberCheckoutEventRoute("niagara-game", "Ab12Cd34");
    expect(checkoutStartOverPath({ event: { name: "Game" } })).toBe(
      "/e/niagara-game/Ab12Cd34/tickets",
    );
    expect(checkoutStartOverLabel({ event: { name: "Game" } })).toBe(
      "Choose a ticket again",
    );
    expect(
      checkoutStartOverLabel({
        event: { name: "Game" },
        tickets: [{}, {}],
      }),
    ).toBe("Choose tickets again");
  });

  it("falls back to team storefront then browse for ticket carts", () => {
    expect(
      checkoutStartOverPath({
        event: {
          organization: { slug: "niagara-icedogs" },
        },
      }),
    ).toBe("/niagara-icedogs");
    expect(checkoutStartOverPath(null)).toBe("/browse");
  });

  it("prefers flex pack product page over a stale event route in session", () => {
    rememberCheckoutEventRoute("niagara-game", "Ab12Cd34");
    const cart = {
      flex_pack: {
        uuid: "5c956187",
        gameTickets: 4,
        organization: { slug: "niagara-icedogs" },
      },
      flexPackUUID: "5c956187",
    };
    expect(checkoutProductPagePath(cart)).toBe(
      "/niagara-icedogs/flex-pack/5c956187",
    );
    expect(checkoutStartOverPath(cart)).toBe(
      "/niagara-icedogs/flex-pack/5c956187",
    );
    rememberCheckoutFlexPackPath("/venue/meridian-centre/flex-pack/5c956187/");
    expect(checkoutStartOverPath(cart)).toBe(
      "/venue/meridian-centre/flex-pack/5c956187/",
    );
    rememberCheckoutPackageSeatmapPath("/team/package/pkg-2/?seats=1");
    expect(checkoutStartOverPath(null, { sessionHints: true })).toBe(
      "/team/package/pkg-2/?seats=1",
    );
    rememberCheckoutFlexPackPath("/venue/meridian-centre/flex-pack/5c956187/");
    expect(
      checkoutStartOverPath({
        flex_pack: { name: "Pick-4" },
      }),
    ).toBe("/venue/meridian-centre/flex-pack/5c956187/");
    expect(checkoutStartOverPath(null)).toBe(
      "/venue/meridian-centre/flex-pack/5c956187/",
    );
    expect(checkoutStartOverLabel(cart)).toBe("Back to vouchers");
    expect(checkoutExpiredDescription(cart)).toBe(
      "Your vouchers were released. Please select vouchers again.",
    );
    expect(checkoutLeaveDescription(cart)).toContain("these vouchers");
    expect(checkoutSceneExpiredCopy(cart).title).toBe("Your vouchers were released");
    expect(checkoutSceneExpiredCopy(cart).action).toBe("Buy vouchers again");
    expect(checkoutHoldTimerCopy(cart).lowTimeNote).toContain("vouchers");
  });

  it("returns package and access pass product pages", () => {
    const pkg = {
      package: { uuid: "pkg-1", organization: { slug: "niagara-icedogs" } },
    };
    expect(checkoutStartOverPath(pkg)).toBe(
      "/niagara-icedogs/package/pkg-1/?seats=1",
    );
    expect(
      packageSeatmapStorefrontPath("/venue/meridian-centre/", "pkg-1"),
    ).toBe("/venue/meridian-centre/package/pkg-1/?seats=1");
    rememberCheckoutPackageSeatmapPath(
      "/venue/meridian-centre/package/pkg-1/?seats=1",
    );
    expect(checkoutStartOverPath(pkg)).toBe(
      "/venue/meridian-centre/package/pkg-1/?seats=1",
    );
    expect(checkoutStartOverLabel(pkg)).toBe("Start over");
    expect(checkoutExpiredDescription(pkg)).toBe(
      "Your reserved ticket was released. Please select a ticket again.",
    );
    expect(checkoutSceneExpiredCopy(pkg).action).toBe("Pick seat again");
    expect(checkoutLeaveDescription(pkg)).toContain("this ticket");
    expect(
      checkoutLeaveDescription({ tickets: [{}, {}] }),
    ).toContain("these tickets");
    expect(checkoutLeaveDescription({ tickets: [{}] })).toContain("this ticket");
    expect(checkoutExpiredDescription({ tickets: [{}] })).toBe(
      "Your reserved ticket was released. Please select a ticket again.",
    );
    expect(checkoutHoldTimerCopy({ tickets: [{}] }).hintHeld).toBe("seat held");
    expect(checkoutHoldTimerCopy(pkg).hintHeld).toBe("seat held");

    const pass = {
      access_pass_template: {
        uuid: "pass-1",
        organization: { slug: "niagara-icedogs" },
      },
    };
    expect(checkoutStartOverPath(pass)).toBe(
      "/niagara-icedogs/access-pass/pass-1",
    );
    rememberCheckoutAccessPassPath(
      "/venue/meridian-centre/access-pass/pass-1/",
    );
    expect(checkoutStartOverPath(pass)).toBe(
      "/venue/meridian-centre/access-pass/pass-1/",
    );
    expect(checkoutStartOverLabel(pass)).toBe("Back to access pass");
    expect(checkoutSceneExpiredCopy(pass).action).toBe("Buy access pass again");
  });

  it("uses remembered team product URL on cancel even after visiting a venue storefront", () => {
    sessionStorage.setItem("bt:checkoutVenueSlug", "meridian-centre");
    rememberCheckoutFlexPackPath(
      "/niagara-icedogs/flex-pack/5c956187/",
      "niagara-icedogs",
    );
    const cart = {
      flex_pack: { uuid: "5c956187", gameTickets: 4 },
    };
    expect(checkoutStartOverPath(cart)).toBe(
      "/niagara-icedogs/flex-pack/5c956187/",
    );
  });

  it("uses a generic securing caption before cart shape is known", () => {
    expect(checkoutSecuringLabelPending()).toBe("Securing checkout");
  });

  it("uses plural leave-checkout loading labels", () => {
    expect(checkoutLoadingLabel(null)).toBe("Loading tickets");
    rememberCheckoutFlexPackPath("/niagara-icedogs/flex-pack/pack-1/");
    expect(checkoutLoadingLabel(null, { sessionHints: true })).toBe(
      "Loading flex pack",
    );
    expect(checkoutLoadingLabel({ flex_pack: { gameTickets: 4 } })).toBe(
      "Loading flex pack",
    );
  });

  it("uses count-aware securing loader captions", () => {
    expect(checkoutSecuringLabel(null)).toBe("Securing your ticket");
    expect(checkoutSecuringLabel({ tickets: [{}, {}] })).toBe(
      "Securing your tickets",
    );
    expect(checkoutSecuringLabel({ tickets: [{}] })).toBe(
      "Securing your ticket",
    );
    rememberCheckoutFlexPackPath("/niagara-icedogs/flex-pack/pack-1/");
    expect(
      checkoutSecuringLabel(null, { sessionHints: true }),
    ).toBe("Securing your voucher");
    expect(checkoutSecuringLabel({ flex_pack: { gameTickets: 4 } })).toBe(
      "Securing your vouchers",
    );
    expect(checkoutSecuringLabel({ flex_pack: { gameTickets: 1 } })).toBe(
      "Securing your voucher",
    );
    expect(
      checkoutSecuringLabel({
        package: { events: [{}, {}, {}] },
        tickets: [{}, {}],
      }),
    ).toBe("Securing your tickets");
    expect(checkoutSecuringLabel({ package: { events: [{}] } })).toBe(
      "Securing your ticket",
    );
    expect(
      checkoutSecuringLabel({ access_pass_template: { quantity: 2 } }),
    ).toBe("Securing your access passes");
    expect(
      checkoutSecuringLabel({ access_pass_template: {} }),
    ).toBe("Securing your access pass");
  });
});