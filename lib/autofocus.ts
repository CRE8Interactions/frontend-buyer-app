/** Autofocus is for a mouse. On a phone it opens the on-screen keyboard the instant something opens (an accordion, a drawer), and the keyboard then covers
 *  what the buyer just opened. `canAutoFocus()` is true only when the main pointer is precise and can hover; on a touch screen the buyer taps the field.
 *  Use it as `autoFocus={canAutoFocus()}`. A field that follows a request for a code (the code box) can keep a plain `autoFocus`: typing is the next step there. */
export function canAutoFocus(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const SKIP_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

export function raisesSoftKeyboard(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  const hints = (
    navigator as Navigator & { userAgentData?: { mobile?: boolean } }
  ).userAgentData;
  if (hints?.mobile) return true;
  if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "")) return true;
  if (typeof window.matchMedia === "function") {
    return (
      window.matchMedia("(pointer: coarse)").matches &&
      !window.matchMedia("(hover: hover)").matches
    );
  }
  return false;
}

function isTypable(field: Field) {
  return field.tagName === "INPUT" || field.tagName === "TEXTAREA";
}

export function focusWithoutKeyboard(field?: Field | null): boolean {
  if (!field) return false;
  if (raisesSoftKeyboard() && isTypable(field)) return false;
  field.focus({ preventScroll: true });
  return true;
}

export function firstAutoFocusField(
  container?: HTMLElement | null,
): Field | null {
  if (!container) return null;
  const fields = container.querySelectorAll<Field>("input, textarea, select");
  for (const field of fields) {
    if (field.disabled) continue;
    if ("readOnly" in field && field.readOnly) continue;
    if (field.dataset.noAutofocus !== undefined) continue;
    if (field.getAttribute("aria-hidden") === "true") continue;
    if (
      field.tagName === "INPUT" &&
      SKIP_INPUT_TYPES.has((field as HTMLInputElement).type)
    ) {
      continue;
    }
    return field;
  }
  return null;
}

export function focusFirstField(container?: HTMLElement | null): boolean {
  if (!container) return false;
  const active = container.ownerDocument?.activeElement;
  if (
    active &&
    active !== container.ownerDocument?.body &&
    container.contains(active)
  ) {
    return false;
  }
  return focusWithoutKeyboard(firstAutoFocusField(container));
}