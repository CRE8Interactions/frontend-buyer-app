"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import NumberFlow from "@number-flow/react";
import { ArrowCounterClockwise, ArrowRight, Armchair, CalendarCheck, MapPin } from "@phosphor-icons/react";
import { DockBar, DockButton } from "@/components/ui/dock-bar";
import Button from "@/components/atoms/Button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Description } from "@/components/ui/description";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { SearchField } from "@/components/ui/search-field";
import { NumberStepper, NumberStepperDecrementButton, NumberStepperGroup, NumberStepperIncrementButton, NumberStepperValue } from "@/components/ui/number-stepper";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { deckColour } from "@/lib/flex-deck";
import { getFlexPack, placeFlexPackIntoCart } from "@/lib/api";
import { cacheBrandingFromProductOrg } from "@/lib/cacheBrandingFromProductOrg";
import { setLastKnown, useAuth } from "@/lib/auth";
import { usePrefetchLogin } from "@/lib/usePrefetchLogin";
import { setCheckoutLoaderItemCount, setStoredCart } from "@/lib/cart";
import CheckoutHandoffOverlay from "@/components/molecules/CheckoutHandoffOverlay";
import { navigateToCheckoutCart } from "@/lib/checkoutNavigation";
import { currentReturnPath, navigateToLogin } from "@/lib/loginNavigation";
import { rememberCheckoutFlexPackPath } from "@/lib/checkoutStartOver";
import { formatEventWhen } from "@/lib/helpers";
import { DEMO_EMAIL, DoneView, money } from "./Checkout";
import { CheckoutView } from "./CheckoutSwitch";
import PageHead from "./PageHead";
import type { Team } from "./teams";

/* Flex packs, made for a long list. The fan sits first and deals as many vouchers as the pack holds; slide to a size, or open the list to
   search and sort every pack. Tap a game under the fan to spend a voucher and see what a flex voucher is for. Sizes and prices are the team's
   flex list, the same ones the storefront shows. Breaking cases: no packs, one pack (no slider), twenty or more (the list scrolls, the fan stops at twelve). */

const FAN_MAX = 12;
type Pack = Team["flex"][number];
const price = (p: Pack) => parseFloat(p.price.replace(/[^0-9.]/g, ""));

/* the three games under the fan: the team's headline games, or, for a team the API drew, its first three events */
function gamesOf(team: Team) {
  if (team.featured.length) return team.featured.slice(0, 3).map((g) => ({ head: g.head, short: g.short, date: g.date, time: g.time, tag: g.tag, opp: g.opp, mono: g.mono }));
  return team.events.slice(0, 3).map((e) => ({ head: e.title, short: e.title.replace(/^.*? vs\.? /, ""), date: `${(team.months[e.m] ?? "").split(" ")[0]} ${e.d}`, time: e.time, tag: e.sport, opp: e.opp ?? "", mono: e.mono }));
}

/* `selected` is the uuid of the pack the visitor came from; a team the API drew carries uuids and sells for real, the sample team stays a demo */
export default function FlexStudio({ team, selected }: { team: Team; selected?: string }) {
  const router = useRouter();
  usePrefetchLogin();
  const { isAuthenticated, ready } = useAuth();
  const [buying, setBuying] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [handoffToCheckout, setHandoffToCheckout] = useState(false);
  const [error, setError] = useState("");
  const packs = useMemo(() => [...team.flex].sort((a, b) => a.count - b.count), [team.flex]);
  const best = packs.reduce<Pack | undefined>((a, p) => (!a || p.each < a.each ? p : a), undefined);
  const [idx, setIdx] = useState(() => { const at = selected ? packs.findIndex((p) => p.uuid === selected) : -1; return at >= 0 ? at : Math.max(0, packs.findIndex((p) => p === best)); });
  const [screen, setScreen] = useState<"buy" | "checkout" | "done">("buy");
  const [tab, setTab] = useState("slide");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"size" | "price" | "value">("size");
  const [spent, setSpent] = useState<number[]>([]);
  const [fly, setFly] = useState<{ id: number; dx: number; dy: number } | null>(null);
  const fanRef = useRef<HTMLDivElement>(null);
  const chips = useRef<(HTMLElement | null)[]>([]);
  const flights = useRef(0);
  const pack = packs[idx];
  const games = useMemo(() => gamesOf(team), [team]);
  const title = `${team.name} Flex Pack`;
  const live = !!pack?.uuid;
  const deck = pack ? deckColour(pack.desc, pack.name) : undefined;
  const venueName = useMemo(() => {
    const n = new Map<string, number>();
    team.events.forEach((e) => e.venue && n.set(e.venue, (n.get(e.venue) ?? 0) + 1));
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? Object.keys(team.venueInfo ?? {})[0] ?? "";
  }, [team]);
  const valid = pack?.start && pack?.end ? `${formatEventWhen(pack.start, undefined, "MMM D, YYYY")} – ${formatEventWhen(pack.end, undefined, "MMM D, YYYY")}` : "";
  const left = pack ? Math.max(0, pack.count - spent.length) : 0;
  /* the sizes on offer (4, 6, 10, 12...), a size can come in tiers (Gold, Platinum, Club) */
  const sizes = useMemo(() => Array.from(new Set(packs.map((p) => p.count))).sort((a, b) => a - b), [packs]);
  const tierOf = (p?: Pack) => (p?.name ?? "").replace(/\d+/g, "").replace(/^[\s\-–]+/, "").trim().toLowerCase();
  /* the stepper moves by one, the sizes do not: take the next size in the direction pressed, and keep the tier the visitor was on when the new size has it */
  const stepTo = (n: number) => {
    if (!pack) return;
    const target = n > pack.count ? (sizes.find((x) => x >= n) ?? sizes[sizes.length - 1]) : ([...sizes].reverse().find((x) => x <= n) ?? sizes[0]);
    if (target === pack.count) return;
    const at = packs.filter((p) => p.count === target);
    const same = at.find((p) => tierOf(p) === tierOf(pack)) ?? at.reduce((a, p) => (p.each < a.each ? p : a), at[0]);
    pick(packs.indexOf(same));
  };
  const pick = (i: number) => { if (i >= 0 && i < packs.length) { setIdx(i); setSpent([]); } };
  const list = useMemo(() => {
    const n = q.trim();
    const rows = packs.filter((p) => !n || String(p.count).includes(n) || (p.name ?? "").toLowerCase().includes(n.toLowerCase()));
    return [...rows].sort((a, b) => (sort === "size" ? a.count - b.count : sort === "price" ? price(a) - price(b) : a.each - b.each));
  }, [packs, q, sort]);

  /* a live pack goes to the real cart, as the old pack page did: log in first, then the cart and the checkout */
  const buy = async () => {
    if (!pack) return;
    if (!live) { setScreen("checkout"); return; }
    if (!ready || buying || loggingIn) return;
    if (!isAuthenticated) {
      const from = currentReturnPath();
      setLastKnown(from);
      navigateToLogin(router, { from, onPending: () => setLoggingIn(true) });
      return;
    }
    setBuying(true); setError("");
    try {
      const fp = await getFlexPack(pack.uuid as string);
      const d = fp.data as { id?: string | number; isSoldOut?: boolean } | { id?: string | number; isSoldOut?: boolean }[];
      const one = Array.isArray(d) ? d[0] : d;
      cacheBrandingFromProductOrg(
        (one as { organization?: { slug?: string; branding?: { primaryColor?: string } } })
          ?.organization,
      );
      if (!one?.id) {
        setError("Could not load this flex pack.");
        setBuying(false);
        return;
      }
      if (one.isSoldOut) {
        setError("This flex pack is sold out.");
        setBuying(false);
        return;
      }
      const res = await placeFlexPackIntoCart(one.id);
      const c = res.data as { id?: string | number; cartId?: string | number };
      const cartId = c?.id ?? c?.cartId;
      if (cartId != null) {
        rememberCheckoutFlexPackPath(
          window.location.pathname + window.location.search,
          team.slug,
        );
        setCheckoutLoaderItemCount(pack.count);
        setStoredCart(cartId, pack.count);
        setHandoffToCheckout(true);
        await navigateToCheckoutCart(cartId, router);
        return;
      }
      setError("Cart could not be created. Please try again.");
      setBuying(false);
    } catch {
      setError("Unable to add flex pack to cart.");
      setBuying(false);
    }
  };
  const getLabel = pack
    ? live
      ? buying
        ? "Adding…"
        : loggingIn
          ? "Log in…"
        : isAuthenticated
          ? `Get ${pack.count} ${pack.count === 1 ? "voucher" : "vouchers"}`
          : "Log in to buy"
      : `Get ${pack.count} ${pack.count === 1 ? "voucher" : "vouchers"}`
    : "";
  const buyContent = (
    <>
      {getLabel}
      {buying || loggingIn ? null : <ArrowRight weight="bold" aria-hidden />}
    </>
  );

  const spend = (i: number) => {
    if (!pack || left <= 0 || spent.includes(i)) return;
    const fan = fanRef.current, chip = chips.current[i], v = fan?.querySelector("i");
    if (fan && chip && v) {
      const f = fan.getBoundingClientRect(), c = chip.getBoundingClientRect();
      const vh = (v as HTMLElement).offsetHeight;
      const id = ++flights.current;
      setFly({ id, dx: c.left + c.width / 2 - (f.left + f.width / 2), dy: c.top + c.height / 2 - (f.bottom - 12 - vh / 2) });
      setTimeout(() => setFly((x) => (x && x.id === id ? null : x)), 800);
    }
    setSpent((s) => [...s, i]);
  };

  if (screen === "done" && pack) {
    return <DoneView flyer={{ crests: [team.crest] }} more={{ browse: "/browse/", team: { name: team.name, href: `/${team.slug}/` } }} subject={{ title, line: "Any home game", logo: team.logo }} title={`${pack.count} vouchers`} againLabel="Back to flex packs" onAgain={() => setScreen("buy")}
      text={<>Redeem any voucher for any home game. They&apos;re in your wallet now, and a confirmation is on its way to <strong className="font-semibold">{DEMO_EMAIL}</strong>.</>}
      items={Array.from({ length: pack.count }, (_, i) => ({ key: String(i), title: `${team.slug.toUpperCase()}-FLEX-${4820 + i * 7}`, note: "Any home game" }))} />;
  }
  if (screen === "checkout" && pack) {
    return <CheckoutView onBack={() => setScreen("buy")} onPaid={() => setScreen("done")} productTitle={title} productNote="Any home game" logo={team.logo}
      intro="Complete your purchase and the vouchers land in your wallet." total={price(pack)}
      lines={[{ title: `${pack.count} flex vouchers`, note: `${money(pack.each)} each · redeem any home game`, amount: price(pack) }]} />;
  }

  return (
    <div className="n-wrap pg-page pg-flex has-bar">
      <PageHead back={{ href: `/${team.slug}/`, label: team.name }} title={pack?.name && live ? pack.name : title} mark={team.crest}>
        <p className="pg-facts">
          {venueName && <span><MapPin weight="bold" aria-hidden />{venueName}</span>}
          <span><Armchair weight="bold" aria-hidden />Any home game</span>
          <span><CalendarCheck weight="bold" aria-hidden />{valid ? `Valid ${valid}` : "Redeem any time before kickoff"}</span>
        </p>
      </PageHead>

      {!pack ? (
        <Card variant="secondary" className="p-6">
          <Empty><EmptyHeader><EmptyTitle>No flex packs on sale yet</EmptyTitle><EmptyDescription>This team has not released any. You can still buy tickets game by game.</EmptyDescription></EmptyHeader>
            <Button href={`/${team.slug}/#schedule`}>See the schedule<ArrowRight weight="bold" aria-hidden /></Button></Empty>
        </Card>
      ) : (
        <section id="packs" data-chapter="Pick a pack" aria-label="Pick a pack" className="pg-two">
          <div className="pg-vis max-lg:order-1">
            <div className="pg-fan" ref={fanRef} role="img" aria-label={`${left} of ${pack.count} vouchers left`} style={{ ["--n" as string]: Math.min(left, FAN_MAX), ["--sp" as string]: `${(18 / (Math.min(left, FAN_MAX) - 1 || 1)).toFixed(2)}deg`, ...(deck ? { ["--t" as string]: deck.t, ["--t2" as string]: deck.t2, ["--on-t" as string]: deck.on } : {}) }}>
              {Array.from({ length: Math.min(left, FAN_MAX) }, (_, k) => <i key={`${pack.count}-${k}`} style={{ ["--k" as string]: k }} />)}
              {fly && <span key={fly.id} className="pg-fly" style={{ ["--dx" as string]: `${fly.dx}px`, ["--dy" as string]: `${fly.dy}px` }} />}
            </div>
            {/* the count lives under the fan, not on it: the outer cards swing up past anything pinned to the top of the fan. The number rolls as vouchers are spent. */}
            <p className="pg-count" aria-hidden>
              <NumberFlow value={left} className="pg-count-n" />
              <span>of {pack.count} {pack.count === 1 ? "voucher" : "vouchers"} left</span>
            </p>
            {games.length > 0 && <div className="grid gap-3 px-1">
              <Description className="!text-base !text-h-foreground !font-medium text-balance text-center">{left > 0 ? "Try it: tap a game to spend a voucher." : "That is every voucher spent. Reset to deal them again."}</Description>
              <div className="pg-games">
                {games.map((g, i) => {
                  const done = spent.includes(i);
                  return (
                    <span key={`${g.head}-${i}`} className="block min-w-0" ref={(el) => { chips.current[i] = el; }}>
                      {/* a game is a plain card: the crest and the game. Tapping it spends a voucher and stamps it Spent. */}
                      <Button variant="secondary" className="pg-game !grid h-auto w-full !gap-0 !p-0 whitespace-normal" data-spent={done ? "1" : "0"} disabled={done || left <= 0}
                        onClick={() => spend(i)} aria-label={done ? `Voucher spent on ${g.head}, ${g.date}` : `Spend a voucher on ${g.head}, ${g.date}`}>
                        <span className="pg-game-crest" aria-hidden>
                          {g.opp ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={g.opp} alt="" />
                          ) : <b>{g.mono}</b>}
                        </span>
                        <span className="pg-game-t"><b>vs. {g.short}</b><span>{g.date} · {g.time}</span><em>{g.tag}</em></span>
                        {done && <span className="pg-game-stamp" aria-hidden>Spent</span>}
                      </Button>
                    </span>
                  );
                })}
              </div>
              {live && pack.desc && <Description className="text-balance text-center">{pack.desc}</Description>}
              {spent.length > 0 && <Button variant="ghost" className="justify-self-center" onClick={() => setSpent([])}><ArrowCounterClockwise weight="bold" aria-hidden />Reset the demo</Button>}
            </div>}
          </div>

          <div className="pg-stick max-lg:order-2">
            <Card variant="secondary" className="gap-4 p-4 [overflow-anchor:none]">
              {packs.length > 1 ? (
                <Tabs value={tab} onValueChange={setTab}>
                  <TabsList aria-label="How to choose a pack" className="w-full">
                    <TabsTrigger value="slide" className="flex-1">By count</TabsTrigger>
                    <TabsTrigger value="list" className="flex-1">All {packs.length} packs</TabsTrigger>
                  </TabsList>
                  <TabsContent value="slide" className="mt-4 grid gap-4">
                    {/* the count: the library's animated stepper, over the sizes this team sells */}
                    <Card className="flex-row items-center justify-between gap-4 p-4">
                      <div className="grid gap-0.5">
                        <span className="text-base font-semibold">Vouchers</span>
                        <span className="text-sm text-h-muted">{sizes.length > 1 ? `${sizes[0]} to ${sizes[sizes.length - 1]} to a pack` : "One size"}</span>
                      </div>
                      <NumberStepper size="lg" minValue={sizes[0]} maxValue={sizes[sizes.length - 1]} value={pack.count} onChange={stepTo} aria-label="Number of vouchers">
                        <NumberStepperGroup><NumberStepperDecrementButton /><NumberStepperValue /><NumberStepperIncrementButton /></NumberStepperGroup>
                      </NumberStepper>
                    </Card>
                    {/* the window is two rows and a half (206px), so the third card shows halfway and invites a scroll; a screen tall enough for all three (254px) shows them whole. The steep calc is a step between the two. */}
                    {/* a size can come in tiers (Gold, Platinum, Club): only then is there anything to choose, so only then are they listed. Every size's tiers stay mounted
                        and the others are hidden, so stepping swaps what shows and nothing is added or removed: the page stays where it is. */}
                    <div className="-m-1 grid p-1 [overflow-anchor:none] min-[960px]:max-h-[clamp(206px,calc((100svh-774px)*20+206px),254px)] min-[960px]:overflow-y-auto min-[960px]:overscroll-contain">
                      {sizes.map((n) => {
                        const at = packs.filter((p) => p.count === n);
                        const on = n === pack.count && at.length > 1;
                        return (
                          <div key={n} hidden={!on}>
                            <RadioGroup layout="card" aria-label={`${n} voucher packs`} value={on ? String(idx) : ""} onValueChange={(v) => pick(Number(v))} className="gap-2 [&>[data-slot=radio-field]]:mt-0">
                              {at.map((p) => (
                                <RadioGroupItem key={p.uuid ?? `${p.count}-${p.price}`} value={String(packs.indexOf(p))} description={`${money(p.each)} each`} meta={p.price}
                                  label={<span className="flex flex-wrap items-center gap-2">{p.name ?? `${p.count} vouchers`}{p === best ? <Badge variant="soft" color="accent">Best value</Badge> : null}</span>} />
                              ))}
                            </RadioGroup>
                          </div>
                        );
                      })}
                    </div>
                  </TabsContent>
                  <TabsContent value="list" className="mt-4 grid gap-3">
                    <SearchField variant="primary" aria-label="Search packs" placeholder="Search by name or vouchers" value={q} onChange={(e) => setQ(e.target.value)} shortcutKey="" shortcutLabel="" />
                    <ToggleGroup type="single" detached tone="neutral" size="sm" disallowEmptySelection aria-label="Sort packs" value={sort} onValueChange={(v) => setSort(v as typeof sort)} className="flex-wrap">
                      <ToggleGroupItem value="size">Size</ToggleGroupItem><ToggleGroupItem value="price">Price</ToggleGroupItem><ToggleGroupItem value="value">Best value</ToggleGroupItem>
                    </ToggleGroup>
                    <div className="-mx-1 max-h-[300px] overflow-y-auto overscroll-contain px-1 pb-1 min-[960px]:max-h-[max(140px,min(300px,calc(100svh-570px)))]">
                      {list.length === 0 ? (
                        <Empty className="p-6"><EmptyHeader><EmptyTitle>No pack matches “{q}”</EmptyTitle><EmptyDescription>Try another number of vouchers.</EmptyDescription></EmptyHeader><Button variant="secondary" onClick={() => setQ("")}>Clear search</Button></Empty>
                      ) : (
                        <RadioGroup layout="card" aria-label="Pack size" value={String(idx)} onValueChange={(v) => pick(Number(v))} className="gap-2 [&>[data-slot=radio-field]]:mt-0">
                          {list.map((p) => (
                            <RadioGroupItem key={p.uuid ?? p.count} value={String(packs.indexOf(p))} description={p.name ? `${p.count} vouchers · ${money(p.each)} each` : `${money(p.each)} each`} meta={p.price}
                              label={<span className="flex flex-wrap items-center gap-2">{p.name ?? `${p.count} vouchers`}{p === best ? <Badge variant="soft" color="accent">Best value</Badge> : null}</span>} />
                          ))}
                        </RadioGroup>
                      )}
                    </div>
                  </TabsContent>
                </Tabs>
              ) : null}

              <div className="flex items-end justify-between gap-3 border-t border-dashed border-h-separator pt-4">
                <div className="grid min-w-0 gap-1.5">
                  <span className="flex flex-wrap items-center gap-2 text-base font-semibold">
                    <span className="text-balance">{live && pack.name ? pack.name : `${pack.count} ${pack.count === 1 ? "voucher" : "vouchers"}`}</span>
                    {pack === best && packs.length > 1 ? <Badge variant="soft" color="accent">Best value</Badge> : null}
                  </span>
                  <span className="text-sm text-h-muted">
                    {live && pack.name ? `${pack.count} vouchers · ` : ""}{money(pack.each)} each
                  </span>
                </div>
                <NumberFlow value={price(pack)} locales="en-US" format={{ style: "currency", currency: "USD", minimumFractionDigits: price(pack) % 1 ? 2 : 0, maximumFractionDigits: 2 }} className="text-5xl font-medium leading-none tracking-tight tabular-nums" />
              </div>
              <Button size="lg" className="hidden w-full min-[960px]:flex" onClick={buy} disabled={buying || loggingIn} pending={buying || loggingIn}>{buyContent}</Button>
              {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
              <Description>
                {pack.priceIncludesTaxesAndFees ? "Taxes and fees included. " : "Taxes and fees added at checkout. "}
                Pick your game and seat when you redeem.
              </Description>
            </Card>
          </div>
        </section>
      )}

      {pack && <DockBar title={pack.price} hint={`${pack.count} ${pack.count === 1 ? "voucher" : "vouchers"}`} action={<DockButton onClick={buy} disabled={buying || loggingIn} pending={buying || loggingIn}>{buyContent}</DockButton>} />}
      {handoffToCheckout ? <CheckoutHandoffOverlay /> : null}
    </div>
  );
}
