import { describe, expect, it } from "vitest";
import {
  ACCESSIBLE_LABEL_DA,
  ACCESSIBLE_LABEL_DB,
  accessibleTypeOf,
  getAccessibleLabel,
  isAccessibleSource,
} from "@/lib/ticketAccessibility";

describe("ticket accessibility", () => {
  it("reads field spellings and returns DA / DB / fallback copy", () => {
    expect(getAccessibleLabel({ accessibleType: "DA" })).toBe(ACCESSIBLE_LABEL_DA);
    expect(getAccessibleLabel({ accessiblityType: "DB" })).toBe(
      ACCESSIBLE_LABEL_DB,
    );
    expect(getAccessibleLabel({ accessible: true })).toBeTruthy();
    expect(accessibleTypeOf({ accessible: true, accessibleType: "DA" })).toBe(
      "DA",
    );
    expect(isAccessibleSource({ accessible: "true" })).toBe(true);
  });

  it("returns empty copy when the ticket is not accessible", () => {
    expect(getAccessibleLabel({ accessible: false })).toBe("");
    expect(getAccessibleLabel({})).toBe("");
  });
});