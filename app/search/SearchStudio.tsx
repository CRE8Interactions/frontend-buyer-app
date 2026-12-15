"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CaretRight, Buildings, Users } from "@phosphor-icons/react";
import { ThinkingOrb } from "thinking-orbs";
import { Loader } from "@/components/ui/loader";
import Button from "@/components/atoms/Button";
import TicketStrip from "@/components/organisms/TicketStrip";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollShadow } from "@/components/ui/scroll-shadow";
import { SearchField } from "@/components/ui/search-field";
import { Skeleton } from "@/components/ui/skeleton";
import { Status } from "@/components/ui/status";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { STOREFRONT_SOLD_OUT_STATUS_CLASS } from "@/lib/storefrontEventStatus";
import { teamEventScheduleInert, teamEventSoon, teamEventStatusChip, teamEventStubStatusLabel } from "@/lib/teamEventSchedule";
import type { TeamEvent } from "../[slug]/teams";
import { SUGGESTIONS, complete, didYouMean, loadLiveIndex, searchHits, type Hit, type HitKind } from "../concept/search-index";

/* /search: the same live index as the search palette, on the same parts as /browse (the event rows, the month headings) and the wallet's look (rounded
   fills, library controls, one size for each role). One field, one row of what to show, two native pickers to narrow, then the results: teams and
   venues as a short list, events as rows under their month. The address follows what is typed, so a results page can be shared. */

const KINDS: { v: "All" | HitKind; label: string }[] = [{ v: "All", label: "All" }, { v: "Team", label: "Teams" }, { v: "Venue", label: "Venues" }, { v: "Event", label: "Events" }];
const WHEN = ["today", "tomorrow", "this weekend", "next week"];
const PAGE = 30;
const ORGS_SHOWN = 4;
const monogram = (n: string) => n.split(" ").filter((w) => /^[A-Za-z]/.test(w)).slice(0, 3).map((w) => w[0].toUpperCase()).join("");
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/* the site's own light/dark choice, for the orb (it cannot see data-nt) */
function useSiteDark() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const read = () => { const nt = document.documentElement.dataset.nt; setDark(nt ? nt === "dark" : mq.matches); };
    read();
    mq.addEventListener("change", read);
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-nt"] });
    return () => { mq.removeEventListener("change", read); mo.disconnect(); };
  }, []);
  return dark;
}

function EventRow({ hit }: { hit: Hit }) {
  const chip = teamEventStatusChip({
    soldOut: hit.soldOut,
    status: (hit.status as TeamEvent["status"]) ?? "On sale",
    onSaleLabel: hit.onSaleLabel,
  } as TeamEvent);
  const notOnSale = teamEventSoon({
    soldOut: hit.soldOut,
    status: (hit.status as TeamEvent["status"]) ?? "On sale",
    onSaleLabel: hit.onSaleLabel,
  } as TeamEvent);
  const inert = teamEventScheduleInert({
    soldOut: hit.soldOut,
    status: (hit.status as TeamEvent["status"]) ?? "On sale",
    onSaleLabel: hit.onSaleLabel,
  } as TeamEvent);
  const soldOut = Boolean(hit.soldOut);
  const status = <Status color={chip.color} className={soldOut ? STOREFRONT_SOLD_OUT_STATUS_CLASS : undefined}>{chip.label}</Status>;
  return (
    <li data-sold-out={soldOut ? "" : undefined} data-not-on-sale={notOnSale ? "" : undefined}>
      <TicketStrip
        static={inert}
        dow={hit.meta.split(",")[0]}
        d={hit.day ?? ""}
        img={hit.art}
        mono={monogram(hit.venue ?? hit.title)}
        chips={<>{hit.tag ? <span className="tk-cat">{hit.tag}</span> : null}{status}</>}
        title={hit.title}
        href={inert ? undefined : hit.href || undefined}
        meta={`${hit.time} · ${hit.venue}`}
        cta={(() => {
          const stub = teamEventStubStatusLabel({
            soldOut: hit.soldOut,
            status: (hit.status as TeamEvent["status"]) ?? "On sale",
            onSaleLabel: hit.onSaleLabel,
          } as TeamEvent);
          return stub
            ? <Button variant="ghost" size="sm" disabled>{stub}</Button>
            : <Button href={hit.href} variant="ghost" size="sm">Get tickets<ArrowRight weight="bold" aria-hidden /></Button>;
        })()}
      />
    </li>
  );
}

function Mark({ text, q }: { text: string; q: string }) {
  const words = q.trim().split(/\s+/).filter((w) => w.length > 1).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return <>{text}</>;
  return <>{text.split(new RegExp(`(${words.join("|")})`, "ig")).map((p, i) => (i % 2 ? <mark key={i} className="rounded-[4px] bg-primary/30 text-inherit">{p}</mark> : p))}</>;
}

/* a team or a venue: its crest, name, what it is, and a way in; a hairline between rows, like the wallet's lists */
function OrgRow({ hit, q }: { hit: Hit; q: string }) {
  return (
    <li className="not-first:border-t not-first:border-h-foreground/[0.07]">
      <a href={hit.href} className="flex min-h-14 items-center gap-3 px-4 py-2.5 outline-none transition-colors duration-150 focus-visible:[box-shadow:inset_0_0_0_2px_var(--h-focus)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-h-foreground/[0.04] active:bg-h-foreground/[0.06]">
        <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-background text-h-muted shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--foreground)_10%,transparent)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {hit.logo ? <img src={hit.logo} alt="" className="size-7 object-contain" /> : hit.kind === "Team" ? <Users weight="bold" className="size-5" aria-hidden /> : <Buildings weight="bold" className="size-5" aria-hidden />}
        </span>
        <span className="grid min-w-0 flex-1 leading-tight">
          <strong className="truncate text-[15px] font-semibold tracking-[-0.01em]"><Mark text={hit.title} q={q} /></strong>
          <small className="truncate text-[13px] text-h-muted">{hit.kind} · {plural(hit.count ?? 0, "event", "events")}</small>
        </span>
        <CaretRight weight="bold" className="size-4 shrink-0 text-h-muted" aria-hidden />
      </a>
    </li>
  );
}

export default function SearchStudio({ initial }: { initial: string }) {
  const dark = useSiteDark();
  const [q, setQ] = useState(initial);
  const [kind, setKind] = useState<"All" | HitKind>("All");
  const [sport, setSport] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [orgsAll, setOrgsAll] = useState(false);
  const [ver, setVer] = useState(0);
  const [ready, setReady] = useState(false);
  const field = useRef<HTMLDivElement>(null);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => { loadLiveIndex().then((ok) => { if (ok) setVer((v) => v + 1); }).finally(() => setReady(true)); }, []);

  /* the searches made in the palette (the same storage) */
  useEffect(() => {
    try { const r = JSON.parse(localStorage.getItem("bt-recent-searches") ?? "[]"); if (Array.isArray(r)) setRecent(r.filter((x): x is string => typeof x === "string").slice(0, 4)); } catch { /* none stored */ }
  }, []);

  /* a mouse user lands in the field; on a phone the keyboard would cover the page, so it waits to be tapped */
  useEffect(() => {
    if (!initial && window.matchMedia("(hover: hover) and (pointer: fine)").matches) field.current?.querySelector("input")?.focus();
  }, [initial]);

  /* the address follows what is typed, so the page can be shared at any moment */
  useEffect(() => {
    const t = setTimeout(() => {
      const url = q.trim() ? `/search/?query=${encodeURIComponent(q.trim())}` : "/search/";
      if (location.pathname + location.search !== url) window.history.replaceState(null, "", url);
      document.title = q.trim() ? `“${q.trim()}” — Search — Blocktickets` : "Search — Blocktickets";
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const typed = q.trim().length > 0;
  const base = useMemo(() => searchHits(q, "", 500), [q, ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = useMemo(() => searchHits(q, sport, typed ? 500 : 30), [q, sport, typed, ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const sports = useMemo(() => {
    const c = new Map<string, number>();
    base.events.forEach((e) => e.tag && c.set(e.tag, (c.get(e.tag) ?? 0) + 1));
    return [...c].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
  }, [base]);
  useEffect(() => { if (sport && !sports.some((s) => s.name === sport)) setSport(""); }, [sports, sport]);
  useEffect(() => { setShown(PAGE); setOrgsAll(false); }, [q, sport, kind]);

  const teams = kind === "All" || kind === "Team" ? groups.teams : [];
  const venues = kind === "All" || kind === "Venue" ? groups.venues : [];
  const events = kind === "All" || kind === "Event" ? groups.events : [];
  const orgs = [...teams, ...venues];
  const total = groups.teams.length + groups.venues.length + groups.events.length;
  const count = (v: "All" | HitKind) => (v === "All" ? total : v === "Team" ? groups.teams.length : v === "Venue" ? groups.venues.length : groups.events.length);
  const none = typed && orgs.length + events.length === 0;
  const loading = !ready && !total;

  /* the suggestion that finishes what is typed: Tab or the right arrow at the end of the field takes it, and on a phone it is a button under the field */
  const ghost = useMemo(() => (typed ? complete(q) : ""), [typed, q, ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const dym = useMemo(() => (none ? didYouMean(q) : ""), [none, q, ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const onKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const end = e.currentTarget.selectionStart === q.length && e.currentTarget.selectionEnd === q.length;
    if (ghost && ghost.toLowerCase() !== q.toLowerCase() && end && ((e.key === "Tab" && !e.shiftKey) || e.key === "ArrowRight")) { e.preventDefault(); setQ(ghost); }
  };

  /* a "when" choice is just its date word in the query: choosing one swaps the old one out */
  const when = WHEN.find((w) => q.toLowerCase().includes(w)) ?? "";
  const pickWhen = (w: string) => setQ((cur) => {
    const cleared = WHEN.reduce((s, x) => s.replace(new RegExp(x, "i"), ""), cur).replace(/\s+/g, " ").trim();
    return `${cleared} ${w}`.trim();
  });
  const filtered = kind !== "All" || sport !== "" || when !== "";
  const clearFilters = () => { setKind("All"); setSport(""); if (when) pickWhen(""); };
  const showSport = sports.length > 1 && (kind === "All" || kind === "Event");

  /* why nothing showed: the Show/Sport filters hiding matches, a date word leaving none, or genuinely nothing */
  const baseTotal = base.teams.length + base.venues.length + base.events.length;
  const hiddenByFilters = none && (kind !== "All" || sport !== "") && baseTotal > 0;
  const noWhenQ = WHEN.reduce((t, x) => t.replace(new RegExp(x, "i"), ""), q).replace(/\s+/g, " ").trim();
  const relaxed = useMemo(() => (none && when ? searchHits(noWhenQ, "", 500) : null), [none, when, noWhenQ, ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const relaxedN = relaxed ? relaxed.teams.length + relaxed.venues.length + relaxed.events.length : 0;
  const popular = useMemo(() => searchHits("", "", 0).teams.slice(0, 4), [ver]); // eslint-disable-line react-hooks/exhaustive-deps

  /* events fall under their month, in date order */
  const months = useMemo(() => {
    const out: { key: number; label: string; items: Hit[] }[] = [];
    events.slice(0, shown).forEach((h) => {
      const key = h.ymd ? Math.floor(h.ymd / 100) : 0;
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(h); else out.push({ key, label: h.mon ?? "", items: [h] });
    });
    return out;
  }, [events, shown]);

  const glow = (e: React.PointerEvent<HTMLUListElement>) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".tk");
    if (!row) return;
    const r = row.getBoundingClientRect();
    row.style.setProperty("--px", `${e.clientX - r.left}px`);
    row.style.setProperty("--py", `${e.clientY - r.top}px`);
  };

  const summary = [
    groups.events.length ? plural(groups.events.length, "event", "events") : "",
    groups.teams.length ? plural(groups.teams.length, "team", "teams") : "",
    groups.venues.length ? plural(groups.venues.length, "venue", "venues") : "",
  ].filter(Boolean).join(" · ");

  const orgsVisible = orgsAll ? orgs : orgs.slice(0, ORGS_SHOWN);

  return (
    <div className="n-wrap sr-page">
      <header className="grid gap-1">
        <h1 className="text-[clamp(28px,5vw,40px)] font-semibold leading-[1.05] tracking-[-0.035em]">Search</h1>
        <p className="text-[15px] leading-snug text-h-muted" role="status" aria-live="polite">
          {loading ? <Loader state="searching" size="sm" caption label="Searching…" role={undefined} aria-live={undefined} />
            : !typed ? "Events, teams and venues. Everything on sale, soonest first."
            : none ? "Nothing matched that search."
            : <><b className="font-semibold text-foreground">{plural(total, "result", "results")}</b>{summary && total !== count("Event") && total !== count("Team") && total !== count("Venue") ? <> · {summary}</> : null}</>}
          {ghost && ghost.toLowerCase() !== q.toLowerCase() ? <span className="sr-only">. Suggestion: {ghost}. Press Tab to accept.</span> : null}
        </p>
      </header>

      <div className="grid gap-2" ref={field}>
        <form role="search" onSubmit={(e) => e.preventDefault()}>
          <SearchField variant="primary" size="lg" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKeys} onClear={() => setQ("")} name="query" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search" inputMode="search" placeholder="Search events, teams, venues" aria-label="Search events, teams and venues" shortcutKey="" shortcutLabel="" />
        </form>
        {ghost && ghost.toLowerCase() !== q.toLowerCase() && (
          <button type="button" onClick={() => setQ(ghost)} className="justify-self-start rounded-full px-1 text-left text-[14px] text-h-muted outline-none focus-visible:h-focus-ring [@media(hover:hover)_and_(pointer:fine)]:hover:text-foreground">
            Did you mean <b className="font-semibold text-foreground">{ghost}</b>? <span className="hidden [@media(hover:hover)_and_(pointer:fine)]:inline">Press Tab.</span>
          </button>
        )}
      </div>

      {!typed && recent.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Recent searches" role="group">
          <span className="text-[13px] font-medium text-h-muted">Recent</span>
          {recent.map((r) => <Button key={r} size="sm" variant="tertiary" onClick={() => setQ(r)}>{r}</Button>)}
        </div>
      )}

      {/* what to show, then two pickers to narrow; hidden while nothing matched, because the empty state offers its own way out */}
      {!none && (
        <div className="grid gap-3" role="group" aria-label="Filters">
          <ScrollShadow orientation="horizontal" hideScrollBar className="-mx-4 px-4 sm:mx-0 sm:px-0">
            <Tabs value={kind} onValueChange={(v) => setKind(v as "All" | HitKind)}>
              <TabsList size="md" variant="soft" aria-label="What to show" className="w-max">
                {KINDS.map((k) => (
                  <TabsTrigger key={k.v} value={k.v} disabled={k.v !== "All" && count(k.v) === 0 && kind !== k.v} aria-label={`${k.label}, ${count(k.v)}`}>{k.label} <Badge size="sm" aria-hidden>{count(k.v)}</Badge></TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </ScrollShadow>
          {(kind === "All" || kind === "Event") && (
          <div className="grid grid-cols-2 gap-3 sm:max-w-[28rem]">
            {showSport && (
              <Select value={sport || "any"} onValueChange={(v) => setSport(v === "any" ? "" : v)}>
                <SelectTrigger size="md" className="w-full" aria-label="Sport"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any sport</SelectItem>
                  {sports.map((s) => <SelectItem key={s.name} value={s.name}>{s.name} ({s.n})</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            <Select value={when || "any"} onValueChange={(v) => pickWhen(v === "any" ? "" : v)}>
              <SelectTrigger size="md" className="w-full" aria-label="When"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any time</SelectItem>
                {WHEN.map((w) => <SelectItem key={w} value={w}>{w[0].toUpperCase() + w.slice(1)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          )}
          {filtered && <div><Button variant="ghost" size="sm" className="-ms-3" onClick={clearFilters}>Clear filters</Button></div>}
        </div>
      )}

      <div className="grid gap-8">
        {loading && (
          <div className="grid gap-3" aria-hidden>
            {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[112px] w-full rounded-[24px]" />)}
          </div>
        )}

        {none && (
          <Empty>
            <EmptyHeader>
              <EmptyMedia><ThinkingOrb state="working" size={64} speed={0.5} theme={dark ? "dark" : "light"} /></EmptyMedia>
              <EmptyTitle>No results for “{q.trim()}”</EmptyTitle>
              <EmptyDescription>
                {hiddenByFilters ? `The search found ${plural(baseTotal, "match", "matches")}, but the filters leave none of them in view.`
                  : when && relaxedN > 0 ? `There ${relaxedN === 1 ? "is 1 match" : `are ${relaxedN} matches`} on other dates.`
                  : "We could not find an event, team or venue by that name. Check the spelling, or try something broader."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <div className="flex flex-wrap justify-center gap-2">
                {hiddenByFilters && <Button size="md" onClick={clearFilters}>Clear filters</Button>}
                {!hiddenByFilters && when && relaxedN > 0 && <Button size="md" onClick={() => pickWhen("")}>Show any date ({relaxedN})</Button>}
                {!hiddenByFilters && !(when && relaxedN > 0) && dym && <Button size="md" onClick={() => setQ(dym)}>Did you mean {dym}?</Button>}
                <Button href="/browse" size="md" variant="secondary">Browse all events<ArrowRight weight="bold" aria-hidden /></Button>
              </div>
              {!hiddenByFilters && (
                <ScrollShadow orientation="horizontal" hideScrollBar className="max-w-full">
                  <div className="flex w-max gap-2">
                    {[...SUGGESTIONS.map((x) => ({ k: x, label: x, run: () => setQ(x), href: "" })), ...popular.map((t) => ({ k: t.id, label: t.title, run: () => {}, href: t.href }))].map((c) => (
                      c.href
                        ? <Button key={c.k} href={c.href} size="sm" variant="tertiary">{c.label}</Button>
                        : <Button key={c.k} size="sm" variant="tertiary" onClick={c.run}>{c.label}</Button>
                    ))}
                  </div>
                </ScrollShadow>
              )}
            </EmptyContent>
          </Empty>
        )}

        {orgs.length > 0 && (
          <section className="grid gap-3" aria-label="Teams and venues">
            <h2 className="text-[20px] font-semibold tracking-[-0.025em]">Teams &amp; venues <span className="ms-1 text-[14px] font-medium text-h-muted tabular-nums">{orgs.length}</span></h2>
            <ul className="m-0 grid list-none overflow-hidden rounded-[20px] bg-h-foreground/[0.05] p-0">
              {orgsVisible.map((h) => <OrgRow key={h.id} hit={h} q={q} />)}
            </ul>
            {orgs.length > ORGS_SHOWN && (
              <div><Button variant="ghost" size="sm" className="-ms-3" onClick={() => setOrgsAll((v) => !v)}>{orgsAll ? "Show fewer" : `Show all ${orgs.length}`}</Button></div>
            )}
          </section>
        )}

        {events.length > 0 && (
          <div className="grid gap-8">
            {months.map((m) => (
              <section key={m.key} className="br-mo" aria-label={m.label}>
                <h3 className="br-mo-h"><span>{m.label.slice(0, 3)}</span><small><b>{m.items.length}</b> {m.items.length === 1 ? "event" : "events"}</small></h3>
                <ul className="br-ag" onPointerMove={glow}>{m.items.map((h) => <EventRow key={h.id} hit={h} />)}</ul>
              </section>
            ))}
            {events.length > shown && (
              <div className="flex justify-center"><Button variant="secondary" size="md" onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, events.length - shown)} more</Button></div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
