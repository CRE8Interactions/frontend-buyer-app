import { describe, expect, it } from "vitest";
import {
  mapStorefrontAccessPasses,
  mergeSeasonPasses,
  mergeVenueSeasonProducts,
} from "./storefrontAccessPasses";

describe("mapStorefrontAccessPasses", () => {
  it("maps templates into season-tab cards with venue scoping", () => {
    const passes = mapStorefrontAccessPasses("raptors", [
      {
        uuid: "ap-1",
        name: "Club pass",
        price: 120,
        venue: { name: "RecPlex" },
        events: [{}, {}],
      },
    ]);
    expect(passes).toHaveLength(1);
    expect(passes[0]).toMatchObject({
      href: "/raptors/access-pass/ap-1/",
      title: "Club pass",
      kicker: "Access pass",
      venues: ["RecPlex"],
      range: "2 events included",
    });
  });

  it("mergeSeasonPasses dedupes access passes by uuid", () => {
    const merged = mergeSeasonPasses(
      [{ href: "/o/package/p1/", title: "Pkg", kicker: "Hockey", price: "$1", range: "", note: "", n: 1, unit: "" }],
      [
        {
          href: "/o/access-pass/ap-1/",
          title: "Pass",
          kicker: "Access pass",
          price: "$2",
          range: "",
          note: "",
          n: 1,
          unit: "",
        },
        {
          href: "/o/access-pass/ap-1/",
          title: "Dup",
          kicker: "Access pass",
          price: "$2",
          range: "",
          note: "",
          n: 1,
          unit: "",
        },
      ],
    );
    expect(merged).toHaveLength(2);
    expect(merged.map((p) => p.href)).toEqual(["/o/package/p1/", "/o/access-pass/ap-1/"]);
  });

  it("mergeVenueSeasonProducts dedupes packages and access passes by product id", () => {
    const row = {
      href: "/o/package/p1/",
      title: "Pkg",
      kicker: "Hockey",
      price: "$1",
      range: "",
      note: "",
      n: 1,
      unit: "",
    };
    const pass = {
      href: "/o/access-pass/ap-1/",
      title: "Pass",
      kicker: "Access pass",
      price: "$2",
      range: "",
      note: "",
      n: 1,
      unit: "",
    };
    const merged = mergeVenueSeasonProducts(
      [row, { ...row, title: "Dup pkg" }],
      [pass, { ...pass, title: "Dup pass" }],
    );
    expect(merged).toHaveLength(2);
    expect(merged.map((p) => p.href)).toEqual(["/o/package/p1/", "/o/access-pass/ap-1/"]);
  });
});