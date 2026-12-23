import { describe, expect, it } from "vitest";
import { DOB_INVALID_MESSAGE, DOB_REQUIRED_MESSAGE } from "@/lib/fieldValidation";
import { checkDob, blurDob } from "./validation";

describe("checkDob", () => {
  it("requires a value when empty", () => {
    expect(checkDob("")).toBe(DOB_REQUIRED_MESSAGE);
    expect(checkDob("   ")).toBe(DOB_REQUIRED_MESSAGE);
  });

  it("treats a filled but invalid date as incorrect, not required", () => {
    expect(checkDob("13/12/2008")).toBe(DOB_INVALID_MESSAGE);
    expect(blurDob("13/12/2008")).toBe(DOB_INVALID_MESSAGE);
  });
});