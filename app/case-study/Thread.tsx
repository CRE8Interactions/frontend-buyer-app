"use client";

import { useEffect, useRef } from "react";

/* The partners' quotes set as a conversation. Each voice is a message in a thread, the partner on the left and a Blocktickets voice on the right, like a chat: a typing indicator shows
   where the next message will land, then the bubble arrives with its key phrase marked. It plays once, when the top of the thread has come well into view (on a phone the thread is taller than the screen, so it cannot wait for the whole of it).
   Every bubble takes its space from the start, so nothing shifts while it plays. Under prefers-reduced-motion (or without scripts) all the
   messages are simply there. The words are the partners' own quotes, unchanged; only their order and the chat frame are ours. */
export type Voice = { name: string; img: string; role: string; pre: string; hl: string; post: string; own?: boolean };

export default function Thread({ items, team }: { items: Voice[]; team: string }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) { el.dataset.on = "1"; return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.dataset.on = "1"; io.disconnect(); } }, { threshold: 0, rootMargin: "0px 0px -30% 0px" });
    io.observe(el);
    const t = setTimeout(() => { el.dataset.on = "1"; }, 8000); // a page that never gets frames still ends with every message shown
    return () => { io.disconnect(); clearTimeout(t); };
  }, []);

  return (
    <div className="th" ref={root} data-on="0">
      <div className="th-bar">
        <span className="th-faces" aria-hidden>
          {items.map((v) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={v.name} src={v.img} alt="" loading="lazy" decoding="async" />
          ))}
        </span>
        <div className="th-who">
          <b>{team}</b>
          <span><i aria-hidden />In their words</span>
        </div>
      </div>
      <ol className="th-list">
        {items.map((v, k) => (
          <li key={v.name} className="th-msg" data-side={v.own ? "r" : "l"} style={{ ["--k" as string]: k }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="th-av" src={v.img} alt={v.name} loading="lazy" decoding="async" />
            <div className="th-col">
              <p className="th-name"><b>{v.name}</b><span>{v.role}</span></p>
              <div className="th-slot">
                <span className="th-typing" aria-hidden><i /><i /><i /></span>
                <blockquote className="th-bub">
                  {v.pre}<mark>{v.hl}</mark>{v.post}
                </blockquote>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
