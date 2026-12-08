"use client";

import * as React from "react";

/* The receipt prints out of the drawer. A graphite cutter bar with a row of serrated teeth runs across the top (the slot of a thermal printer), the slip feeds out of it a line at a time,
   and the Download key tears it off along the cutter: the slip comes away with a ragged top edge, drops out of the drawer, and the next copy prints. Only the slot and the paper are
   drawn, not a printer. Inspired by Louis Studios' Thermal Printer (21st.dev); it is DOM and CSS, the paper moves with the Web Animations API, and under reduced motion the slip
   simply appears and goes with no movement. */

export type PrinterHandle = {
  /** Tears the slip at the cutter. `onCut` fires at the moment of the cut (start the download there); the promise settles once the slip has left. */
  tear: (onCut: () => void) => Promise<void>;
};

const ZIG = 8; // depth of the ragged edge, px
const STEP = 26; // a "line" of paper, px: the feed moves in steps this tall

/** the slip's outline: straight at the top while it hangs from the cutter, ragged there once torn, and always ragged along the bottom (where thermal paper is torn off the roll) */
function outline(w: number, torn: boolean) {
  const n = Math.max(2, Math.round(w / 16));
  const p = w / n;
  const pts: string[] = [];
  if (torn) {
    pts.push("0px 0px");
    for (let i = 0; i < n; i++) pts.push(`${(i + 0.5) * p}px ${ZIG}px`, `${(i + 1) * p}px 0px`);
  } else pts.push("0px 0px", `${w}px 0px`);
  pts.push(`${w}px calc(100% - ${ZIG}px)`);
  for (let i = n; i > 0; i--) pts.push(`${(i - 0.5) * p}px 100%`, `${(i - 1) * p}px calc(100% - ${ZIG}px)`);
  return `polygon(${pts.join(",")})`;
}

export const ReceiptPrinter = React.forwardRef<PrinterHandle, {
  children: React.ReactNode;
  /** change it to print the slip again */
  printKey: number;
  reduced?: boolean;
  /** called when the state changes: printing, ready to tear, or torn off */
  onState?: (s: "printing" | "ready" | "torn") => void;
  /** the status light and the word beside it */
  className?: string;
}>(function ReceiptPrinter({ children, printKey, reduced = false, onState, className }, ref) {
  const paperRef = React.useRef<HTMLDivElement>(null);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const [size, setSize] = React.useState({ w: 0, h: 0 });
  const [state, setState] = React.useState<"printing" | "ready" | "torn">("printing");
  const set = React.useCallback((s: "printing" | "ready" | "torn") => { setState(s); onState?.(s); }, [onState]);

  React.useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const read = () => setSize({ w: el.offsetWidth, h: el.offsetHeight });
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [printKey]);

  /* a new slip starts printing; under reduced motion it is simply there */
  React.useEffect(() => {
    set(reduced ? "ready" : "printing");
    /* a new slip comes out at the cutter, which is at the top: bring the drawer back up to watch it */
    if (printKey > 0) bodyRef.current?.closest<HTMLElement>("[data-slot=sheet-body],[data-slot=drawer-body]")?.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }, [printKey, reduced, set]);

  const lines = Math.max(4, Math.ceil(size.h / STEP));
  const secs = Math.min(2.4, lines * 0.07);
  const torn = state === "torn";

  React.useImperativeHandle(ref, () => ({
    tear: async (onCut) => {
      const el = paperRef.current;
      if (!el || state === "torn") { onCut(); return; }
      /* the cut is at the cutter, at the top: if the drawer is scrolled down, go back up first so the tear is seen */
      const sc = el.closest<HTMLElement>("[data-slot=sheet-body],[data-slot=drawer-body]");
      if (sc && sc.scrollTop > 24 && !reduced) {
        sc.scrollTo({ top: 0, behavior: "smooth" });
        await new Promise((r) => window.setTimeout(r, 360));
      }
      set("torn");
      onCut();
      if (reduced) return;
      await new Promise<void>((resolve) => {
        const a = el.animate(
          [
            { transform: "translateY(0) rotate(0deg)", opacity: 1, offset: 0 },
            { transform: "translateY(14px) rotate(-1.2deg)", opacity: 1, offset: 0.16 },
            { transform: `translateY(${Math.max(900, window.innerHeight)}px) rotate(-9deg)`, opacity: 0, offset: 1 },
          ],
          { duration: 950, easing: "cubic-bezier(.45,0,.9,.6)", fill: "forwards" },
        );
        a.onfinish = () => resolve();
        a.oncancel = () => resolve();
      });
    },
  }), [reduced, set, state]);

  return (
    <div className={`relative isolate ${className ?? ""}`}>
      <style>{`@keyframes bt-feed{from{transform:translateY(-100%)}to{transform:translateY(0)}}
@media print{.bt-slot{display:none!important}.bt-paper{transform:none!important;animation:none!important;clip-path:none!important}}`}</style>

      {/* the paper hangs from the top of the drawer's body, clipped above that edge so it comes out from behind it. Over its top edge, the width of the paper, run the cutter's teeth in
          the drawer's own colour and nothing else: no bar, no gradient. They hide the paper's first few pixels except in the gaps between them, so what you see is the paper's white cut
          into a row of points. */}
      <div className="relative [clip-path:inset(0_-100vw_-100vh_-100vw)]">
        <div className="relative mx-auto w-full max-w-[500px] px-5">
          <svg aria-hidden className="bt-slot pointer-events-none absolute left-5 top-0 z-20 block select-none [:root[data-nt=light]_&]:[filter:drop-shadow(0_2px_1.5px_rgb(0_0_0/0.28))]" style={{ width: "calc(100% - 2.5rem)" }} height="7" preserveAspectRatio="none">
            <defs>
              <pattern id="bt-teeth" width="9" height="7" patternUnits="userSpaceOnUse">
                <polygon points="0,0 9,0 4.5,7" style={{ fill: "var(--h-overlay)" }} />
              </pattern>
            </defs>
            <rect width="100%" height="7" fill="url(#bt-teeth)" />
          </svg>
          {/* on the light drawer (white, like the teeth) a soft shadow is what shows the cutout and the paper's edge; the dark drawer needs none */}
          <div className="[:root[data-nt=light]_&]:[filter:drop-shadow(0_6px_12px_rgb(0_0_0/0.13))]">
          <div
            key={printKey}
            ref={paperRef}
            className="bt-paper will-change-transform"
            onAnimationEnd={(e) => { if (e.animationName === "bt-feed") set("ready"); }}
            style={{
              clipPath: size.w ? outline(size.w, torn) : undefined,
              animation: reduced || !size.h ? undefined : `bt-feed ${secs}s steps(${lines}, end) both`,
            }}
          >
            <div ref={bodyRef} className="pb-2">{children}</div>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
});
