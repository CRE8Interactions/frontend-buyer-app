---
name: key-tile-style
description: The blocktickets dark key-tile style (Linear-like product-tour tiles) for calm status messages, empty or hand-off states and "not here, use that instead" moments. Use when a page needs a message with a small illustration and should not shout: a desktop where only phones show the QR, an ended or transferred ticket, a feature that lives on another device, an empty state. Covers the tile, the faded field, the lit tile, the message text and what not to do.
---

# Key tile style

A quiet, dark, hairline style for messages that are not the main action. It is the style the user liked on the desktop QR hand-off ("Your QR code lives on your phone") and the transferred-ticket status. Reference: Linear's product-tour tiles, a field of dark keys with faint icons fading at the edges and one key brighter in the middle.

Code: `components/organisms/KeyTiles.tsx` (`KeyTile`, `KeyTileField`, `TileMessage`, `PhoneHandoff`, `EndedCard`). Storybook: **Tickets / Key tiles**. Read the story and the file before building a new use. Reuse these parts, do not redraw them.

## The recipe

1. **Tile:** 52px square, 15px radius, 1px hairline `foreground/11%`, a vertical gradient from `foreground/9%` to `foreground/3%`, a 1px inner top highlight. One faint Phosphor `fill` icon at 22px, `foreground/26%`.
2. **Field:** 5 x 3 tiles, 8px gap, the middle one empty. Each tile fades by its distance from the middle (about 30% per column, 32% per row, never below 15%). Over the whole field a radial mask (`62% 72%`, solid to 18%) dissolves the edges. The field is about 184px tall and may sit slightly negative-margined so there is no dead air around it.
3. **Lit tile:** one tile only, on top of the middle: `#2a2c33` to `#15161a`, `white/25%` border, a stronger inner highlight and a soft drop shadow, a `bold` white icon at 28px. Motion: a slow 3.2s scale lift 1 to 1.06 and back. Nothing else moves. Off when the user prefers reduced motion.
4. **Message:** under the field, centred. Headline 16px semibold, tight leading, `text-balance`. Body 14px muted, `text-pretty`, max about 34 characters wide. 20px (`gap-5`) between field and text.
5. **Theme:** resting tiles are drawn with the text colour at low opacity (border 11%, fill 9% to 3%, icon 26%), so they show on a dark and on a light sheet. The lit tile stays dark with a white icon in both themes (it reads as a dark key on light, and a bright one on dark). Never hard-code white for resting tiles: they vanish on the light theme.

## Choosing the icons

Surrounding icons must belong to the subject so the field reads as one idea, not decoration. For tickets: calendar, wallet, bell, location, price tag, ticket, transfer (paper plane), printer, receipt, clock, people, shield, phone, seat. For another subject pick 13 icons that a person on that subject would recognise. The lit icon says what this message is about (QR code for the code hand-off, paper plane for transferred, clock for past).

## Copy

- Say where the thing lives and what to do, in a headline and one short body. "Your QR code lives on your phone. Open Blocktickets on yours at the gate, or add your tickets to Apple or Google Wallet."
- Never assume the device or the person: not "leave the laptop", not "you only have a laptop".
- Sentence case, US spelling, no uppercase labels, no unverified numbers, no emoji.
- One status per message. Do not repeat it elsewhere on the same sheet (the old "These seats were transferred" line under the buttons was removed on desktop for that reason).

## Do not

- Brand-colour glows, scan lines, pulse rings, phone illustrations, tilted devices: all tried and rejected on this surface.
- A second lit tile, borders heavier than 25%, icon opacity above about 25% on resting tiles.
- Boxes around the whole block: it sits straight on the sheet.
- Copy-link buttons or QR codes in the message: the point is that the code is not here.

## Where it is used

`WalletQr` (in `WalletPass.tsx`) draws the real QR on phones and tablets and `PhoneHandoff` on a desktop (decided by `useShowCode`, `lib/useShowCode.ts`); with `ended` set it draws `EndedCard` instead. Earlier tries are parked in `Blocktickets-Team/parked/phone-handoff-*`.
