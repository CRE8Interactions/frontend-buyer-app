# Migrate the checkout redesign (guest step, price breakdown, tablet stacking)

Source branch: `preview/event-tickets-redesign` (one commit, five files).
Paste the **Agent prompt** below into Claude Code or Cursor in the target repo.

## Agent prompt

> Port the checkout redesign from branch `preview/event-tickets-redesign` of `flor3nc/blocktickets`.
> Run `git fetch origin preview/event-tickets-redesign` then `git show FETCH_HEAD --stat` and `git show FETCH_HEAD`.
> Apply it to the target tree (cherry-pick, or copy the diff by hand if the files drifted). Files:
> `app/[slug]/GuestStep.tsx` (new), `app/[slug]/CheckoutScene.tsx`, `app/[slug]/Checkout.tsx`, `app/checkout/page.tsx`, `lib/demo/adapter.ts`.
> Then do the checklist in `docs/MIGRATE-CHECKOUT.md` top to bottom. Use only the app's own components (`TextField`, `Checkbox`, `Button`, `Accordion`, `lib/icon-tile.ts`); no hardcoded inputs, sentence case only.
> Run `npx tsc --noEmit -p .` and load `/checkout` at 375, 768, 900 and 1280px wide before reporting.

## Checklist

1. **Guest gate (the real work).** `app/checkout/page.tsx` shows the step when `!isAuthenticated || searchParams.get("guest") === "1"`. Remove the `?guest=1` preview switch. Today logged-out users are still redirected to login and the cart load needs auth: add a guest cart/session in the API, then drop that redirect.
2. **Submit.** `GuestStep` `onSubmit` only stores details in client state (`guestDraft` in `CheckoutScene.tsx`). Send email, first name, last name and the offers opt-in to the API and attach them to the guest cart. The opt-in checkbox is not persisted anywhere yet.
3. **Payment for guests.** The pay step needs a payment-intent for a guest cart. Demo mode has none, so this path has never run for real.
4. **Price rows** (`ledgerOf` in `app/checkout/page.tsx`). The "Tickets: $X x N" row is `total - fees`, which assumes `cart.total` is all-in. Check against the real API. Tax is always shown (even $0.00) for every cart type; confirm that is wanted.
5. **Tablet stacking.** Order and payment columns stack from 768 to 899px via a `<style>` block next to the `.co-grid` / `.co-pay` classes in `CheckoutScene.tsx`, because new Tailwind variants (`min-[900px]:`, `lg:`) and `globals.css` edits were not picked up in the original dev setup (and `lg` is not 1024px there). If your setup generates classes normally, move it to Tailwind variants. Keep the `matchMedia("(max-width: 899px)")` in sync with that range.
6. **Remove demo leftovers.** The `GET /cart/myCart` route in `lib/demo/adapter.ts` is inert without `NEXT_PUBLIC_DEMO`; delete it if you do not use demo mode.

## Do not change

- Validation is on blur only: the verdict shows after leaving a field and hides while typing.
- All three inputs always render, so browser autofill can fill them. The card must not resize.
- The Edit button on the summary reopens the form filled in (`guestDraft`).

## Verify

- Logged out, `/checkout` shows the guest step; logged in, it goes straight to payment.
- Continue shows the summary chip and the pay step; Edit returns with the data kept.
- 375px: breakdown is an accordion and stretches full width. 768px: one column. 900px+: two columns.
- Not tested yet: real browser autofill, a real phone, Sign in and Edit end to end, 1024px.
