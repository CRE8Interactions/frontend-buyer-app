"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import AiGlow from "./AiGlow";

/* "AI-powered pricing based on real demand", played once when the card scrolls into view: the edge of the whole card lights up
   like the AI is working (AiGlow, a colorful WebGL comet that then fades out), then the Premium Floor price rolls from
   $32 to $96 while a small price tag pops a neutral +$64 pill lands, and the status line flips to "Price updated". It stays as the finished picture. Reduced motion
   shows the end state. AiGlow is positioned against .n-card (relative, overflow hidden). CSS: .aiv. */
const SPARKLE = "M12 2c.7 5.2 3.1 7.6 8.3 8.3.9.1.9 1.3 0 1.4-5.2.7-7.6 3.1-8.3 8.3-.1.9-1.3.9-1.4 0-.7-5.2-3.1-7.6-8.3-8.3-.9-.1-.9-1.3 0-1.4C7.5 9.6 9.9 7.2 10.6 2c.1-.9 1.3-.9 1.4 0Z";
const EASE = [0.22, 1, 0.36, 1] as const;
const T_ROLL = 2.4, T_DELTA = 3.8, T_WORK = 5.6; // seconds from the card coming into view

function Digit({ from, to, delay, quick, show }: { from: number; to: number; delay: number; quick: boolean; show: boolean }) {
  // two stacked 0-9 columns, so the ones digit can spin past 9 and wrap
  return (
    <span className="aiv-d">
      <motion.span
        initial={{ y: `${-from}em` }}
        animate={{ y: show ? `${-to}em` : `${-from}em` }}
        transition={quick ? { duration: 0 } : { duration: 1.1, delay, ease: EASE }}
      >
        {Array.from({ length: 20 }, (_, k) => <i key={k}>{k % 10}</i>)}
      </motion.span>
    </span>
  );
}

export default function AiViz() {
  const root = useRef<HTMLDivElement>(null);
  const reduce = !!useReducedMotion();
  const seen = useInView(root, { amount: 0.4, once: true });
  const show = seen || reduce;
  const [working, setWorking] = useState(false);
  useEffect(() => {
    if (!show || reduce) return;
    setWorking(true);
    const t = setTimeout(() => setWorking(false), T_WORK * 1000);
    return () => clearTimeout(t);
  }, [show, reduce]);
  const spring = (delay: number, stiffness = 420, damping = 16) => (reduce ? { duration: 0 } : { delay, type: "spring" as const, stiffness, damping });

  return (
    <div ref={root} className="pv aiv" role="img" aria-label="The AI works through demand, then raises the Premium Floor price from $32 to $96 per seat, up $64">
      <AiGlow active={working} />

      <div className="aiv-in" aria-hidden="true">
        <div className="aiv-head">
          <span className="aiv-title">
            <span className="aiv-logo"><svg viewBox="0 0 24 24" fill="currentColor"><path d={SPARKLE} /></svg></span>
            AI pricing
          </span>
          <motion.span key={working ? "work" : "done"} className="aiv-status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : 0.4 }}>
            <i className={working ? "aiv-dot is-work" : "aiv-dot"} />
            {working ? "Analyzing demand" : "Price updated"}
          </motion.span>
        </div>

        <div className="aiv-price">
          <span className="aiv-label">Premium Floor</span>
          <span className="aiv-row">
            <span className="aiv-money">
              $
              <Digit from={3} to={9} delay={T_ROLL} quick={reduce} show={show} />
              <Digit from={2} to={16} delay={T_ROLL + 0.1} quick={reduce} show={show} />
            </span>
            <span className="aiv-per">per seat</span>
            <motion.span
              className="aiv-delta"
              initial={{ opacity: 0, scale: 0.6, y: 6 }}
              animate={show ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.6, y: 6 }}
              transition={spring(T_DELTA)}
            >
              <svg viewBox="0 0 12 12" width="11" height="11"><path d="M6 10V2M2.5 5.5L6 2l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              $64
            </motion.span>
          </span>
        </div>
      </div>
    </div>
  );
}
