import { describe, expect, it } from "vitest";
import { mixedMapSelectionError } from "@/lib/mapSelection";

describe("mixedMapSelectionError", () => {
  it("blocks mixing seated and GA picks", () => {
    expect(
      mixedMapSelectionError([{ GA: false, sectionId: "1", rowId: "a" }], {
        GA: true,
        sectionId: "2",
      }),
    ).not.toBeNull();
  });

  it("allows another seat in the same row", () => {
    expect(
      mixedMapSelectionError(
        [{ GA: false, sectionId: "1", rowId: "a", seatId: "1" }],
        { GA: false, sectionId: "1", rowId: "a", seatId: "2" },
      ),
    ).toBeNull();
  });
});