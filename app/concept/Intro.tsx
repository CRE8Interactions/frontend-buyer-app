"use client";

import { useEffect } from "react";

/* Controller for the loader that app/concept/layout.tsx puts first in the HTML. It lifts the cover once the hero
   video is actually playing AND the animation has been visible for at least BEAT ms (so it never flashes). A repeat visit
   in the same session with the video already buffered skips it. MAX caps a bad connection; with no video
   (reduced motion, error) it leaves after a short beat. Renders nothing. */
const BEAT = 1000;
const MAX = 15000; // only a safety net for a dead connection; normally the cover waits for the page itself

export default function Intro() {
  useEffect(() => {
    (window as unknown as { __ntGo?: () => void }).__ntGo?.(); // the cover may have been rebuilt by hydration: draw the animation on the current one
    const el = document.getElementById("n-intro");
    if (!el || el.dataset.s !== "on") return;
    const v = document.querySelector<HTMLVideoElement>(".n-video");
    /* on a phone the cover does not wait for the video: the poster is already there, and a 2.5 MB video over a mobile connection is what kept the screen black for seconds */
    const noVideo = true; // the hero video loads lazily after the page and fades in over the poster: the cover never waits for it
    let seen = false;
    try { seen = sessionStorage.getItem("concept-intro") === "1"; sessionStorage.setItem("concept-intro", "1"); } catch {}

    let closed = false, videoOk = false, timer = 0;
    const shownAt = () => (el.dataset.lottie ? ((window as unknown as { __ntShown?: number }).__ntShown ?? performance.now()) : 0);
    const close = () => {
      if (closed) return;
      closed = true; clearTimeout(timer); clearTimeout(maxT); mo.disconnect();
      el.dataset.s = "out";
      window.setTimeout(() => { el.dataset.s = "off"; }, 700);
    };
    /* the page underneath is ready when: fonts are in and the images in the first screen (plus the hero poster) are decoded */
    let pageOk = false;
    const imgs = () => [...document.images].filter((i) => { const r = i.getBoundingClientRect(); return r.top < window.innerHeight && r.bottom > 0 && !i.closest("#n-intro"); });
    const waitPage = async () => {
      try { await document.fonts?.ready; } catch {}
      const jobs = imgs().map((i) => i.decode().catch(() => {}));
      if (v?.poster) jobs.push(new Promise<void>((r) => { const im = new Image(); im.onload = im.onerror = () => r(); im.src = v.poster; }));
      await Promise.all(jobs);
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      pageOk = true; check();
    };
    waitPage();
    const check = () => {
      if (closed || !videoOk || !pageOk) return;
      const at = shownAt();
      if (!at) return; // wait until the animation is actually on screen
      clearTimeout(timer);
      timer = window.setTimeout(close, Math.max(0, BEAT - (performance.now() - at)));
    };
    const mo = new MutationObserver(check);
    mo.observe(el, { attributes: true, attributeFilter: ["data-lottie"] });
    const maxT = window.setTimeout(close, MAX);

    const ready = () => { if (videoOk) return; videoOk = true; check(); };
    // "ready" means the video is actually playing frames (not just able to play), so the cover never lifts on a
    // frozen first frame. requestVideoFrameCallback fires when a frame is really presented.
    const isPlaying = () => !!v && !v.paused && v.currentTime > 0.05 && v.readyState >= 3;
    const tick = () => { if (isPlaying()) ready(); else if (!closed && !videoOk) v?.requestVideoFrameCallback?.(tick); };
    if (noVideo) { videoOk = true; }
    else if (v) {
      if (isPlaying() && seen) ready(); // repeat visit, already running (still waits for the page)
      else {
        v.addEventListener("playing", tick);
        v.addEventListener("timeupdate", tick);
        v.addEventListener("error", ready, { once: true });
        v.play?.().catch(() => ready()); // autoplay refused (e.g. low-power mode): nothing to wait for
        tick();
      }
    }
    return () => { clearTimeout(timer); clearTimeout(maxT); mo.disconnect(); v?.removeEventListener("playing", tick); v?.removeEventListener("timeupdate", tick); v?.removeEventListener("error", ready); };
  }, []);
  return null;
}
