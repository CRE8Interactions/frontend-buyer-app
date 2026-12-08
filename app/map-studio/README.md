# Map studio: our space

A copy of the event ticket page, so its interface can be changed here without touching the live page. The map in it is either the live SVG map or the WebGL map player.

| Address | What it shows |
|---|---|
| `/map-studio` | the index |
| `/map-studio/<event slug>/<short code>` | the page as it is live (the SVG seat map and its listings) |
| `/map-studio/<event slug>/<short code>?map=player&venue=<slug>` | the same page with the WebGL player as the map, **on the event's real listings** |
| `/map-studio/<event slug>/<short code>?map=player-demo&venue=<slug>` | the player on its own sample inventory in the map slot (no listings panel) |

`venue` is a folder in `public/maps-2d/apps/player/maps`; left out, the default venue.
Example: `/map-studio/niagara-icedogs-vs-brantford-bulldogs/H5nsWeec?map=player&venue=meridian-centre`

## Where things are

`ui/` is the copy. Edit these, not the originals:

| Here | Copied from |
|---|---|
| `EventStudio.tsx`, `Night.tsx`, `Surface.tsx`, `styles.ts`, `useNow.ts` | `app/e/[slug]/[shortcode]/tickets/` |
| `SeasonScene.tsx` (top bar, map card, listing panel, dock, sheets), `SeatListings.tsx`, `SeatFilters.tsx`, `SeasonMotion.tsx`, `SeasonGames.tsx` | `app/[slug]/` |
| `PlayerMap.tsx` | the cart bridge of the old `player-test` page (removed 2026-11-29, in `backups/removed-test-pages-2026-11-29.zip`), as a hook |

Still shared with the live site (not copied): the event loader (`event.ts`), the seat data and listing logic (`SeasonSeatmap.tsx`), checkout (`Checkout.tsx`, `CheckoutSwitch.tsx`), the shell, the stores and the component library. A change to those changes the live page too.

The copies do not follow later changes to their originals. A fix made on the live page has to be made here by hand, and the other way round.

## How the player takes the real listings

`?map=player` opens the player in **host mode** (`?host=1`, contract in `public/maps-2d/apps/experience/runtime/host-bridge.js`, a header comment lists every message). The page and the player talk by `postMessage`; nothing else is shared, so the same pieces work across origins.

- `ui/PlayerSeatmap.tsx` is the page's side. It sends the player what is for sale (the seat store's seat table, which already follows the party size, price and kind filters) by section, row and seat number, the seats picked, and where to look. It turns the player's taps into the calls the SVG map makes (`onSeatPick`, a section tap).
- The player draws the map, minimap, controls, section chip and 3D view. It opens no seat card, keeps no hold timer and shows no sample inventory or notices. The listing panel and the dock beside it own those.
- The API's seats and the venue folder's seats have different ids, so they are matched by section, row and seat number (case, spaces and punctuation ignored). For Meridian Centre and this event all 1,719 listed seats matched, none unmatched. The player reports the count (`inventoryApplied`), so a venue that does not line up shows at once.
- `ui/SeasonSeatmap.tsx` is our copy of the seat data and listing logic. It and the scene must be changed together.

Checked: the listing panel (212 listings) beside the player; opening a listing sends the player to its section with the seats picked; a seat tapped on the player opens its listing in the panel; a section tap narrows the list; the phone layout; the existing player smoke tests plus two new ones that drive the contract through a real frame (`npm run test:map`).

## The 3D view from the listing

Tapping the "View from the seats" picture in an opened listing opens the player's 3D view from the first picked seat, inside the map card (`seatView` in the contract). The player reports when it opens and closes (`seatViewChanged`); on a phone the listing sheet drops to its smallest meanwhile and comes back as it was. Where the player has no 3D to open (no seat picked, or a map that is not the player) the picture opens full size as before. Inside the 3D view the player's own "Change offer" still shows; offers are chosen in the page, so that is the next thing to hide in host mode.

## What the player keeps in host mode

Picking a seat or a listing keeps the player's own focus: the same pulsing ring on every picked seat, and the blur cleared around each. The camera goes to a section only when it is not already in it, so a pick never zooms the map out. The controls are the event page's: find my seats, zoom in, zoom out, and a round back-to-the-whole-map button that shows while the map is away from the whole view. The page tells the player whether it is laid out for a phone (`layout` message), because a narrow map card on a wide page keeps the full controls.

## Any number of tickets

The ticket-count menu starts with **Any**. With Any, every row that has open seats is a listing ("Pick any of 7 seats"), whether its seats are side by side or not. Opening one shows the row seat by seat; tap seats there, or on the map, to pick or take out as many as you like, together or apart. One row at a time: opening another row drops the picks of the first. Each picked seat gets the same pulsing ring and the blur clears around it. "Best seats" is hidden while Any is on. Choosing a number again goes back to listings of that many seats side by side.

Not decided: SeatGeek's way of handling numbers (the plan is to look at it together; its help pages could not be read from here), and whether a real order may hold seats that are apart or leave a single seat alone.

## Hover and focus for a party

With a party of more than one, the player treats the stretch of seats that would be picked with a seat as one unit, as it does for a single seat: hovering it shows the stretch and a card with the seats ("Seats 4-5"), the price of the group and the view from the row; a tap focuses all of them. The page sends the party (`party`) and the pictures of the view (`viewPhotos`); a group uses the row's or section's picture, not one seat's. A picked group is one unit wherever it is hovered.

## Not done yet

- Seat-by-seat camera focus: the player goes to the listing's section, not to the seats.
- General-admission sections are not sent: only reserved seats are.
- Price is sent in USD, hard-coded in `PlayerSeatmap.tsx`.
- Checkout and the done screen were not tested with the player as the map.

## Venue pictures (view from a section, section highlight)

The pictures live in the public bucket as `venues/<venue>/{seat-view,highlights}/<section>.png`. **Keep every one under 1 MB** (a 1400 px wide WebP or JPEG is plenty; the page never shows more than 1400 px). Some venues were uploaded as PNGs of 3 to 35 MB, which is what made the first views slow.

After adding or changing a venue's pictures run `node scripts/make-seat-views.mjs <venue>`: it writes small static copies to `public/seat-views/` and lists them in `lib/seat-view-manifest.json`. The page uses those static files when they are in the manifest; any picture that is not falls back to `/api/seat-view/`, which downloads and shrinks it on the first request (slow the first time on every server instance). The script skips pictures it already made; delete a venue's folder under `public/seat-views/` to make them again.
