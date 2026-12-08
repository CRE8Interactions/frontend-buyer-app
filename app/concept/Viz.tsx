import type { CSSProperties } from "react";

/* Small product-UI illustrations for the two text cards in the bento. Plain markup: the card's Reveal adds `.in`,
   and the CSS in styles.ts (.cv) rises the rows once and fades the bottom edge into the card. */
const at = (i: number) => ({ "--i": i }) as CSSProperties;

export function FanViz() {
  return (
    <div className="cv" role="img" aria-label="A fan profile: Jordan Miller, season member since 2019, 38 of 41 games attended, 6 renewals in a row">
      <div className="cv-win" aria-hidden="true">
        <div className="cv-who cv-i" style={at(0)}>
          <span className="cv-av">JM</span>
          <div><b>Jordan Miller</b><small>Season member since 2019</small></div>
          <span className="cv-tag">Loyal</span>
        </div>
        <div className="cv-kv cv-i" style={at(1)}><span>Games attended</span><b>38 of 41</b></div>
        <div className="cv-kv cv-i" style={at(2)}><span>Renewals in a row</span><b>6</b></div>
        <div className="cv-kv cv-i" style={at(3)}><span>Lifetime spend</span><b>$4,820</b></div>
        <div className="cv-kv cv-i" style={at(4)}><span>Favorite section</span><b>113</b></div>
      </div>
    </div>
  );
}

const REQS: { who: string; note: string; ok: boolean }[] = [
  { who: "Verified fan", note: "Section 113 · 2 seats", ok: true },
  { who: "Automated traffic", note: "412 requests per minute", ok: false },
  { who: "Verified fan", note: "Section 205 · 4 seats", ok: true },
  { who: "Automated traffic", note: "Repeated checkout attempts", ok: false },
  { who: "Verified fan", note: "Section 118 · 2 seats", ok: true },
];

export function BotViz() {
  return (
    <div className="cv" role="img" aria-label="Incoming requests during an on-sale: verified fans are allowed through, automated traffic is blocked">
      <div className="cv-win" aria-hidden="true">
        {REQS.map((r, i) => (
          <div key={i} className={`cv-req cv-i${r.ok ? "" : " is-bot"}`} style={at(i)}>
            <div><b>{r.who}</b><small>{r.note}</small></div>
            <span className={`cv-tag ${r.ok ? "is-ok" : "is-no"}`}>{r.ok ? "Allowed" : "Blocked"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
