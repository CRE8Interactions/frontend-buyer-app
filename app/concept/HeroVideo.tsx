"use client";

import { useEffect, useRef } from "react";

/* The hero's moving background. The sharp poster is already on screen under it, so the video is never needed to show the page: it loads lazily, after the
   page has finished and the browser is idle, and it fades in over the poster only once it is really playing (so there is no soft first frame and no swap
   to a blurrier picture). On a data saver or a slow connection it is skipped and the poster stays. */
export default function HeroVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const c = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (c?.saveData || (c?.effectiveType && /^(slow-2g|2g|3g)$/.test(c.effectiveType))) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let stopped = false;
    const on = () => { if (!stopped && v.currentTime > 0.05) v.dataset.on = "1"; };
    const start = () => {
      if (stopped) return;
      v.src = "/hero-bg.mp4";
      v.addEventListener("timeupdate", on);
      v.play().catch(() => {});
    };
    const idle = () => {
      const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number };
      if (w.requestIdleCallback) w.requestIdleCallback(start, { timeout: 4000 }); else window.setTimeout(start, 1500);
    };
    if (document.readyState === "complete") idle(); else window.addEventListener("load", idle, { once: true });
    return () => { stopped = true; v.removeEventListener("timeupdate", on); window.removeEventListener("load", idle); };
  }, []);
  return <video ref={ref} className="n-video" muted loop playsInline preload="none" poster="/hero-bg.jpg" aria-hidden />;
}
