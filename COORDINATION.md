# Shared workflow for Codex and Claude

Use `/Users/joana/Downloads/blocktickets-new-source` for sequential work. Reuse one agreed working branch across handoffs. Changes reach `main` through reviewed PRs. Use separate worktrees only when the owner requests parallel editing.

1. **Claim.** Before editing, read the handoff below and run `git status --short --branch`. If another session owns the checkout, ask that agent directly for a handoff and stay read-only until they release it. Preserve pending edits when switching branches or syncing.
2. **Verify.** The editor owns the component, its Storybook stories, the matching section of `DESIGN-SYSTEM.md`, and both visual baselines. Run the checks in `AGENTS.md` and refresh captures only for intended visual changes. The editor also owns the Linux baseline workflow, which requires an approved branch push.
3. **Commit.** Commit verified component work locally by default. Keep unrelated changes out of the commit. Get the owner's approval before pushing or merging, and require green CI for a merge.
4. **Hand off.** Update the note below with the branch, task, last commit or pending files, checks, and next action. Notify the other agent directly in the app when both are active. The receiving agent reads this note and checks Git status before taking over. The owner only needs to decide scope or approve a push or merge.

## Current handoff

- **Brand and Storybook build:** The local changes on `shared/work` add `npm run build-brand`, which builds Brand and Storybook into `.brand-dist`. Components is derived from the built index and renders live stories from `components/ui`. Brand uses the shared navigation, search, directory, preview controls, links, and Modal API tables. Code and fullscreen stay within Brand. The dedicated `blocktickets-brand` Vercel project is configured for the build and output directory. Git linking returned a GitHub login connection requirement. The changes are pending in Git and no deployment was published.

- **Component preview toolbar:** The local brand docs have site appearance controls, component Storybook links, Copy Markdown, and independent preview themes and widths. Canvas colors are set in the Storybook iframe head and the brand docs reveal the iframe after its themed story mounts. Browser checks covered delayed dark loading, independent themes, viewport resizing, and pointer input in a scaled tablet preview. Four Storybook visual comparisons passed.

- **Brand and components preview:** The local guide at `/brand/` on port 3000 has four top-level sections, a flat directory of all 91 components, full-page examples, and a dedicated Modal guide with Preview and Code tabs, twelve variant sections, and a props reference. Desktop, phone, fullscreen, theme, and navigation checks passed in Chrome. The library checks and four scoped visual comparisons passed. The docs are available in development.

- **Storybook themes and catalog:** The branded manager and Light/Dark controls are running on port 6006. The static catalog at `/catalog/index.html` uses the same stories and supports side-by-side comparison. The build, library checks, seven macOS visual comparisons, and browser checks of both interfaces passed. Local static output is in `storybook-static/`.

- **Storybook sidebar:** Eight folders organized by use, Introduction shortcuts, and sidebar configuration are pending locally on `shared/work` and running on port 6006. All 656 original story and docs IDs still resolve. Library checks, browser navigation, and eight representative macOS visual comparisons passed.

- **Dialog:** The responsive panel, six sizes, backdrop and scroll options, 14 stories, design notes, and macOS captures are pending locally on `shared/work`. The library checks and all 14 scoped visual comparisons passed on port 6006. Include these stories in the next Linux baseline run.

- **Branch:** `shared/work` in the Downloads checkout, based on GitHub `main` at `a421377`.
- **Completed:** Checkbox `cc6cdff` and Drop Zone `e2dddb7` are committed locally with their stories, design notes, and macOS captures. `npm run check` passed. The targeted macOS visual run compared 26 stories with zero differences. Keyboard and pointer interaction checks passed in Storybook.
- **Pending:** The Input component, story, design note, and macOS capture remain uncommitted, alongside the coordination docs. The pre-sync stash is retained as a recovery copy.
- **Inline Select:** Component, five stories, design note, and macOS captures are pending locally on `shared/work`. `npm run check`, five visual comparisons, and browser interactions in both themes passed on port 6006. Include these stories in the Linux baseline run.
- **Linux captures:** GitHub Actions run 42798738397 generated 539 captures. Only the 26 affected Checkbox and Drop Zone captures differed, and they are committed locally in `b7a10df`.
- **Native Select and menu corners:** Native Select examples, the inset chevron, 16px dropdown option corners, and the scoped macOS captures are pending locally on `shared/work`. Include them in a future Linux baseline run.
- **PR:** [#4](https://github.com/flor3nc/blocktickets/pull/4) is open against `main` at `b7a10df`. Both CI jobs passed. Linux compared 539 stories with 0 changed, 0 new, and 0 removed. The PR is waiting for the owner’s merge decision. Input, Inline Select, and coordination edits remain separate local work.

## Handoff: Brand shell retouch (Claude, uncommitted, not deployed)
- `.storybook/brand-controls.tsx`: shared shadow stylesheet now includes Tailwind's `--tw-*` defaults in `@layer properties` (shadow roots ignore `@property`, so translate/ring/shadow utilities were broken in every mounted control, e.g. the search icon offset). Component directory renders library `Card` links; All/UI/Graphic toggle hidden on the Components tab; phone tabs tightened.
- `app/api/brand-preview/component-docs.css`: phone header is one row (108px) again.
- Still to do: HeroUI-Pro-style pass on sidebar, toolbars and guide pages.

## Handoff: tabs, toggle group and brand switches (Claude, uncommitted, not deployed)
- Library: `Tabs` default is now the neutral soft pill (HeroUI primary look: 40px track, 32px tabs); new `tone`, `separator`, `align`; vertical pill and underline; pointer clicks show no focus ring. `ToggleGroup` gained `tone`, `separator`, `disallowEmptySelection` and a new story set. New tokens `--h-accent-selected*` and `--h-neutral-*` in `app/globals.css`.
- Brand: every `.seg` switch (114) is mounted as soft neutral Tabs from `.storybook/brand-controls.tsx`.
- Needs `npm run visual:update` for Toggle, Toggle group and Tabs baselines before CI passes. Nothing committed.

## Handoff: team storefront redesign (Claude, uncommitted, not deployed)
- `/nm-state` (`app/[slug]/page.tsx`) now renders `app/[slug]/TeamStudio.tsx` with `app/[slug]/styles.ts` inside the concept `Nav`/`Footer` shell, like `/browse`. Matchup-poster hero with cursor-driven crest cards, ticker, stub schedule, lanyard season passes, fanned flex packs, venues.
- `components/organisms/ClientProfile.tsx` (the previous page) is untouched and no longer imported. Lint and type check pass for the three files; checked in the browser at 1440 and 375, dark and light.
- Team data and theming now live in `app/[slug]/teams.ts` (one entry per slug: colour, logo, crest, photo, featured games, events, passes, flex packs). `page.tsx` sets `--t`, `--on-t` and `--photo` on the wrapper; a slug without an entry falls back to `nm-state`.

## Handoff: Browse updates carried to the team storefront (Claude, uncommitted, not deployed)
- `app/[slug]/TeamStudio.tsx` and `styles.ts` now follow the current `/browse` events block: search and sport filter in one `.tm-finder` panel (zero-count sports disabled), list/tiles toggle remembered in `br-view`, library `Status` chip with a plain-text sport label, icon-only hero arrows, frosted sticky month bar on phones, and the Browse row hover details. Tiles use the team colour for the poster. Team-colour buttons, crests, ticker, passes and flex packs are unchanged.

## Handoff: event ticket page redesign (Claude, uncommitted, not deployed)
- `/e/<slug>/<code>/tickets` is rebuilt in `app/e/[slug]/[shortcode]/tickets/`: a server page (`page.tsx`, `event.ts`) so there is no loader, `EventStudio.tsx` (stage, die-cut ticket with party size and price levels, countdown, game-day timeline), `Surface.tsx` (the sport's playing surface as line art), `styles.ts` (`EV_CSS`), and `loading.tsx` (a quiet shell with no spinner, replacing the app-wide launch loader for this route).
- After the ticket, it reuses the season flow: `SeasonScene` (real seat map), `CheckoutView`, `DoneView`. `SeasonScene` gained optional `eventMode` and `startParty`; `TeamShell` gained `gate="none"`; `sides()` in `live-team.ts` is now exported.
- `PremiumTicketing` and `BrandLoader` are untouched and still used by the general-admission page (`/e/<slug>/<code>`), `ClientProfile` and `app/loading.tsx`.

## Handoff: storefront sub-pages (Claude, uncommitted, not deployed)
- `/season-tickets`, `/flex-pack` and `/venue/[slug]` now use the storefront's look: `app/[slug]/shell.tsx` (Nav, Footer and the team's three theme properties), `Stage.tsx` (the short hero), `SeasonStudio.tsx`, `FlexStudio.tsx`, `VenueStudio.tsx` and `pages-styles.ts` (`PG_CSS`). The old `SeasonPurchase`, `FlexPurchase` and `VenueProfile` organisms are untouched and no longer imported by those routes.
- The purchase flows are the same demo flows (seat map, hold, checkout, confirmation). Flex now has a pack picker fed by the team's `flex` list.
- Venue pages are data-driven: `venueSlug()` and `getVenue()` in `teams.ts`; optional `venueInfo` per venue (capacity, blurb). Venue cards on the storefront link to `/venue/<slug>`. An unknown slug falls back to Aggie Memorial Stadium, as before.
- Event ticket pages (`/e/...`) are not part of this change.
