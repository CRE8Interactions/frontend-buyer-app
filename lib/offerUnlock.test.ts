import { describe, expect, it } from "vitest";
import type { TicketGroup } from "@/stores/filtersStore";
import {
  applyAccessTokensToTicketGroups,
  finalizeUnlockedInventory,
} from "@/lib/offerUnlock";

const lockedGroup = (): TicketGroup =>
  ({
    id: "g1",
    GA: false,
    seatIds: ["s1"],
    price: 40,
    offer: {
      id: 2225,
      name: "FalconsU14",
      accessCode: "FALCONSU14",
      unlocked: false,
    },
  }) as TicketGroup;

describe("offerUnlock inventory tokens", () => {
  it("marks access-coded rows unlocked when an offer token is stored", () => {
    const [out] = applyAccessTokensToTicketGroups(
      [lockedGroup()],
      ["2225:FALCONSU14"],
    );
    expect(out.offer?.unlocked).toBe(true);
  });

  it("finalizeUnlockedInventory also unlocks by offer name", () => {
    const [out] = finalizeUnlockedInventory(
      [lockedGroup()],
      [],
      ["FalconsU14"],
    );
    expect(out.offer?.unlocked).toBe(true);
  });
});