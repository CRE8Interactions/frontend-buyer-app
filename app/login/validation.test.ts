import { describe, expect, it } from "vitest";
import { DEMO_USER } from "@/lib/demo/fixtures";
import {
  emailBlurInvalid,
  emailSubmitError,
} from "@/lib/fieldValidation";
import { blurEmail, checkEmail, COPY, loginEmailSubmitFailure } from "./validation";

describe("login email validation", () => {
  it("matches fieldValidation submit and blur rules with login copy", () => {
    for (const value of ["", "not-an-email", "user@mailinator.com", DEMO_USER.email]) {
      const submitIssue = emailSubmitError(value);
      const loginSubmit = checkEmail(value);
      if (submitIssue === "required") {
        expect(loginSubmit).toBe(COPY.emailRequired);
      } else if (submitIssue === "invalid") {
        expect(loginSubmit).toBe(COPY.emailInvalid);
      } else {
        expect(loginSubmit).toBeNull();
      }
      expect(blurEmail(value)).toBe(
        emailBlurInvalid(value) ? COPY.emailInvalid : null,
      );
    }
  });

  it("maps validateSubmittedEmail errors to login messages", () => {
    expect(loginEmailSubmitFailure("required").message).toBe(COPY.emailRequired);
    expect(loginEmailSubmitFailure("invalid").message).toBe(COPY.emailInvalid);
    expect(loginEmailSubmitFailure("network").message).toBe(COPY.technical);
    expect(loginEmailSubmitFailure("startFailed").stickyApi).toBe(true);
  });
});