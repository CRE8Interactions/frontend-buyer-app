import { describe, expect, it } from "vitest";
import { packageSport, passVisibleForSportFilter } from "./packageSport";

describe("packageSport", () => {
  it("reads sport from the package category", () => {
    expect(
      packageSport({
        name: "Full season",
        category: { name: "Hockey" },
      }),
    ).toBe("Hockey");
  });

  it("returns null when the package has no category", () => {
    expect(packageSport({ name: "Mystery pack" })).toBeNull();
  });
});

describe("passVisibleForSportFilter", () => {
  it("keeps uncategorized API packages visible under any sport", () => {
    expect(
      passVisibleForSportFilter({ sport: null, kicker: "Season" }, "Football"),
    ).toBe(true);
  });

  it("filters API packages by sport", () => {
    expect(
      passVisibleForSportFilter({ sport: "Hockey", kicker: "Hockey" }, "Hockey"),
    ).toBe(true);
    expect(
      passVisibleForSportFilter({ sport: "Hockey", kicker: "Hockey" }, "Football"),
    ).toBe(false);
  });

  it("filters static demo passes by kicker when sport is omitted", () => {
    expect(
      passVisibleForSportFilter({ kicker: "Football" }, "Football"),
    ).toBe(true);
    expect(
      passVisibleForSportFilter({ kicker: "Football" }, "Basketball"),
    ).toBe(false);
  });
});