import { describe, expect, it } from "vitest";
import {
  CHECKOUT_DEFAULT_TAB_TITLE,
  CHECKOUT_SUCCESS_DEFAULT_TAB_TITLE,
  accessPassTabTitle,
  checkoutSuccessTabTitle,
  checkoutTabTitle,
  purchaseTabTitle,
} from "@/lib/checkoutDocumentTitle";

describe("purchaseTabTitle", () => {
  it("matches main package copy", () => {
    expect(
      purchaseTabTitle({ package: { name: "Winger's Kids Crew — Gold Package" } }),
    ).toBe("Buy Winger's Kids Crew — Gold Package | Season Tickets");
  });

  it("matches main flex and access pass copy", () => {
    expect(purchaseTabTitle({ flex_pack: { name: "10-Game Flex" } })).toBe(
      "Buy 10-Game Flex | Blocktickets",
    );
    expect(
      purchaseTabTitle({ access_pass_template: { name: "Club Pass" } }),
    ).toBe("Buy Club Pass | Blocktickets");
    expect(
      accessPassTabTitle({
        venue: { name: "Meridian Centre" },
      }),
    ).toBe("Meridian Centre | Access Pass");
    expect(
      purchaseTabTitle({
        access_pass_template: { venue: { name: "Meridian Centre" } },
      }),
    ).toBe("Meridian Centre | Access Pass");
  });

  it("uses event open-graph title for ticket carts", () => {
    const title = purchaseTabTitle({
      event: {
        name: "Icedogs vs Storm",
        start: "2026-01-15T19:00:00.000Z",
        venue: {
          name: "Meridian Centre",
          address: [{ city: "St. Catharines", state: "ON" }],
          timezone: "America/Toronto",
        },
      },
    });
    expect(title).toMatch(/^Buy Tickets to Icedogs vs Storm/);
  });
});

describe("checkoutTabTitle", () => {
  it("never returns blank", () => {
    expect(checkoutTabTitle(null)).toBe(CHECKOUT_DEFAULT_TAB_TITLE);
    expect(checkoutTabTitle({})).toBe(CHECKOUT_DEFAULT_TAB_TITLE);
    expect(CHECKOUT_DEFAULT_TAB_TITLE).toBe("Checkout — Blocktickets");
  });

  it("defers to purchaseTabTitle when the cart shape is known", () => {
    expect(checkoutTabTitle({ flex_pack: { name: "Flex" } })).toBe(
      "Buy Flex | Blocktickets",
    );
  });
});

describe("checkoutSuccessTabTitle", () => {
  it("never returns blank and omits Buy", () => {
    expect(checkoutSuccessTabTitle(null)).toBe(CHECKOUT_SUCCESS_DEFAULT_TAB_TITLE);
    expect(checkoutSuccessTabTitle({ flex_pack: { name: "Flex" } })).toBe(
      "Flex | Blocktickets",
    );
    expect(
      checkoutSuccessTabTitle({ package: { name: "Gold Package" } }),
    ).toBe("Gold Package | Season Tickets");
    expect(
      checkoutSuccessTabTitle({ access_pass_template: { name: "Club Pass" } }),
    ).toBe("Club Pass | Blocktickets");
  });

  it("uses Tickets to for events instead of Buy Tickets to", () => {
    const title = checkoutSuccessTabTitle({
      event: {
        name: "Icedogs vs Storm",
        start: "2026-01-15T19:00:00.000Z",
        venue: {
          name: "Meridian Centre",
          address: [{ city: "St. Catharines", state: "ON" }],
          timezone: "America/Toronto",
        },
      },
    });
    expect(title).toMatch(/^Tickets to Icedogs vs Storm/);
    expect(title).not.toMatch(/Buy/);
  });
});