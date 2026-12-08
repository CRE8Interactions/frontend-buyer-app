"use client";

import { useEffect, useRef, type ComponentProps, type CSSProperties } from "react";
import { Drawer as HairlineDrawer } from "@lucasmarkes/hairline/react";

/**
 * hairline, wearing our theme. The Drawer figure from @lucasmarkes/hairline (MIT), its palette mapped
 * to the site's tokens so it follows light and dark. A `style` you pass wins over the mapping.
 * A filing cabinet of three drawers: the pointer's height picks one, it slides out, and inside are two dividers and nothing between them.
 * Docs: https://hairline.lucasmarkes.com
 *
 * `auto` keeps it alive without a pointer: every ~1.6 s it "hovers" the next drawer (top, middle, bottom, middle), holding it fully open exactly
 * as a real hover does (the package's own `play` only brushes each drawer briefly, so it opens less). A real pointer or touch takes over at once
 * and the loop resumes a moment after it leaves. Off under reduced motion and while the tab or figure is not visible.
 */
const tokens = {
  "--hairline-plate": "var(--background)",
  "--hairline-hi": "var(--foreground)",
  "--hairline-edge": "var(--muted-foreground)",
  "--hairline-mid": "color-mix(in oklab, var(--muted-foreground) 55%, var(--background))",
  "--hairline-lo": "var(--border)",
} as CSSProperties;

/* the height, in the figure's 400 x 320 drawing, of the top, middle and bottom drawer fronts */
const STOPS = [118, 150, 206, 150];

export default function Drawer({ style, auto, ...props }: ComponentProps<typeof HairlineDrawer> & { auto?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!auto || !el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let hand = false, visible = true, i = 0;
    let resume = 0;
    const fire = () => {
      const r = el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse", clientX: r.left + r.width / 2, clientY: r.top + (STOPS[i++ % STOPS.length] / 320) * r.height }));
    };
    const onMove = (e: Event) => { if (e.isTrusted) { hand = true; clearTimeout(resume); } };
    const onLeave = (e: Event) => { if (e.isTrusted) { clearTimeout(resume); resume = window.setTimeout(() => { hand = false; i = 0; }, 1400); } };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerdown", onMove);
    el.addEventListener("pointerleave", onLeave);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(el);
    const first = window.setTimeout(() => { if (!hand && visible && !document.hidden) fire(); }, 900);
    const loop = window.setInterval(() => { if (!hand && visible && !document.hidden) fire(); }, 1600);
    return () => {
      clearTimeout(first); clearTimeout(resume); clearInterval(loop); io.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerdown", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [auto]);

  return <HairlineDrawer ref={ref} style={{ ...tokens, ...style }} {...props} />;
}
