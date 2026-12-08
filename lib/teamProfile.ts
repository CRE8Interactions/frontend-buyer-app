/**
 * Team accounts: one email, several profiles.
 *
 * A buyer has their regular Blocktickets wallet (/wallet) and, for each team whose season tickets, flex packs or club they hold, a team account
 * (/my-tickets) that is that same wallet rebranded as the team and filtered to it. Switching is a cookie (`bt-profile`) plus a link; nothing is
 * signed out, because the email is the same.
 *
 * Backend (not wired yet, like memberships): one read for the signed-in buyer,
 *
 *   GET /buyer/profiles   ->   { teams: string[] }      the team slugs the buyer holds something with
 *
 * and until it is, the demo buyer belongs to the teams listed in DEMO_TEAMS.
 */

import { TEAMS, type Team } from "@/app/[slug]/teams";

export const PROFILE_COOKIE = "bt-profile";

/** the teams the demo buyer has a team account with */
export const DEMO_TEAMS = ["nm-state"];

export const teamAccounts = (): Team[] => DEMO_TEAMS.map((s) => TEAMS[s]).filter(Boolean);

/** what each team calls its club, its giving fund and its fans; the account's wording comes from here, never from the page */
export type TeamAccountCopy = {
  /** the heading on the sign-in screen */
  welcome: string;
  /** short name on the bar ("NM State") */
  short: string;
  club: string;
  /** funds a gift can go to */
  funds: string[];
  /** a level ladder for giving, lowest first; `at` is dollars given in the year */
  ladder: { name: string; at: number }[];
  /** where "Make a gift" lands */
  giveHref: string;
};

export const TEAM_COPY: Record<string, TeamAccountCopy> = {
  "nm-state": {
    welcome: "Welcome, Aggie Nation.",
    short: "NM State",
    club: "Aggie Club",
    funds: ["Aggie Club Annual Fund", "Football Excellence Fund", "Student-Athlete Scholarship Fund"],
    ladder: [{ name: "Aggie", at: 0 }, { name: "Aggie Booster", at: 1000 }, { name: "Crimson", at: 5000 }, { name: "Aggie Champion", at: 10000 }],
    giveHref: "/nm-state",
  },
};

export const copyFor = (slug: string): TeamAccountCopy =>
  TEAM_COPY[slug] ?? { welcome: `Welcome to ${TEAMS[slug]?.name ?? "your team"}.`, short: TEAMS[slug]?.name ?? "Team", club: "Club", funds: ["Annual Fund"], ladder: [{ name: "Supporter", at: 0 }], giveHref: `/${slug}` };

/** the profile the buyer last chose: a team slug, or null for the regular wallet (browser only) */
export function currentProfile(): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${PROFILE_COOKIE}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) || null : null;
}

/** remember the choice and go there: a team slug opens that team's account, null the regular wallet */
export function switchProfile(slug: string | null) {
  document.cookie = `${PROFILE_COOKIE}=${slug ? encodeURIComponent(slug) : ""}; path=/; max-age=${slug ? 2592000 : 0}; samesite=lax`;
  /* the sample-data link (?demo) travels with the switch, so a demo stays a demo */
  const demo = new URLSearchParams(window.location.search).has("demo") ? "&demo" : "";
  window.location.assign(slug ? `/my-tickets/?team=${encodeURIComponent(slug)}${demo}#tickets` : `/wallet/?${demo.slice(1)}#tickets`);
}

/** The team's colours as the library's accent tokens, for what renders outside the team frame (the ticket sheet is a portal, so it does not inherit them). */
export function teamVars(slug?: string): React.CSSProperties | undefined {
  const t = slug ? TEAMS[slug] : undefined;
  if (!t) return undefined;
  const on = t.onColor ?? "#fff";
  return {
    ["--t" as string]: t.color, ["--on-t" as string]: on, 
    ["--green" as string]: "var(--t)", ["--on-green" as string]: on, ["--green-deep" as string]: "var(--t-ui)", ["--green-l" as string]: "color-mix(in oklab,var(--t) 16%,transparent)",
    ["--color-primary" as string]: "var(--t)", ["--color-primary-foreground" as string]: on, ["--color-ring" as string]: "var(--t-ui)", ["--color-green-deep" as string]: "var(--t-ui)",
    ["--h-accent" as string]: "var(--t)", ["--h-check-fg" as string]: on, ["--h-accent-hover" as string]: "color-mix(in oklab, var(--t) 90%, white 10%)", ["--h-accent-soft" as string]: "color-mix(in oklab, var(--t) 12%, transparent)", ["--h-accent-soft-hover" as string]: "color-mix(in oklab, var(--t) 16%, transparent)", ["--h-accent-selected" as string]: "color-mix(in oklab, var(--t) 26%, transparent)", ["--h-accent-selected-hover" as string]: "color-mix(in oklab, var(--t) 32%, transparent)", ["--h-accent-soft-foreground" as string]: "var(--t-ui)", ["--h-accent-foreground" as string]: on, ["--h-focus" as string]: "var(--t-ui)",
  };
}
