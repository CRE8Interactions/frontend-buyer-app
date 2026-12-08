"use client";

import { useState } from "react";
import Button from "@/components/atoms/Button";

/* The team as a row of lockers. Every locker holds one shirt on a hanger, all cut the same, in the colour of the person's group, with the first name over the number on
   the back. The doors stand open. Pick a group and every other locker swings its door shut, one after another; pick Everyone and they all open again.
   The last locker is empty, with a hanger and a name plate waiting. */
export type Person = { name: string; role: string; g: "build" | "grow" | "ops" };

const GROUPS = [
  { id: "all", label: "Everyone" },
  { id: "build", label: "Engineering & product" },
  { id: "grow", label: "Growth & partnerships" },
  { id: "ops", label: "Operations & success" },
] as const;

const TEE = "M32 10 L46 5 Q60 25 74 5 L88 10 L116 34 L104 56 L90 47 C91 75 90 100 90 122 Q90 128 84 128 L36 128 Q30 128 30 122 C30 100 29 75 30 47 L16 56 L4 34 Z";

function Shirt({ children, empty }: { children?: React.ReactNode; empty?: boolean }) {
  return (
    <svg viewBox="0 -22 120 156" aria-hidden="true">
      <path className="hook" d="M60 -2 V-9 Q60 -18 67 -18 Q73 -18 73 -12" />
      <path className="hanger" d="M60 -2 L20 14 Q13 17 20 18 H100 Q107 17 100 14 Z" style={{ opacity: empty ? 1 : 0 }} />
      {!empty && (
        <>
          <path className="body" d={TEE} />
          <g clipPath="url(#jr-body)">
            <rect x="0" y="0" width="120" height="134" fill="url(#jr-mesh)" />
            <path className="band" d="M0 118H120M0 124H120" />
            <path className="fold" d="M33 52 Q41 64 36 84 M87 52 Q79 66 84 86 M44 119 Q60 112 77 120 M50 30 Q46 50 52 66" />
            <rect x="0" y="0" width="120" height="134" fill="url(#jr-shade)" />
            <rect x="0" y="0" width="120" height="134" fill="url(#jr-sheen)" />
          </g>
          <path className="seam" d="M32 10 Q40 30 30 47 M88 10 Q80 30 90 47 M46 5 L32 10 M74 5 L88 10" />
          <path className="trim" d="M4 34 L16 56 M116 34 L104 56 M9.5 29 L21.5 51 M110.5 29 L98.5 51" />
          <path className="collar" d="M46 5 Q60 25 74 5" />
          <path className="collar in" d="M49 6 Q60 22 71 6" />
        </>
      )}
      {children}
    </svg>
  );
}

export default function Lineup({ people }: { people: Person[] }) {
  const [f, setF] = useState<(typeof GROUPS)[number]["id"]>("all");
  const count = (id: string) => (id === "all" ? people.length : people.filter((p) => p.g === id).length);
  const everyone = [...people.map((p) => ({ ...p, key: p.name })), { name: "Your name here", role: "This spot is open", g: "open" as const, key: "open" }];
  return (
    <div className="os-lineup">
      <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute" }}>
        <defs>
          <path id="jr-arc" d="M33 42 Q60 30 87 42" />
          <mask id="jr-em" maskUnits="objectBoundingBox" maskContentUnits="objectBoundingBox" x="0" y="0" width="1" height="1" style={{ maskType: "alpha" }}>
            <image href="/blocktickets-emblem-navy.svg" x="0" y="0" width="1" height="1" preserveAspectRatio="xMidYMid meet" />
          </mask>
          <clipPath id="jr-body"><path d={TEE} /></clipPath>
          <pattern id="jr-mesh" width="3" height="3" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r=".7" fill="#000" opacity=".13" /></pattern>
          <linearGradient id="jr-sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".2" /><stop offset=".45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".12" /></linearGradient>
          <linearGradient id="jr-shade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#000" stopOpacity=".18" /><stop offset=".25" stopColor="#000" stopOpacity="0" />
            <stop offset=".6" stopColor="#fff" stopOpacity=".1" /><stop offset="1" stopColor="#000" stopOpacity=".22" />
          </linearGradient>
        </defs>
      </svg>
      <div className="os-chips" role="group" aria-label="Show the team by group">
        {GROUPS.map((g) => (
          <Button key={g.id} variant={f === g.id ? "primary" : "secondary"} size="sm" aria-pressed={f === g.id} onClick={() => setF(g.id)}>
            {g.label}<small className="os-cnt">{count(g.id)}</small>
          </Button>
        ))}
      </div>
      <ol className="os-rack">
        {everyone.map((p, i) => {
          const empty = p.g === "open";
          const shut = f !== "all" && (empty || p.g !== f);
          const first = p.name.split(" ")[0].toUpperCase();
          return (
            <li key={p.key} className={`os-lk g-${p.g}${shut ? " shut" : ""}`} style={{ ["--j" as string]: i }} aria-label={`${p.name}, ${p.role}`}>
              <div className="os-cab" aria-hidden="true">
                <span className="os-vent" />
                <span className="os-in">
                  <Shirt empty={empty}>
                    {!empty && (
                      <>
                        <text className="nm" style={{ fontSize: Math.min(11.5, 54 / (1.05 * first.length)) }}><textPath href="#jr-arc" startOffset="50%" textAnchor="middle">{first}</textPath></text>
                        <text className="no" x="60" y="84" textAnchor="middle" textLength={48} lengthAdjust="spacingAndGlyphs">{String(i + 1).padStart(2, "0")}</text>
                        <rect className="em" x="51" y="94" width="18" height="20" mask="url(#jr-em)" />
                      </>
                    )}
                    {empty && <text className="no" x="60" y="86" textAnchor="middle">?</text>}
                  </Shirt>
                </span>
                <span className="os-door"><span className="os-vent" /><i /></span>
              </div>
              <div className="os-plate-j"><b>{p.name}</b><span>{p.role}</span></div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
