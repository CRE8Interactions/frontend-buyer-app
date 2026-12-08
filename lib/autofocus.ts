/** Autofocus is for a mouse. On a phone it opens the on-screen keyboard the instant something opens (an accordion, a drawer), and the keyboard then covers
 *  what the buyer just opened. `canAutoFocus()` is true only when the main pointer is precise and can hover; on a touch screen the buyer taps the field.
 *  Use it as `autoFocus={canAutoFocus()}`. A field that follows a request for a code (the code box) can keep a plain `autoFocus`: typing is the next step there. */
export function canAutoFocus(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}
