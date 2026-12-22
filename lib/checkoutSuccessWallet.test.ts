import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkoutSuccessWalletEligible,
  walletableOrderTickets,
} from "@/lib/checkoutSuccessWallet";

vi.mock("@/lib/phoneWallet", () => ({
  phoneWalletKinds: vi.fn(() => ["apple"]),
}));

import { phoneWalletKinds } from "@/lib/phoneWallet";

const mockedKinds = vi.mocked(phoneWalletKinds);

const event = { uuid: "ev-1", name: "Game" };
const ticket = { id: 1, checkInCode: "ABC-1" };

describe("walletableOrderTickets", () => {
  it("keeps tickets with a check-in code", () => {
    expect(
      walletableOrderTickets([ticket, { id: 2, checkInCode: "" }]),
    ).toHaveLength(1);
  });
});

describe("checkoutSuccessWalletEligible", () => {
  afterEach(() => {
    mockedKinds.mockReturnValue(["apple"]);
  });

  it("requires event, walletable tickets, phone, and no package or pass product", () => {
    expect(
      checkoutSuccessWalletEligible(
        { tickets: [ticket], organization: {} },
        event,
      ),
    ).toBe(true);
    expect(
      checkoutSuccessWalletEligible({ package: {}, tickets: [ticket] }, event),
    ).toBe(false);
    expect(
      checkoutSuccessWalletEligible(
        { access_pass_template: {}, tickets: [ticket] },
        event,
      ),
    ).toBe(false);
    expect(checkoutSuccessWalletEligible({ tickets: [ticket] }, null)).toBe(
      false,
    );
    mockedKinds.mockReturnValue([]);
    expect(
      checkoutSuccessWalletEligible({ tickets: [ticket] }, event),
    ).toBe(false);
  });

  it("allows voucher-paid event orders when tickets are walletable", () => {
    expect(
      checkoutSuccessWalletEligible(
        { flex_pack: { name: "Pack" }, tickets: [ticket] },
        event,
      ),
    ).toBe(true);
  });
});