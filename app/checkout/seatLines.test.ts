import { describe, expect, it } from "vitest";
import { seatLinesOf } from "./seatLines";

describe("seatLinesOf", () => {
  it("groups adjacent seats in the same row into one line", () => {
    const lines = seatLinesOf([
      {
        sectionName: "105",
        rowNumber: "J",
        seatNumber: "10",
        cost: 25,
      },
      {
        sectionName: "105",
        rowNumber: "J",
        seatNumber: "11",
        cost: 25,
      },
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0].title).toMatch(/Sec 105 · Row J · Seats 10–11/);
    expect(lines[0].amount).toBe(50);
    expect(lines[0].note).toMatch(/2 seats × \$25\.00/);
  });

  it("adds one line per general-admission bucket", () => {
    const lines = seatLinesOf([
      {
        generalAdmission: true,
        sectionName: "Floor",
        cost: 30,
      },
      {
        generalAdmission: true,
        sectionName: "Floor",
        cost: 30,
      },
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0].title).toBe("Floor");
    expect(lines[0].amount).toBe(60);
  });
});