import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoLiveCheckoutCart, DEMO_USER } from "@/lib/demo/fixtures";

const demoCheckoutCart = (overrides?: Record<string, unknown>) =>
  demoLiveCheckoutCart({
    tickets: [{ cost: 18, sectionName: "H" }],
    ...overrides,
  });
const demoPackageCheckoutCart = () =>
  demoLiveCheckoutCart({ package: { events: [{ uuid: "p1" }] }, tickets: [] });
const demoFlexPackCheckoutCart = (overrides?: Record<string, unknown>) =>
  demoLiveCheckoutCart({ flex_pack: { price: 25, gameTickets: 4 }, tickets: [], ...overrides });
const demoAccessPassCheckoutCart = () =>
  demoLiveCheckoutCart({ access_pass_template: { price: 10 }, tickets: [] });
import {
  checkoutWalletHref,
  getGuestCheckoutBuyer,
  getGuestCheckoutEmail,
  GUEST_CONTACT_COPY,
  guestCheckoutSuccessAllowed,
  guestBuyersEqual,
  clearGuestCheckout,
  guestContactStartFailed,
  isComplimentaryWebsiteCart,
  isGuestEligibleCart,
  parseGuestBuyer,
  setGuestCheckoutBuyer,
  setGuestCheckoutEmail,
} from "@/lib/guestCheckout";

describe("guestBuyersEqual", () => {
  const buyer = {
    email: DEMO_USER.email,
    firstName: DEMO_USER.firstName,
    lastName: DEMO_USER.lastName,
    marketingEmailOptIn: true,
  };

  it("matches when contact fields are the same", () => {
    expect(guestBuyersEqual(buyer, { ...buyer })).toBe(true);
    expect(
      guestBuyersEqual(buyer, {
        ...buyer,
        email: `  ${DEMO_USER.email.toUpperCase()}  `,
      }),
    ).toBe(true);
  });

  it("differs when email, name, or marketing changes", () => {
    expect(guestBuyersEqual(buyer, { ...buyer, email: "other@example.com" })).toBe(
      false,
    );
    expect(guestBuyersEqual(buyer, { ...buyer, firstName: "Other" })).toBe(false);
    expect(
      guestBuyersEqual(buyer, { ...buyer, marketingEmailOptIn: false }),
    ).toBe(false);
  });
});

describe("isGuestEligibleCart", () => {
  it("allows a regular paid ticket cart", () => {
    expect(isGuestEligibleCart(demoCheckoutCart())).toBe(true);
  });

  it("rejects packages, flex packs, access passes, and comps", () => {
    expect(isGuestEligibleCart(demoPackageCheckoutCart())).toBe(false);
    expect(isGuestEligibleCart(demoFlexPackCheckoutCart())).toBe(false);
    expect(isGuestEligibleCart(demoAccessPassCheckoutCart())).toBe(false);
    expect(
      isGuestEligibleCart(
        demoFlexPackCheckoutCart({ flex_pack: { price: 0 } }),
      ),
    ).toBe(false);
    const cart = demoCheckoutCart();
    expect(
      isGuestEligibleCart({
        ...cart,
        tickets: cart.tickets.map((ticket) => ({ ...ticket, free: true })),
      }),
    ).toBe(false);
  });
});

describe("isComplimentaryWebsiteCart", () => {
  it("treats a $0 flex pack as complimentary", () => {
    expect(
      isComplimentaryWebsiteCart(
        demoFlexPackCheckoutCart({ flex_pack: { price: 0 } }),
      ),
    ).toBe(true);
    expect(isComplimentaryWebsiteCart(demoFlexPackCheckoutCart())).toBe(false);
  });

  it("treats every ticket with freeOffer as complimentary", () => {
    expect(
      isComplimentaryWebsiteCart(
        demoCheckoutCart({
          tickets: [
            { cost: 0, offer: { freeOffer: true } },
            { cost: 0, offer: { freeOffer: true } },
          ],
        }),
      ),
    ).toBe(true);
    expect(
      isComplimentaryWebsiteCart(
        demoCheckoutCart({
          tickets: [
            { cost: 0, offer: { freeOffer: true } },
            { cost: 20, offer: { freeOffer: false } },
          ],
        }),
      ),
    ).toBe(false);
  });
});

describe("parseGuestBuyer", () => {
  it("normalizes the demo user email", () => {
    expect(
      parseGuestBuyer({
        email: `  ${DEMO_USER.email.toUpperCase()}  `,
        firstName: DEMO_USER.firstName,
        lastName: DEMO_USER.lastName,
      }),
    ).toEqual({
      email: DEMO_USER.email,
      firstName: DEMO_USER.firstName,
      lastName: DEMO_USER.lastName,
      marketingEmailOptIn: false,
    });
  });

  it("rejects a blocked email", () => {
    expect(
      parseGuestBuyer({
        email: "bot@mailinator.com",
        firstName: DEMO_USER.firstName,
        lastName: DEMO_USER.lastName,
      }),
    ).toBeNull();
  });

  it("rejects invalid or missing names", () => {
    expect(
      parseGuestBuyer({
        email: DEMO_USER.email,
        firstName: "123",
        lastName: DEMO_USER.lastName,
      }),
    ).toBeNull();
    expect(
      parseGuestBuyer({
        email: DEMO_USER.email,
        firstName: "",
        lastName: DEMO_USER.lastName,
      }),
    ).toBeNull();
  });
});

describe("guest checkout session", () => {
  beforeEach(() => {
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
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persists the buyer first and last name with the email", () => {
    setGuestCheckoutBuyer({
      email: DEMO_USER.email,
      firstName: DEMO_USER.firstName,
      lastName: DEMO_USER.lastName,
      marketingEmailOptIn: true,
    });
    expect(getGuestCheckoutBuyer()).toEqual({
      email: DEMO_USER.email,
      firstName: DEMO_USER.firstName,
      lastName: DEMO_USER.lastName,
      marketingEmailOptIn: true,
    });
    expect(getGuestCheckoutEmail()).toBe(DEMO_USER.email);
  });

  it("keeps an email-only session without a name", () => {
    setGuestCheckoutEmail(DEMO_USER.email);
    expect(getGuestCheckoutEmail()).toBe(DEMO_USER.email);
    expect(getGuestCheckoutBuyer()).toEqual({
      email: DEMO_USER.email,
      firstName: "",
      lastName: "",
    });
  });

  it("tracks guest checkout in session for success-page copy", () => {
    setGuestCheckoutBuyer({
      email: DEMO_USER.email,
      firstName: DEMO_USER.firstName,
      lastName: DEMO_USER.lastName,
    });
    expect(guestCheckoutSuccessAllowed()).toBe(true);
  });

  it("clears guest checkout after success", () => {
    setGuestCheckoutBuyer({
      email: DEMO_USER.email,
      firstName: DEMO_USER.firstName,
      lastName: DEMO_USER.lastName,
    });
    clearGuestCheckout();
    expect(guestCheckoutSuccessAllowed()).toBe(false);
    expect(getGuestCheckoutEmail()).toBe("");
  });
});

describe("checkoutWalletHref", () => {
  it("returns the wallet path when signed in", () => {
    expect(checkoutWalletHref(true, "/wallet#tickets")).toBe("/wallet#tickets");
  });

  it("sends signed-out shoppers to login with a return path when they choose wallet", () => {
    expect(checkoutWalletHref(false, "/wallet#tickets")).toBe(
      "/login/?from=%2Fwallet%23tickets",
    );
  });
});

describe("guestContactStartFailed", () => {
  it("maps HTTP 400 to the guest-contact start copy", () => {
    expect(guestContactStartFailed({ response: { status: 400 } })).toBe(true);
    expect(guestContactStartFailed({ response: { status: 500 } })).toBe(false);
    expect(GUEST_CONTACT_COPY.startFailed).toBe(
      "We could not start your checkout. Please check your details and try again.",
    );
  });
});
