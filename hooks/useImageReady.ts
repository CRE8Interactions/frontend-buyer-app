"use client";

import { useEffect, useState } from "react";

/* True once the image at `url` has been downloaded and decoded (or has failed, or five seconds have passed, so a bad image never holds a page back). Use it to keep a picture and what is
   drawn on top of it back until both can appear in the same frame, instead of the overlay showing first and the picture popping in behind it. */
export function useImageReady(url?: string | null): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    if (!url) return;
    let live = true;
    const done = () => { if (live) setReady(true); };
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    const t = window.setTimeout(done, 5000);
    (img.decode ? img.decode() : new Promise<void>((resolve) => { img.onload = () => resolve(); img.onerror = () => resolve(); })).then(done, done);
    return () => { live = false; window.clearTimeout(t); };
  }, [url]);
  return ready;
}
