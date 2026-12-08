"use client";

import { useEffect } from "react";

/* KeyboardComfort: on a phone, a field you tap is brought to a comfortable height and kept clear of the keyboard.
   The browser's own nudge puts the field right on the keyboard's top edge, with no label above it and no room to see what you type. This waits for the
   keyboard to open (the visual viewport shrinks) and eases the field to about a third of the way down the part of the screen that is still visible, in whatever
   scrolls it: the page, or a sheet's own scroll. While a field has focus the page gets room at its end for the keyboard, so even the last field can come up.
   It runs only where the main pointer is a finger (a computer has no keyboard to clear), skips fields the browser handles itself (checkboxes, buttons,
   selects) and does nothing when the field is already well placed. Reduced motion: no easing. */

const EYE = 0.34; // where the middle of the field sits in the visible area: a third of the way down
const SKIP = new Set(["checkbox", "radio", "range", "button", "submit", "reset", "file", "color", "image", "hidden"]);

const isField = (el: Element | null): el is HTMLElement => {
  if (!el || el.nodeType !== 1) return false;
  const h = el as HTMLElement;
  if (h.tagName === "INPUT") return !SKIP.has((h as HTMLInputElement).type) && !(h as HTMLInputElement).readOnly;
  if (h.tagName === "TEXTAREA") return !(h as HTMLTextAreaElement).readOnly;
  return h.isContentEditable;
};

/** the nearest ancestor that really scrolls up and down, or null for the page */
const scroller = (el: HTMLElement): HTMLElement | null => {
  for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null;
};

export default function KeyboardComfort() {
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia("(pointer: coarse)").matches) return;
    const vv = window.visualViewport;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timer = 0;
    let release = 0;
    let padded = false;

    /* the keyboard's height as the page sees it: how much of the layout viewport the visual viewport has lost at the bottom */
    const keyboard = () => (vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0);

    const room = (px: number) => {
      /* extra length at the end of the page, so a field near the bottom can still rise */
      document.body.style.paddingBottom = px > 0 ? `${px}px` : "";
      padded = px > 0;
    };

    const comfort = (el: HTMLElement) => {
      if (document.activeElement !== el) return;
      const kb = keyboard();
      if (!scroller(el)) room(kb);
      const top = vv ? vv.offsetTop : 0;
      const height = vv ? vv.height : window.innerHeight;
      const r = el.getBoundingClientRect();
      /* a tall field (a textarea) lines its top up instead of its middle */
      const mid = r.height > height * 0.4 ? r.top : r.top + r.height / 2;
      const want = top + height * (r.height > height * 0.4 ? 0.14 : EYE);
      const delta = mid - want;
      if (Math.abs(delta) < 14) return;
      const behavior: ScrollBehavior = reduce ? "auto" : "smooth";
      const box = scroller(el);
      if (box) box.scrollBy({ top: delta, behavior });
      else window.scrollBy({ top: delta, behavior });
    };

    const settle = (el: HTMLElement) => {
      window.clearTimeout(timer);
      /* the keyboard takes about a third of a second to arrive: place the field, then again once it has */
      timer = window.setTimeout(() => comfort(el), 120);
      window.setTimeout(() => comfort(el), 480);
    };

    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as Element | null;
      if (!isField(el)) return;
      window.clearTimeout(release);
      settle(el);
    };
    const onFocusOut = () => {
      /* moving from one field to the next keeps the room; leaving the fields gives it back */
      window.clearTimeout(release);
      release = window.setTimeout(() => { if (!isField(document.activeElement)) room(0); }, 300);
    };
    const onResize = () => {
      const el = document.activeElement;
      if (isField(el)) { window.clearTimeout(timer); timer = window.setTimeout(() => comfort(el), 60); }
      else if (padded) room(0);
    };

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    vv?.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      vv?.removeEventListener("resize", onResize);
      window.clearTimeout(timer);
      window.clearTimeout(release);
      if (padded) room(0);
    };
  }, []);

  return null;
}
