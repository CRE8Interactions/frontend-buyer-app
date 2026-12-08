import { notFound } from "next/navigation";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Nav from "../../concept/Nav";
import Footer from "../../concept/Footer";
import Reveal from "../../concept/Reveal";
import TextReveal from "../../concept/TextReveal";
import Stories from "../../concept/Stories";
import CubesCta from "../../concept/CubesCta";
import { CSS } from "../../concept/styles";
import ThemeInit from "../../our-story/ThemeInit";
import Button from "@/components/atoms/Button";
import { STUDIES, getStudy, type IconKey } from "../cases";
import { CS_CSS } from "../styles";
import CountUp from "../CountUp";
import Thread from "../Thread";
import { fitBrandedTitle, pageMetadata } from "@/lib/seo";

/* /case-study/[slug] is set in the landing page's own language: the same hero card, the pinned text that lights up as you scroll, the dark
   results card, the sticky list of reasons, the photo stories, the big quote stage and the cube closing. Nothing here is invented layout;
   the page only supplies the study's words in that order. Its few extra rules live in ../styles.ts. */
const sans = Geist({ subsets: ["latin"], display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], display: "swap" });

/* the browser bar takes the page's top colour in each scheme */
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0B0C" },
  ],
};

export function generateStaticParams() {
  return STUDIES.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const s = getStudy(slug);
  if (!s) {
    return pageMetadata({
      title: "Case Study | Blocktickets",
      description: "See how teams and venues grow with Blocktickets.",
      path: `/case-study/${slug}/`,
    });
  }
  return pageMetadata({
    title: fitBrandedTitle(`${s.team} Case Study`),
    description: s.sub,
    path: `/case-study/${s.slug}/`,
    image: s.img,
    type: "article",
    ogHeadline: s.team,
    subtitle: "Case study",
    cta: "Read Story",
  });
}

const Arrow = () => (
  <svg aria-hidden viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8h10M9 4l4 4-4 4" /></svg>
);

const pad = (n: number) => String(n + 1).padStart(2, "0");

/* number of lights in the hero chip's orbiting trail, the same chip the landing hero wears */
const TRAIL = 150;

/* the small label above each outcome card, from the kind of result it is */
const KIND: Record<IconKey, string> = { bolt: "Speed", ticket: "Fans", trend: "Revenue", money: "Revenue", chart: "Data", phone: "Mobile" };

/* the same one-line results the landing page's story cards carry, so a card reads the same on both pages */
const CARD: Record<string, { org: string; r: string; b: number }> = {
  "niagara-icedogs": { org: "Niagara IceDogs · OHL", r: "90% faster season-ticket exchanges for staff and fans.", b: 1 },
  "des-moines-buccaneers": { org: "Des Moines Buccaneers · USHL", r: "Group sales reinvented with self-serve seat selection.", b: 1 },
  "nm-state": { org: "NM State Athletics · Conference USA", r: "From paper tickets to fully digital entry across all athletics.", b: 1.18 },
};

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = getStudy(slug);
  if (!s) notFound();

  /* the pinned text: the intro, then the study's headline claim with its last words lit green */
  const claim = `${s.challengeTitle}.`;
  const cw = claim.split(" ");
  const accent = cw.slice(cw.length >= 5 ? -2 : -1).join(" ");

  const ctaWords = s.cta.title.split(" ");
  const lead = ctaWords.slice(0, -2).join(" ");
  const tail = ctaWords.slice(-2).join(" ");

  const others = STUDIES.filter((x) => x.slug !== s.slug).map((o) => ({
    slug: o.slug,
    org: CARD[o.slug]?.org ?? o.team,
    r: CARD[o.slug]?.r ?? o.title,
    img: o.img,
    logo: o.logo,
    b: CARD[o.slug]?.b ?? 1,
  }));

  const quotes = s.quotes.map((q) => {
    const at = q.q.indexOf(q.hl);
    return { name: q.name, img: q.photo, role: q.role, pre: q.q.slice(0, at), hl: q.hl, post: q.q.slice(at + q.hl.length), own: /blocktickets/i.test(q.role) };
  });

  return (
    <div className={`n cs-page ${sans.className}`} style={{ ["--font-mono-n" as string]: mono.style.fontFamily }}>
      <style dangerouslySetInnerHTML={{ __html: CSS + CS_CSS }} />
      <ThemeInit />
      <Nav />

      <main>
        {/* HERO: the landing's hero card, with the team's mark given real size */}
        <section className="n-hero">
          <div className="n-hero-card" data-nav-surface="dark">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.img} alt="" decoding="async" fetchPriority="high" />
            <div className="n-hero-shade" />
            <div className="n-hero-body">
              <Reveal>
                <span className="cs-logo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.logo} alt={s.team} />
                </span>
                <p className="n-chip">
                  <span className="n-trail" aria-hidden style={{ ["--lag" as string]: `${((0.75 * 7.5) / TRAIL).toFixed(4)}s` }}>
                    {Array.from({ length: TRAIL }, (_, n) => TRAIL - 1 - n).map((k) => (
                      <i key={k} style={{ ["--k" as string]: k, ["--o" as string]: Math.pow(1 - k / TRAIL, 1.9).toFixed(3), ["--s" as string]: `${(7 - 5.4 * Math.pow(k / TRAIL, 0.85)).toFixed(2)}px`, ["--c" as string]: k < 5 ? "236,255,222" : "166,231,115" }} />
                    ))}
                  </span>
                  {s.eyebrow}
                </p>
                <h1 className="n-h1 cs-h1">{s.title}</h1>
              </Reveal>
              <Reveal delay={120} className="n-hero-copy">
                <p>{s.sub}</p>
                <div className="n-row">
                  <Button href="/sell-with-us">Schedule a discovery call <Arrow /></Button>
                  <Button href="#story" variant="glass">Read the story</Button>
                </div>
              </Reveal>
            </div>
            <dl className="cs-stock">
              {s.meta.map((m) => (
                <div key={m.k}>
                  <dt>{m.k}</dt>
                  <dd>{m.v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* THE CHALLENGE: pinned text that lights up word by word as you scroll */}
        <section id="story" data-chapter="The challenge" className="n-sec n-fb">
          <Reveal className="n-card n-pt">
            <TextReveal pill="The challenge" accent={accent} paras={[s.challengeIntro, claim]} />
          </Reveal>
        </section>

        {/* THE RESULT: the landing's dark results card */}
        {s.metrics && (
          <section data-chapter="The result" className="n-outsec">
            <Reveal className="n-card n-card-dark n-out">
              <div className="n-wrap n-wrap-flush">
                <div className="n-out-head">
                  <div>
                    <h2 className="n-h2" style={{ maxWidth: "16ch" }}>The result, in numbers</h2>
                  </div>
                  <span className="cs-logo cs-logo-s">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.logo} alt="" />
                  </span>
                </div>
                <div className="cs-res" data-n={s.metrics.length}>
                  {s.metrics.map((m) => (
                    <div key={m.label} className="cs-rc">
                      <CountUp value={m.val} className="cs-rnum" />
                      <p>{m.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>
          </section>
        )}

        {/* BEFORE AND AFTER: the landing's sticky heading beside a list of cards */}
        <section data-chapter="Then and now" className="n-sec">
          <div className="n-wrap n-sw">
            <Reveal>
              <h2 className="n-h2">What changed for {s.team}</h2>
              <p className="n-lede" style={{ marginTop: 20, maxWidth: "30ch" }}>Where they started, and what replaced it.</p>
            </Reveal>
            <ol className="n-sw-list">
              {s.beforeAfter.map((p, i) => (
                <Reveal as="li" key={p.after.t} delay={i * 60} className="cs-ba">
                  <span className="n-mono">{pad(i)}</span>
                  <div className="cs-was">
                    <span className="cs-tag">Before</span>
                    <h3><s>{p.before.t}</s></h3>
                    <p>{p.before.d}</p>
                  </div>
                  <div className="cs-now">
                    <span className="cs-tag cs-tag-now"><i aria-hidden />With Blocktickets</span>
                    <h3>{p.after.t}</h3>
                    <p>{p.after.d}</p>
                  </div>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* FANS (NM State): bento cards */}
        {s.fans && (
          <section data-chapter="Fans" className="n-sec" style={{ paddingTop: 0 }}>
            <div className="n-wrap">
              <Reveal className="n-head">
                <h2 className="n-h2">{s.fans.title}</h2>
                <p className="n-lede">{s.fans.sub}</p>
              </Reveal>
              <div className="n-bento">
                {s.fans.items.map((it, i) => (
                  <Reveal key={it.t} delay={i * 80} className="n-card n-c2">
                    <span className="n-mono cs-step">{pad(i)}</span>
                    <h3>{it.t}</h3>
                    <p>{it.d}</p>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* WHY (NM State): three columns in a dark card, the lead words bright */}
        {s.why && (
          <section data-chapter="Why Blocktickets" className="n-outsec">
            <Reveal className="n-card n-card-dark n-out">
              <div className="n-wrap n-wrap-flush">
                <div className="n-out-head">
                  <div>
                    <h2 className="n-h2" style={{ maxWidth: "16ch" }}>{s.why.title}</h2>
                  </div>
                  <p className="n-out-note">{s.why.intro}</p>
                </div>
                <ol className="cs-cols">
                  {s.why.items.map((it) => {
                    const cut = it.t.indexOf(",");
                    const head = cut > 0 ? it.t.slice(0, cut) : it.t;
                    const rest = cut > 0 ? it.t.slice(cut) : "";
                    return (
                      <li key={it.n}>
                        <span className="n-mono">{it.n}</span>
                        <h3><b>{head}</b><span>{rest}</span></h3>
                        <p>{it.d}</p>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </Reveal>
          </section>
        )}

        {/* OUTCOME (the other studies): bento cards */}
        {!s.why && s.outcome.items.length > 0 && (
          <section data-chapter="The outcome" className="n-sec" style={{ paddingTop: 0 }}>
            <div className="n-wrap">
              <Reveal className="n-head">
                <h2 className="n-h2">{s.outcome.title}</h2>
                <p className="n-lede">{s.outcome.sub}</p>
              </Reveal>
              <div className="n-bento">
                {s.outcome.items.map((it, i) => (
                  <Reveal key={it.t} delay={i * 80} className={`n-card n-c2${i === 0 ? " n-card-dark" : ""}`}>
                    <p className="n-k">{KIND[it.icon]}</p>
                    <h3>{it.t}</h3>
                    <p>{it.d}</p>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* VOICES: the partners' quotes as a chat thread */}
        <section data-chapter="Voices" className="n-sec" style={{ paddingTop: 48 }}>
          <div className="n-wrap">
            <Thread items={quotes} team={s.team} />
          </div>
        </section>

        {/* ROLLOUT (NM State): the same sticky list */}
        {s.rollout && (
          <section data-chapter="Rollout" className="n-sec" style={{ paddingTop: 0 }}>
            <div className="n-wrap n-sw">
              <Reveal>
                <h2 className="n-h2">{s.rollout.title}</h2>
                <p className="n-lede" style={{ marginTop: 20, maxWidth: "30ch" }}>{s.rollout.intro}</p>
              </Reveal>
              <ol className="n-sw-list">
                {s.rollout.items.map((it, i) => (
                  <Reveal as="li" key={it.when} delay={i * 60}>
                    <span className="n-mono">{it.when}</span>
                    <h3>{it.t}</h3>
                    <p>{it.d}</p>
                  </Reveal>
                ))}
              </ol>
            </div>
          </section>
        )}

        {/* MORE STORIES: the landing's photo cards, the team's mark large on each */}
        <section data-chapter="Stories" className="n-sec cs-more" style={{ paddingTop: 0 }}>
          <div className="n-wrap">
            <Reveal className="n-head">
              <h2 className="n-h2">More teams, more game days</h2>
            </Reveal>
            <Stories items={others} />
          </div>
        </section>

        {/* LET'S TALK: the landing's cube closing */}
        <section id="demo" data-chapter="Let’s talk" className="n-final">
          <CubesCta>
            <Reveal className="cb-copy">
              <h2>{lead}{lead && " "}<span>{tail}</span></h2>
              <p>{s.cta.sub}</p>
              <Button href="/sell-with-us">Schedule a discovery call <Arrow /></Button>
            </Reveal>
          </CubesCta>
        </section>
      </main>

      <Footer />
    </div>
  );
}
