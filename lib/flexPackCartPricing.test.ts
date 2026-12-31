import { describe, expect, it, vi } from "vitest";
import { enrichCartFlexPackPricing } from "@/lib/flexPackCartPricing";

vi.mock("@/lib/api", () => ({
  getFlexPack: vi.fn(),
}));

import { getFlexPack } from "@/lib/api";

describe("enrichCartFlexPackPricing", () => {
  it("leaves carts that already quote as all-in", async () => {
    const cart = {
      flex_pack: {
        price: 79,
        gameTickets: 7,
        organization: {
          isTaxable: true,
          taxRate: { estimatedCombinedRate: 0.07 },
          fee_structure: {
            stripeCharge: "0.30",
            stripeServicePecentage: "0.029",
          },
          branding: { primaryColor: "#990000" },
        },
      },
    };
    const out = await enrichCartFlexPackPricing(cart);
    expect(out).toBe(cart);
    expect(getFlexPack).not.toHaveBeenCalled();
  });

  it("merges org branding from getFlexPack when the cart omits team colour", async () => {
    vi.mocked(getFlexPack).mockResolvedValue({
      data: {
        organization: {
          slug: "niagara-icedogs",
          branding: { primaryColor: "#990000" },
        },
      },
    } as never);

    const cart = {
      flex_pack: {
        uuid: "pack-uuid",
        price: 79,
        gameTickets: 4,
        organization: {
          isTaxable: true,
          taxRate: { estimatedCombinedRate: 0.07 },
          fee_structure: {
            stripeCharge: "0.30",
            stripeServicePecentage: "0.029",
          },
        },
      },
    };

    const out = await enrichCartFlexPackPricing(cart);
    expect(getFlexPack).toHaveBeenCalledWith("pack-uuid");
    expect(out.flex_pack?.organization).toMatchObject({
      slug: "niagara-icedogs",
      branding: { primaryColor: "#990000" },
    });
  });

  it("merges org pricing from getFlexPack when the cart pack is slim", async () => {
    vi.mocked(getFlexPack).mockResolvedValue({
      data: {
        price: 50,
        gameTickets: 4,
        organization: {
          isTaxable: true,
          taxRate: { estimatedCombinedRate: 0.07 },
          fee_structure: {
            stripeCharge: "0.30",
            stripeServicePecentage: "0.029",
          },
        },
      },
    } as never);

    const cart = {
      flex_pack: {
        uuid: "pack-uuid",
        price: 50,
        gameTickets: 4,
        organization: { name: "Buccaneers", meta_pixel_id: "pixel" },
      },
    };

    const out = await enrichCartFlexPackPricing(cart);
    expect(getFlexPack).toHaveBeenCalledWith("pack-uuid");
    expect(out.flex_pack?.organization).toMatchObject({
      name: "Buccaneers",
      meta_pixel_id: "pixel",
      taxRate: { estimatedCombinedRate: 0.07 },
    });
  });
});