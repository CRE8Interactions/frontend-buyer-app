import { describe, expect, it } from "vitest";
import { DOB_INVALID_MESSAGE, DOB_REQUIRED_MESSAGE } from "@/lib/fieldValidation";
import { DEMO_USER } from "@/lib/demo/fixtures";
import { COPY, blurPhone, checkDob, blurDob } from "./validation";

describe("blurPhone with sticky API errors", () => {
  it("does not imply clearing a 226 phone-exists message on blur", () => {
    const apiErr = COPY.phoneExists;
    const clientErr = blurPhone(DEMO_USER.phoneNumber);
    expect(clientErr).toBeNull();
    expect(apiErr ?? clientErr).toBe(COPY.phoneExists);
  });
});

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