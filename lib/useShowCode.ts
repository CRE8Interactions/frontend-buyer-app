"use client";

import { useSyncExternalStore } from "react";
import { usePhoneKinds } from "@/hooks/usePhoneKinds";

/* The entry code is for the device you carry to the gate: a phone or a tablet. A desktop shows a hand-off to the phone instead (the wallet's Add to Apple / Google Wallet
   badges already do the same). The device rule is the one they use (usePhoneKinds): a phone or tablet user agent, or a screen of iPad width or narrower, so a desktop browser in
   device mode still shows the code. `?code=1` / `?code=0` on the address force it either way, to see the other side on a desktop. */
const noop = () => () => {};
/* a touch-first screen (pointer: coarse) is a phone or tablet whatever its width: a Surface Duo spanned, a big iPad or Android tablet, a touch laptop in tablet mode */
const coarse = () => window.matchMedia("(pointer: coarse)").matches;
const watchCoarse = (cb: () => void) => { const m = window.matchMedia("(pointer: coarse)"); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };
const override = () => { const q = new URLSearchParams(window.location.search).get("code"); return q === "1" ? 1 : q === "0" ? 0 : -1; };

/** true when this device should show the entry code; until the device is known it says yes, so a phone never flashes the desktop card */
export function useShowCode(): boolean {
  const { kinds, phone } = usePhoneKinds();
  const o = useSyncExternalStore(noop, override, () => -1);
  const touch = useSyncExternalStore(watchCoarse, coarse, () => false);
  return o >= 0 ? o === 1 : kinds.length === 0 || phone || touch;
}

/** The phone wallets this device can add to: its own (Apple on iPhone/iPad, Google on Android) and only where the code itself shows, so a badge is there exactly when adding works. A desktop gets none and reads the hand-off card instead. */
export function useWalletKinds() {
  const { kinds, phone } = usePhoneKinds();
  const show = useShowCode();
  return show && phone ? kinds : [];
}
