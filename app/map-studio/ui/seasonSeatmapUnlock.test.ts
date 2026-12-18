import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    checkAccessCode: vi.fn().mockResolvedValue({ data: false }),
    findOffersByAccessCode: vi.fn().mockResolvedValue({ data: { offers: [] } }),
  };
});

import type { TicketGroup } from "@/stores/filtersStore";
import {
  getAccessCodeTokens,
  offersOf,
  resetSeasonInventoryForTests,
  seedSeasonInventoryForTests,
  unlockAccessCodes,
  unlockCode,
} from "./SeasonSeatmap";

const canucksGroup = (): TicketGroup =>
  ({
    id: "g-canucks",
    GA: false,
    seatIds: ["s2"],
    price: 25,
    sectionId: "club-e",
    offer: {
      id: 3333,
      name: "Niagara Falls Canucks U7",
      accessCode: "CANUCKS7",
      unlocked: false,
    },
  }) as TicketGroup;

const falconsGroup = (): TicketGroup =>
  ({
    id: "g-falcons",
    GA: false,
    seatIds: ["s1"],
    price: 31.68,
    sectionId: "club-d",
    sectionName: "Club D",
    rowName: "C",
    seatNumber: 9,
    offer: {
      id: 2225,
      name: "St. Catharines Jr. Falcons U14 AA",
      accessCode: "FALCONSU14",
      unlocked: false,
    },
  }) as TicketGroup;

describe("SeasonSeatmap unlockCode", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API", "");
    vi.stubEnv("NEXT_PUBLIC_DEMO", "false");
    seedSeasonInventoryForTests([falconsGroup()]);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetSeasonInventoryForTests();
  });

  it("returns no opened offers when the code is wrong", async () => {
    await expect(unlockCode("NOT-A-CODE")).resolves.toEqual([]);
    expect(getAccessCodeTokens()).toEqual([]);
    expect(offersOf().every((o) => o.locked)).toBe(true);
  });

  it("stores an access token and unlocks inventory when the code matches locally", async () => {
    const opened = await unlockCode("FALCONSU14");
    expect(opened).toContain("St. Catharines Jr. Falcons U14 AA");
    expect(getAccessCodeTokens()).toEqual(["2225:FALCONSU14"]);
    const row = offersOf().find((o) => o.name === "St. Catharines Jr. Falcons U14 AA");
    expect(row?.locked).toBe(false);
  });

  it("unlocks several locked offers and keeps every access token", async () => {
    seedSeasonInventoryForTests([falconsGroup(), canucksGroup()]);
    const opened = await unlockAccessCodes(["FALCONSU14", "CANUCKS7"]);
    expect(opened).toEqual(
      expect.arrayContaining([
        "St. Catharines Jr. Falcons U14 AA",
        "Niagara Falls Canucks U7",
      ]),
    );
    expect(getAccessCodeTokens()).toEqual(
      expect.arrayContaining(["2225:FALCONSU14", "3333:CANUCKS7"]),
    );
    expect(getAccessCodeTokens()).toHaveLength(2);
    expect(offersOf().filter((o) => o.locked)).toHaveLength(0);
  });

  it("merges URL-hydrated tokens with a successful unlock", async () => {
    const { hydrateTicketingFromSearch } = await import("./SeasonSeatmap");
    hydrateTicketingFromSearch(new URLSearchParams("access_code=9999:OTHER"));
    await unlockCode("FALCONSU14");
    expect(getAccessCodeTokens()).toContain("2225:FALCONSU14");
    expect(getAccessCodeTokens()).toContain("9999:OTHER");
  });
});