import type { Viewport } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import ThemeFrame from "../[slug]/ThemeFrame";
import { onColor, TEAMS } from "../[slug]/teams";
import { TICKET_STRIP_CSS } from "@/components/organisms/ticket-strip-styles";
import { EVENT_TILE_CSS } from "@/components/organisms/event-tile-styles";
import { PACK_CARDS_CSS } from "@/components/organisms/pack-cards-styles";
import Wallet from "@/components/organisms/Wallet";
import { BUYER_EMAIL } from "@/lib/walletDemo";
import { DEMO_TEAMS, PROFILE_COOKIE, copyFor } from "@/lib/teamProfile";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#0b0b0c" }],
};

export const metadata = { title: "My team account | Blocktickets" };

/* The team account: the same wallet as /wallet, rebranded as one team (its mark in the bar, its colour on the library's accent) and filtered to what
   the buyer holds with that team: single games, season packages, flex packs and passes, plus Transfers, Giving and Profile. The email is the same as
   the regular account, so there is no second sign-in: a buyer switches between the two from the account menu (lib/teamProfile). The team is
   `?team=`, else the profile cookie, else the first team the buyer belongs to. */
export default async function TeamAccountPage({ searchParams }: { searchParams: Promise<{ team?: string }> }) {
  const sp = await searchParams;
  const jar = await cookies();
  const signedIn = process.env.NEXT_PUBLIC_DEMO === "true" || process.env.NEXT_PUBLIC_SKIP_LOGIN === "true" || process.env.NODE_ENV !== "production" || jar.get("bt-session")?.value === "1";
  const slug = [sp?.team, jar.get(PROFILE_COOKIE)?.value, DEMO_TEAMS[0]].find((s) => s && TEAMS[s] && DEMO_TEAMS.includes(s))!;
  if (!signedIn) redirect(`/login?from=${encodeURIComponent(`/my-tickets/?team=${slug}`)}`);
  const team = TEAMS[slug];
  return (
    <ThemeFrame
      color={team.color}
      onColor={team.onColor ?? onColor(team.color)}
      gate="none"
      footer={false}
      brand={{ name: team.name, logo: team.logo, href: `/${team.slug}`, slug: team.slug, short: copyFor(team.slug).short }}
      account={{ name: "Jordan Reyes", email: BUYER_EMAIL }}
      extraCss={`.n{--land:cubic-bezier(.34,1.3,.64,1);--out:cubic-bezier(.23,1,.32,1)}${TICKET_STRIP_CSS}${EVENT_TILE_CSS}${PACK_CARDS_CSS}.tk[data-on="1"]{box-shadow:inset 0 0 0 2px rgb(var(--ink-rgb) / .55)}.wl-list{display:grid;gap:12px;list-style:none;margin:0;padding:0}.pg{--t-ui:oklch(from var(--t) min(l,.55) c h);--green:var(--t);--on-green:var(--on-t);--green-deep:var(--t-ui);--green-l:color-mix(in oklab,var(--t) 16%,transparent);--color-primary:var(--t);--color-primary-foreground:var(--on-t);--color-ring:var(--t-ui);--color-green-deep:var(--t-ui);--h-accent:var(--t);--h-check-fg:var(--on-t);--h-accent-foreground:var(--on-t);--h-focus:var(--t-ui)}:root[data-nt=dark] .pg{--t-ui:oklch(from var(--t) max(l,.68) c h)}.pg .text-primary-foreground{color:var(--on-t)}.pg header.un{--bg:0!important;--fg:1!important}@keyframes tm-shell{from{background-color:rgb(255 255 255 / .6)}}.pg header.un .un-pill .sp-shell{background:var(--t);animation:tm-shell .4s cubic-bezier(.23,1,.32,1) both;box-shadow:0 10px 30px -12px color-mix(in srgb,var(--t) 70%,transparent)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}.pg header.un .un-pill .sp-shell::before,.pg header.un .un-pill .sp-shell::after{display:none!important}.pg header.un .un-pill .un-brand{padding:0 10px 0 0!important}.pg header.un .un-pill{color:var(--on-t)}.pg header.un .un-pill button,.pg header.un .un-pill a,.pg header.un .un-pill [data-slot=kbd]{color:var(--on-t)}.pg header.un .un-pill [data-slot=avatar]{--h-accent-soft:color-mix(in oklab,var(--on-t) 22%,transparent);--h-accent-soft-foreground:var(--on-t)}.un-brand img{filter:none!important;height:28px;width:28px;box-sizing:content-box;padding:6px;border-radius:999px;background:#fff;object-fit:contain}.un-brand{gap:10px}.un-brand span{font-size:15px;font-weight:600;letter-spacing:-.01em;white-space:nowrap;color:var(--on-t,inherit)}.un-bs{display:none}@media(max-width:559px){.un-bn{display:none}.un-bs{display:block;overflow:hidden;text-overflow:ellipsis}.un-brand{min-width:0;gap:8px}}.n button,.n [role=button],.n a,.n summary{-webkit-tap-highlight-color:transparent;touch-action:manipulation}@media(pointer:coarse){.n input,.n textarea,.n select{font-size:16px}}`}
    >
      <Wallet initialScreen="events" team={team.slug} />
    </ThemeFrame>
  );
}
