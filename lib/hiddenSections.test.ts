import { describe, expect, it } from "vitest";
import { isSectionHidden, omitHiddenSectionGroups } from "@/lib/hiddenSections";

describe("hiddenSections", () => {
  it("drops groups in hidden sections", () => {
    const sections = { "10": { sectionId: "10", hidden: true } };
    const groups = [
      { sectionId: "10", id: 1 },
      { sectionId: "11", id: 2 },
    ];
    expect(omitHiddenSectionGroups(groups, sections)).toEqual([
      { sectionId: "11", id: 2 },
    ]);
    expect(isSectionHidden(sections, "10")).toBe(true);
  });
});