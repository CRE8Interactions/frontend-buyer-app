import { TEAMS } from "@/app/[slug]/teams";

/* The team's own sign-in background: its next home games as ticket stubs drifting past, each with the opponent's crest, over a wash of the team colour. */
const ROWS = 5;

export default function TeamWall({ slug }: { slug: string }) {
  const t = TEAMS[slug];
  const games = (t?.featured ?? []).filter((g) => g.opp);
  if (!t || games.length === 0) return null;
  return (
    <div className="lg-wall lg-team-wall" aria-hidden inert>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={t.logo} alt="" className="lg-team-mark" />
      <div className="lg-tilt">
        {Array.from({ length: ROWS }, (_, r) => {
          const n = games.length, list = [...games.slice(r % n), ...games.slice(0, r % n)];
          return (
            <div key={r} className="lg-row" style={{ ["--dir" as string]: r % 2 ? 1 : -1, ["--dur" as string]: `${70 + r * 9}s`, ["--off" as string]: `-${(r % 2 ? 0.5 : 0.1) / n * (70 + r * 9)}s` }}>
              {[0, 1].map((k) => (
                <div key={k} className="lg-track">
                  {[...list, ...list].map((g, i) => (
                    <div key={i} className="lg-stub lg-team-stub">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={g.opp} alt="" className="lg-team-opp" />
                      <span className="lg-info"><strong>{g.head}</strong><small>{g.date} · {g.venue}</small></span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
