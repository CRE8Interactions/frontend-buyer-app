import { describe, expect, it } from "vitest";
import {
  accessCodeEntry,
  codeForOffer,
  isOfferUnlocked,
  mergeAccessCodeEntries,
  OFFER_CODE_NOT_FOUND,
} from "./offerCodeAccess";

describe("offer access code entries", () => {
  it("merges tokens per offer id (latest code wins)", () => {
    expect(
      mergeAccessCodeEntries(["1:OLD"], ["1:NEW", "2:OTHER"]),
    ).toEqual(["1:NEW", "2:OTHER"]);
  });

  it("reads the typed code back for an offer", () => {
    const tokens = [accessCodeEntry(2225, "FALCONSU14")];
    expect(codeForOffer(tokens, 2225)).toBe("FALCONSU14");
    expect(codeForOffer(tokens, 999)).toBe("");
  });

  it("unlocks only when the stored token matches the offer access code", () => {
    const offer = { id: 1, name: "Falcons", accessCode: "FALCONSU14" };
    expect(isOfferUnlocked(offer, ["1:FALCONSU14"])).toBe(true);
    expect(isOfferUnlocked(offer, ["1:WRONG"])).toBe(false);
    expect(isOfferUnlocked({ ...offer, isHidden: true }, ["1:FALCONSU14"])).toBe(
      false,
    );
  });

  it("surfaces the not-found copy for empty lookups", () => {
    expect(OFFER_CODE_NOT_FOUND).toMatch(/couldn't find an offer/i);
  });
});