import { describe, expect, it } from "vitest";
import { DEMO_ORGS } from "@/lib/demo/fixtures";
import {
  checkoutMarketingOrganization,
  marketingOptInLabel,
} from "@/lib/marketingOptIn";

const icedogs = DEMO_ORGS.find((org) => org.slug === "niagara-icedogs");

describe("marketingOptInLabel", () => {
  it("uses a custom organization message", () => {
    if (!icedogs) throw new Error("demo fixtures need the IceDogs organization");
    expect(
      marketingOptInLabel(icedogs.name, `  Email me about ${icedogs.name} offers.  `),
    ).toBe(`Email me about ${icedogs.name} offers.`);
  });

  it("names the team when the message is missing or blank", () => {
    if (!icedogs) throw new Error("demo fixtures need the IceDogs organization");
    const named = `Send me emails from ${icedogs.name} about upcoming events and offers.`;
    expect(marketingOptInLabel(icedogs.name, null)).toBe(named);
    expect(marketingOptInLabel(icedogs.name, "   ")).toBe(named);
  });

  it("uses the generic sentence when there is no team", () => {
    expect(marketingOptInLabel("", "  ")).toBe(
      "Send me emails about upcoming events and offers.",
    );
  });
});

describe("checkoutMarketingOrganization", () => {
  it("uses the cart organization before the checkout event", () => {
    if (!icedogs) throw new Error("demo fixtures need the IceDogs organization");
    const cart = {
      event: { organization: { name: "Cart Org", opt_in_message: "Cart copy" } },
    };
    expect(
      checkoutMarketingOrganization(cart, { organization: icedogs })?.name,
    ).toBe("Cart Org");
  });

  it("uses the checkout event when the cart has no organization", () => {
    if (!icedogs) throw new Error("demo fixtures need the IceDogs organization");
    const cart = { event: {} };
    expect(
      checkoutMarketingOrganization(cart, {
        organization: { name: icedogs.name, opt_in_message: null },
      })?.name,
    ).toBe(icedogs.name);
  });
});