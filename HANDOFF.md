# Blocktickets Next.js app — developer handoff

Next.js 16 (App Router) · Tailwind CSS v4 · shadcn/ui (`components/ui`, `components.json`) · React 19 · TypeScript.
Fan app + marketing site. Design rules: `DESIGN-SYSTEM.md`.

## Run it

```bash
cp .env.example .env.local   # set NEXT_PUBLIC_API + NEXT_PUBLIC_STRIPE_KEY
npm install
npm run dev                  # http://localhost:3000
npm run build
```

## What's in here

**Marketing (unchanged):** `/`, `/our-story`, `/case-study/[slug]`

**Fan app (ported from CRA frontend):**
- Auth: `/login` (real OTP via Strapi)
- Discovery: `/browse`, `/search`, `/venue/[slug]`, `/[slug]` org storefronts
- Purchase: `/e/[slug]/[shortcode]`, `/e/.../tickets`, `/checkout`, success
- Packages/flex: under org + venue paths
- Wallet: `/my-events`, transfers, listings, settings (+ subpages)
- Special: fundraise, group, F&B menu, legal pages

## Env

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API` | Strapi API base (include `/api`) |
| `NEXT_PUBLIC_STRIPE_KEY` | Stripe publishable key |
| `NEXT_PUBLIC_CLIENT_ENV` | optional: `production` / `development` |
| `NEXT_PUBLIC_IP_DATA_API_KEY` | optional phone geo default |
| `NEXT_PUBLIC_GROWTHBOOK_API_HOST` | GrowthBook CDN host |
| `NEXT_PUBLIC_GROWTHBOOK_API_KEY` | GrowthBook client SDK key |
| `NEXT_PUBLIC_INTERCOM_APP_ID` | Intercom workspace app ID |
| `NEXT_PUBLIC_TRACKING_DEBUG` | optional: `true` for tracking console logs |

Org-scoped pixels (GTM, Meta, TikTok, LinkedIn, Google Ads) come from Strapi organization fields — not env vars.

## Known gaps vs old CRA

- Package purchase opens seatmap selection (same flow as CRA), then carts selected seats
- Static export removed — deploy needs a Node server (`next start`) or compatible host
- Section-cover venues (NMSU/Aggie) use click-to-zoom; some venue-specific seam blending from the CRA map is simplified

---

# Handoff to Codex (temporary), written 2026-11-10

Read `AGENTS.md` first for the working rules. The owner will take the project back afterwards, so keep changes small, on a branch, and leave notes here.

## Where things are
- Repo: `/Users/joana/Downloads/blocktickets-new-source`, GitHub `flor3nc/blocktickets` (private), branch `main`. Tag `start-point` marks the first commit.
- `.env.local` is **not** in git (ignored). Copy it from the owner's machine or create it from `.env.example`.
- Design system: `DESIGN-SYSTEM.md`. Components: `components/ui/*.tsx` with `*.stories.tsx` next to each. Tokens: `app/globals.css`.
- Quality tools: `scripts/quality/visual.mjs` (needs Chrome; set `CHROME_PATH` if it is not at the macOS default), `scripts/check-stories.mjs`, CI in `.github/workflows/ci.yml`.
- A backup of the folder from 2026-11-09 (before the style-approach reversal) is `~/Downloads/blocktickets-new-source-backup-2026-11-09.tgz`.

## State of the component library
- 93 component files in `components/ui` (89 with stories, the rest are helpers), 530 stories. All are shadcn-based, styled with `cva` and utilities.
- `npm run visual` matches the macOS baseline for all 530 stories (checked 2026-11-10). Baselines live in `tests/visual/baseline/darwin` and `tests/visual/baseline/linux`. `npm run check` passes (0 lint errors in the library, 35 warnings).
- History worth knowing: components were briefly moved to BEM class stylesheets and then moved back. If you find a leftover reference to `styles/components`, `*__*` class names or `check:classes`, it is a stale remnant: remove it.

## Open items, most useful first
1. **CI visual enforcement is pending owner review.** GitHub compares against `tests/visual/baseline/linux`. The manual **Generate Linux visual baseline** workflow uploads `visual-baseline-linux` for download and review. After the owner reviews the platform split, remove `continue-on-error` from the `visual` job.
2. **Hover, press, focus and closed popovers are not covered by the visual check.** A calendar click bug (selected day looked deselected under the pointer) was found by hand on 2026-11-10 and fixed. Other components that sit on top of Button's hover and press styles (pagination, date-range presets, carousel buttons) have not been tested by hand.
3. **35 lint warnings** from the new strict React Compiler rules in `components/ui`, `lib/auth.ts`, `lib/cart.ts` (refs read during render, state set in effects). Fix as components are touched.
4. **Website code lint:** `npm run lint` (all files) reports about 370 errors outside the library (legal pages, organisms, app): unescaped entities, `<a>` instead of `<Link>`, hooks rules. Not in the CI gate; a separate cleanup.
5. **Stock shadcn components not yet restyled** (listed in DESIGN-SYSTEM.md section 15): bubble, carousel, chart, collapsible, direction, item, message, message scroller, navigation menu, resizable, scroll area, sidebar, sonner. Do one at a time, only when asked.
6. Pressed toggles may scale twice (0.97 twice); not verified on screen.

## First steps for the new agent
1. `npm install`, create `.env.local`, `npm run dev` and `npm run storybook`.
2. `npm run check` (should pass), then open Storybook and look at one component in dark and light.
3. Create a branch for your work: `git switch -c <short-name>`. Commit after each verified step; push only when the owner asks.
4. Ask the owner what to do first. Do not start a broad refactor.

## Starter prompt for Codex
> You are taking over a Next.js 16 + shadcn project for a short time. Read AGENTS.md and HANDOFF.md first and follow their rules (no deploys, commit and push only when asked, components stay shadcn + cva + utilities, update the story and DESIGN-SYSTEM.md with every component change). Run `npm run check`, confirm it passes, then wait for my instruction before changing anything.

