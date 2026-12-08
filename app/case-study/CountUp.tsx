"use client";

import { useEffect, useRef } from "react";

/* A big figure that counts up the first time it scrolls into view. "$75K+" counts 75 under a fixed "$" and "K+"; "<60s" counts 60 under "<" and "s".
   The server renders the finished figure, so there is no layout shift and nothing is missing without scripts. The count writes straight into the
   number's text node (no state, no re-render) and only runs when the visitor allows motion. */
const PARTS = /^([^\d]*)(\d+(?:\.\d+)?)(.*)$/;

export default function CountUp({ value, className = "" }: { value: string; className?: string }) {
  const m = PARTS.exec(value);
  const root = useRef<HTMLSpanElement>(null);
  const num = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = root.current, out = num.current, parts = PARTS.exec(value);
    if (!el || !out || !parts) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const target = Number(parts[2]);
    const decimals = parts[2].includes(".");
    const write = (v: number) => { out.textContent = decimals ? v.toFixed(1) : String(Math.round(v)); };
    let raf = 0;
    write(0);
    const run = () => {
      const t0 = performance.now();
      const step = (t: number) => {
        const p = Math.min(1, Math.max(0, (t - t0) / 1600));
        write(target * (1 - Math.pow(1 - p, 4)));
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); run(); } }, { threshold: 0.4 });
    io.observe(el);
    /* a page that never gets frames (hidden tab) still ends on the real figure */
    const safety = setTimeout(() => write(target), 8000);
    return () => { io.disconnect(); cancelAnimationFrame(raf); clearTimeout(safety); write(target); };
  }, [value]);

  if (!m) return <span className={className}>{value}</span>;
  const [, pre, n, post] = m;
  return (
    <span ref={root} className={className} aria-label={value}>
      <span aria-hidden>{pre}<span ref={num}>{n}</span><span className="cs-unit">{post}</span></span>
    </span>
  );
}
