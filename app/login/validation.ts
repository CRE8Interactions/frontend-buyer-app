import { isValidPhoneNumber } from "react-phone-number-input";
import {
  emailBlurInvalid,
  emailSubmitError,
  namePatternMatch,
  normalizeEmail,
} from "@/lib/fieldValidation";
import type { EmailSubmitValidationResult } from "@/lib/submitEmailValidation";

/* Login copy stays here; email rules match guest checkout (`fieldValidation` + `validateSubmittedEmail`). */
export { normalizeEmail };
export const COPY = {
  emailRequired: "Email address is required.",
  emailInvalid: "Email is invalid. Please try again.",
  phoneRequired: "Phone number is required.",
  phoneInvalid: "Phone number is not valid. Please try again",
  phoneExists: "An account with this phone number already exists.", // GUESS: wording kept from the old page
  firstRequired: "First name is required.",
  lastRequired: "Last name is required.",
  lettersOnly: "Letters only — no digits.",
  codeIncorrect: "Code is incorrect. Please try again",
  technical: "We're experiencing technical difficulties. Please try again later.",
  dobRequired: "Date of birth is required.",
  dobIncorrect: "Date of birth is incorrect. Make sure it is in the correct format: MM/DD/YYYY",
} as const;

/** Submit rule for email — same as guest (`emailSubmitError`), login copy. */
export const checkEmail = (v: string): string | null => {
  const issue = emailSubmitError(v);
  if (issue === "required") return COPY.emailRequired;
  if (issue === "invalid") return COPY.emailInvalid;
  return null;
};
/** Blur rule: empty is quiet; non-empty uses `emailBlurInvalid` (guest blur contract). */
export const blurEmail = (v: string): string | null =>
  emailBlurInvalid(v) ? COPY.emailInvalid : null;

type LoginEmailApiError = Extract<
  EmailSubmitValidationResult,
  { ok: false }
>["error"];

/** Map shared `validateSubmittedEmail` errors to login copy and client vs API sticky state. */
export function loginEmailSubmitFailure(error: LoginEmailApiError): {
  stickyApi: boolean;
  message: string;
} {
  if (error === "required") {
    return { stickyApi: false, message: COPY.emailRequired };
  }
  if (error === "invalid") {
    return { stickyApi: false, message: COPY.emailInvalid };
  }
  return { stickyApi: true, message: COPY.technical };
}

export const checkPhone = (v: string | undefined, required = true): string | null => {
  if (!v) return required ? COPY.phoneRequired : null;
  return isValidPhoneNumber(v) ? null : COPY.phoneInvalid;
};
export const blurPhone = (v: string | undefined) => (v ? checkPhone(v) : null);

export const checkName = (v: string, requiredCopy: string): string | null => {
  const t = v.trim();
  if (!t) return requiredCopy;
  return new RegExp(namePatternMatch).test(t) ? null : COPY.lettersOnly;
};
export const blurName = (v: string) => (v.trim() ? checkName(v, "") : null);

/** HTTP status of a failed request (undefined when it never got an answer: offline, timed out). */
export const statusOf = (err: unknown) => (err as { response?: { status?: number } })?.response?.status;
/** "No usable verdict" on the code: offline, 408, 429, 5xx or anything that is not a 4xx. Every other 4xx means the code is wrong. */
export const noVerdict = (err: unknown) => {
  const s = statusOf(err);
  return !s || s === 408 || s === 429 || s < 400 || s >= 500;
};

/** Digits typed into the date-of-birth field become MM/DD/YYYY as they go. */
export const formatDob = (raw: string) => {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
};
export const checkDob = (v: string): string | null => {
  const d = v.replace(/\D/g, "");
  if (!v.trim()) return COPY.dobRequired;
  if (d.length !== 8) return COPY.dobIncorrect;
  const [m, day, y] = [Number(d.slice(0, 2)), Number(d.slice(2, 4)), Number(d.slice(4, 8))];
  const date = new Date(y, m - 1, day);
  const real = date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === day;
  return real && date.getTime() <= Date.now() && y >= 1900 ? null : COPY.dobIncorrect;
};
export const blurDob = (v: string) => (v.trim() ? checkDob(v) : null);
