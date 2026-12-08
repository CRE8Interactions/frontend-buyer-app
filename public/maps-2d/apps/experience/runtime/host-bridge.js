// Host contract, version 1: how a page that embeds the player talks to it.
//
// Open the player with ?host=1 (and, when the page is on another origin, &hostOrigin=<that origin>). In host mode the player draws the map, the minimap, the
// controls, the section chip and the 3D view, and leaves everything that decides what a buyer is offered to the page around it: its own seat card, sample
// inventory and sample notices are off. A seat tap or a section tap is reported to the page instead of opening a card, and the page answers with messages.
//
// Messages are plain objects sent with window.postMessage between the page and the player's frame.
//
//   player -> page   { source: 'maps2d', v: 1, type, ... }
//     ready            the map is loaded: { venue, seats, sections: [{ id, name }] }. Sent again when the page sends hello.
//     inventoryApplied the answer to an inventory message: { revision, applied, matched, unmatched, unmatchedSample }
//     seat             a seat was tapped: { seat: ref, status }  (status: available, sold, locked, held, killed or unassigned)
//     section          a section was tapped or opened by the buyer: { section: { id, name } }
//     cart             the player's own picked seats changed (the buyer added one in the 3D view): { seats: [ref] }
//     seatViewLook     the buyer turned the open 3D view: { angle } in radians, in the map's plane (0 = toward +x, clockwise on screen)
//     seatViewChanged  the 3D view from a seat opened or closed (by the buyer or by the page): { open, seat?: ref }
//     continue         the buyer pressed Continue
//     needMap          (only with ?map=host) the player has no map yet and asks the page for the ticketing API's seat map; the page answers apiMap { map } (the API response as it holds it)
//     loadFailed       the player could not load its map: { message }. The page may fall back to its own map. in the 3D view (the view has closed): the page goes on to checkout
//
//   page -> player   { target: 'maps2d', v: 1, type, ... }
//     hello            ask for ready again
//     inventory        what is for sale: { revision?, currency, seats: [{ ...ref, price, offer?, status? }] }
//                      price is an integer in minor units (cents); offer names the offer ("Standard admission" when left out); standard: true marks the event's default offer (no chip on the hover card); status defaults to available.
//                      A seat that is not listed is not for sale (it is drawn like a taken one). Send the whole list each time; the newest revision wins.
//     selection        the seats picked: { seats: [ref] }, replacing what was picked
//     focus            { section } (a name or an id) or { seats: [ref] }: go to that section unless the map is already in it (a pick never zooms the map out), and give
//                      the seats the player's own focus: the same pulsing ring on every seat, and the blur cleared around each. An empty selection clears the focus.
//     seatView         open the 3D view from a seat: { seat: ref };  closeSeatView closes it ({ animate: true } flies back to the map);  seatViewTo { seat, seats } moves an open view to other picked seats
//     snapshot         { key, section, row? }: a still of the 3D view from the middle seat of that section (its middle row, or the row named), answered with
//                      { type: 'snapshot', key, url } (a JPEG data URL, or null when the venue has no 3D view or the seat is unknown). Answered one at a time.
//     theme            { theme: 'light' | 'dark', background? }: background is a CSS colour for the floor of a light map (the page's own panel colour); leave it out for the player's own
//     party            { n }: how many tickets the buyer wants. With more than one, hovering a seat shows the stretch of seats that would be picked with it, and the
//                      seats picked are one group wherever they are hovered.
//     viewPhotos       { photos: { '108': url, '108:B': url, ... } }: pictures of the view, by section name or 'section:row', shown on the hover card (a group of seats
//                      uses the row's or section's picture, not one seat's).
//     layout           { phone: true | false }: whether the page is laid out for a phone. A phone zooms by pinch, so the player shows no zoom buttons and only
//                      "find my seats" once seats are picked; the width of the player's own frame says nothing about that.
//                      covered: true (with phone) when the page's sheet is over the map: the seat key and the minimap step aside until the map has the whole screen.
//                      insets: { top, right, bottom, left } in CSS px, the room the page's own overlays take over the map's edges: the whole venue and the camera on picked
//                      seats are fitted into what is left (on a phone the player adds its own seat key row at the bottom).
//     deckLive         { bottom, live }: a phone, the deck's height while it moves; the seat key and the map buttons follow it with no easing (live: false when it rests). The camera does not move.
//
//   ref   a seat named either by the player's own id, { id }, or by what a ticket says, { section, row, number }. The second form is how a page whose seat ids
//         differ from the venue folder's finds the same seat: names are compared ignoring case, spaces and punctuation ("Club B" is "clubb"). A seat the
//         player cannot find is counted in inventoryApplied.unmatched and skipped.
//
// Not yet in the contract: general-admission pools and the player asking for a hold. A focus with seats puts the camera on those seats (centred, row level).
// The page can also name its team colour in the player's address (?team=%23rrggbb): seats and section covers take that colour's shades; picked seats stay green.
import { emptyInventory } from './model.js';

export const HOST_VERSION = 1;
const norm = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const STATUSES = ['available', 'locked', 'sold', 'held'];

/** installed early (before the map loads) so a tap can find it; start() is called once the map is ready */
export function createHostBridge({ origin = location.origin } = {}) {
  /** @type {any} */ let api = null;
  let index = null, indexFor = null, lastCart = '', lastSelection = [], revision = 0, party = 1, emptyTimer = 0, pickedIds = null, pickedFor = null, lastTheme = '';
  const sent = [];
  let lookBound = false;
  const send = (type, body = {}) => {
    const message = { source: 'maps2d', v: HOST_VERSION, type, ...body };
    sent.push(message); if (sent.length > 50) sent.shift();
    try { if (window.parent !== window) window.parent.postMessage(message, origin); } catch { /* the page is gone */ }
  };

  const ref = (seat) => ({ id: seat.id, section: seat.sectionNumber, row: seat.rowNumber, number: seat.number });
  const seatIndex = () => {
    const map = api.map();
    if (indexFor !== map) {
      index = new Map();
      for (const seat of map.seats) { const key = `${norm(seat.sectionNumber)}|${norm(seat.rowNumber)}|${String(seat.number)}`; if (!index.has(key)) index.set(key, seat); }
      indexFor = map;
    }
    return index;
  };
  const resolve = (r) => {
    const map = api.map(); if (!r || !map) return null;
    if (r.id != null && map.seatById.has(String(r.id))) return map.seatById.get(String(r.id));
    return seatIndex().get(`${norm(r.section)}|${norm(r.row)}|${String(r.number)}`) || null;
  };
  // price pins wait for the map's badges (they are built a moment after the page's first message) and are put on again after every inventory
  let pinsWanted = null, pinsTimer = 0;
  const applyPins = (tries = 0) => {
    window.clearTimeout(pinsTimer);
    const player = api.player?.();
    if (!pinsWanted) { player?.setSectionLabels?.(null); return; }
    const labels = new Map();
    for (const x of pinsWanted) { const sec = sectionOf(x?.section), t = typeof x?.label === 'string' ? x.label.trim() : ''; if (sec && t && t.length <= 10) labels.set(sec.id, t); }
    if (labels.size && player?.setSectionLabels) { player.setSectionLabels(labels); return; }
    if (tries < 40) pinsTimer = window.setTimeout(() => applyPins(tries + 1), 200);
  };
  const sectionOf = (name) => {
    const map = api.map(); if (!map || name == null) return null;
    const k = norm(name);
    return map.sectionById.get(String(name)) || map.sections.find((s) => norm(s.name) === k)
      // a name that holds the other ("Standing Room Only" and "Standing Room"): the page and the map can name an area a little differently
      || (k.length > 2 ? map.sections.find((s) => { const n = norm(s.name); return n.length > 2 && (n.includes(k) || k.includes(n)); }) : null) || null;
  };
  const cartSeats = () => [...api.store().cart.values()].flatMap((line) => line.seatIds || []);

  function applyInventory(message) {
    const map = api.map(), store = api.store();
    const inventory = emptyInventory(map, /^[A-Z]{3}$/.test(message.currency || '') ? message.currency : map.currency || 'CAD');
    const offers = new Map(), unmatched = [];
    let matched = 0;
    for (const entry of Array.isArray(message.seats) ? message.seats : []) {
      const seat = resolve(entry);
      if (!seat) { unmatched.push(`${entry?.section ?? '?'} ${entry?.row ?? '?'} ${entry?.number ?? entry?.id ?? '?'}`); continue; }
      const price = Number(entry.price);
      if (!Number.isSafeInteger(price) || price < 0) continue;
      const name = String(entry.offer || 'Standard admission'), key = `${name}|${price}`;
      let offerId = offers.get(key);
      if (!offerId) { offerId = 'o' + offers.size; offers.set(key, offerId); inventory.offers[offerId] = { name, standard: !!entry.standard, tiers: [{ id: 'p', name: 'Seat', price }] }; }
      inventory.assignments[seat.id] = offerId;
      if (STATUSES.includes(entry.status) && entry.status !== 'available') inventory.statuses[seat.id] = entry.status;
      matched++;
    }
    for (const section of map.sections) if (!section.ga) inventory.rules[section.id] = { groupSize: 1 };
    // general-admission areas, from the page (it is the source of truth): tickets left, price, open or behind a code. An area the page does not name stays off sale.
    // The page's name for an area can differ a little from the map's ("Standing Room Only" for "Standing Room"), so sectionOf matches loosely.
    for (const entry of Array.isArray(message.ga) ? message.ga : []) {
      const section = sectionOf(entry?.section);
      const price = Number(entry?.price), left = Math.max(0, Math.floor(Number(entry?.available) || 0));
      if (!section?.ga || !Number.isSafeInteger(price) || price < 0) continue;
      const name = String(entry.offer || 'Standard'), key = `${name}|${price}`;
      let offerId = offers.get(key);
      if (!offerId) { offerId = 'o' + offers.size; offers.set(key, offerId); inventory.offers[offerId] = { name, standard: !!entry.standard, tiers: [{ id: 'p', name: 'Ticket', price }] }; }
      // The player shows what the page was told by admin and adds nothing of its own: the tickets left are the page's number, and the capacity is the page's too when it
      // sends one (else it is taken as the tickets left). The map file's own capacity is not mixed in here: admin may have killed part or all of it.
      const capacity = Number.isSafeInteger(entry?.capacity) && entry.capacity >= left ? entry.capacity : left;
      inventory.ga[section.id] = { capacity, sold: capacity - left, offerId, locked: !!entry.locked };
    }
    const next = Number.isSafeInteger(message.revision) ? message.revision : Math.max(revision, store.authoritativeRevision) + 1;
    let result;
    try { result = store.applyAuthoritativeSnapshot(inventory, next); } catch (error) { send('inventoryApplied', { revision: next, applied: false, matched: 0, unmatched: unmatched.length, error: String(error.message || error) }); return; }
    revision = Math.max(revision, next);
    if (result.applied) { api.refresh(); applySelection(lastSelection); }
    send('inventoryApplied', { revision: next, applied: result.applied, matched, unmatched: unmatched.length, unmatchedSample: unmatched.slice(0, 8) });
  }

  function applySelection(seats) {
    const store = api.store(); lastSelection = Array.isArray(seats) ? seats : [];
    store.cart.clear();
    for (const r of lastSelection) { const seat = resolve(r); if (!seat) continue; try { store.addSeat(seat.id, 'p'); } catch { /* not for sale (yet): the next inventory brings it back */ } }
    lastCart = cartSeats().sort().join('|');
    // nothing picked: the focus goes too, but only if it stays that way for a moment: a page that swaps one selection for another can send the empty one in between, and the
    // blur and rings should not fade out and back in for that
    clearTimeout(emptyTimer);
    if (!cartSeats().length) emptyTimer = setTimeout(() => { if (!cartSeats().length) api.focusSeat(null); }, 220);
    (api.repaint || api.refresh)(); // only the picked seats changed, not the inventory: the seats that changed are recoloured, not the whole map
  }

  // Focus keeps the camera where the buyer has it: it goes to a section only when it is not already in that section (so picking a seat never zooms the map out), and a
  // seat gets the player's own focus, the ring and the blur around it.
  // The seats that go together under this seat, for hover and focus: the pick the seat is in, else the party-sized stretch of open seats beside it (the same one the page picks when
  // the seat is tapped: a stretch of the row at one offer, the seat at the middle of nothing in particular but never past the ends). One seat when the party is one.
  function unitFor(id) {
    const map = api.map(), store = api.store(), seat = map.seatById.get(id);
    if (!seat) return null;
    // the picked seats are worked out once per selection (and per map): this is asked for every seat on the map when the seat links are drawn
    if (pickedFor !== lastSelection || pickedIds?.map !== map) { pickedFor = lastSelection; const ids = lastSelection.map(resolve).filter(Boolean).map((s) => s.id); pickedIds = { map, ids, set: new Set(ids) }; }
    const picked = pickedIds.ids;
    /* 2026-11-29 the hover shows exactly what a tap does (the page's rule, SeasonScene pickFromMap): a tap on a picked seat lets that one seat go, and a tap on
       an open seat in the row of a pick that is short of the ticket count adds that one seat, so both light alone; anywhere else (a full pick included) a tap moves
       the pick there as a group of the ticket count, which lights as a group (2026-11-29) */
    if (pickedIds.set.has(id)) return null;
    // 2026-11-29 side by side means the seat numbers step by one (9 and 10); a jump (9 to 13) is an aisle even when the row lists them next to each other
    const num = (x) => String(map.seatById.get(x)?.number ?? ''), near = (x, y) => !/^\d+$/.test(num(x)) || !/^\d+$/.test(num(y)) || Math.abs(num(x) - num(y)) === 1;
    // only a pick short of the ticket count takes a seat back, and only one right next to it (the seats stay side by side); anything else moves the pick (below: the group of the count)
    if (picked.length && picked.length < party && map.seatById.get(picked[0])?.rowId === seat.rowId) {
      const order = map.rowById.get(seat.rowId)?.seats || [], idx = picked.map((x) => order.indexOf(x)), i = order.indexOf(id);
      const lo = Math.min(...idx), hi = Math.max(...idx);
      if (i >= 0 && !idx.includes(-1) && ((i === lo - 1 && near(id, order[lo])) || (i === hi + 1 && near(id, order[hi])))) return null;
    }
    if (party < 2 || store.status(id) !== 'available') return null;
    const row = map.rowById.get(seat.rowId), offer = store.inventory.assignments[id];
    const open = (x) => store.status(x) === 'available' && store.inventory.assignments[x] === offer;
    const i = row.seats.indexOf(id);
    let a = i, b = i;
    while (a > 0 && open(row.seats[a - 1]) && near(row.seats[a - 1], row.seats[a])) a--;
    while (b < row.seats.length - 1 && open(row.seats[b + 1]) && near(row.seats[b], row.seats[b + 1])) b++;
    const length = b - a + 1, size = Math.min(party, length), start = Math.min(i - a, length - size);
    const unit = row.seats.slice(a + start, a + start + size);
    return unit.length > 1 ? unit : null;
  }

  async function focus(message) {
    const seats = Array.isArray(message.seats) ? message.seats.map(resolve).filter(Boolean) : [], seat = seats[0];
    let section = message.section != null ? sectionOf(message.section) : null;
    if (!section && seat) section = api.map().sectionById.get(seat.sectionId);
    // seats: the camera goes to the seats themselves (centred, row-level), never stopping at the whole section first; a section alone: the section view
    const player = api.player?.();
    if (seat && player?.seatsView) {
      const opening = section && api.getState().currentSection !== section.id ? api.showSection(section.id, { silent: true }) : null; // the player's own section state (labels, focus), without its camera
      player.seatsView(seats.map((s) => s.id), 16, false, !!message.centre); // centre: a listing was chosen, so the seats go to the middle even when already in view; replaces the section flight that showSection just started
      api.focusSeat(seats.map((s) => s.id));
      if (opening) { await opening; api.focusSeat(seats.map((s) => s.id)); }
      return;
    }
    if (section && api.getState().currentSection !== section.id) await api.showSection(section.id, { silent: true });
    if (seat) api.focusSeat(seats.map((s) => s.id));
  }

  /* stills of the view from a section, for the page's listing pictures: one at a time (each holds the page for a moment), cached by the player */
  // stills are made one at a time; the page's picked seats come first (message.priority), the list cards' wait behind them
  const shotQueue = []; let shotRunning = false;
  const shotPump = async () => { if (shotRunning) return; shotRunning = true; while (shotQueue.length) { const job = shotQueue.shift(); if (!job.priority) await calm(); let url = null; try { url = job.seatId ? await window.maps2d.seatViewSnapshot(job.seatId, job.hires) : null; } catch {} send('snapshot', { key: job.key, url }); } shotRunning = false; };
  // a still waits until nothing else is moving (the map, the page's deck, a 3D view open), and leaves a gap after each, so a scroll or a pan is never held up by the one before it
  const calm = async () => { for (let i = 0; i < 25; i++) { const vs = api.player?.()?.viewState?.(); if (!(vs && vs.moving) && !document.body.classList.contains('host-live') && !window.maps2d.seatViewState?.()) break; await new Promise((r) => setTimeout(r, 120)); } await new Promise((r) => setTimeout(r, 50)); };

  function snapshot(message) {
    const key = String(message.key ?? ''), section = sectionOf(message.section), has3d = !!window.maps2d.venue?.has3d;
    if (!section || section.ga || !has3d || !window.maps2d.seatViewSnapshot) { send('snapshot', { key, url: null }); return; }
    const map = api.map(), rows = (section.rowIds || []).map((id) => map.rowById.get(id)).filter((r) => r?.seats?.length);
    const row = (message.row != null && rows.find((r) => norm(r.number) === norm(message.row))) || rows[Math.floor(rows.length / 2)];
    const wanted = message.number != null && row ? row.seats.find((id) => norm(map.seatById.get(id)?.number) === norm(message.number)) : null; // a seat of the row by its number, else the middle one
    const seatId = wanted || (row ? row.seats[Math.floor(row.seats.length / 2)] : null);
    const job = { key, seatId, priority: !!message.priority, hires: !!message.hires }; if (job.priority) shotQueue.unshift(job); else shotQueue.push(job); shotPump();
  }

  function receive(message) {
    if (!api || !message || message.target !== 'maps2d' || message.v !== HOST_VERSION) return;
    try {
      switch (message.type) {
        case 'hello': ready(); break;
        case 'inventory': applyInventory(message); if (pinsWanted) applyPins(); break; // the inventory repaints the badges: the pins go back on
        case 'selection': applySelection(message.seats); break;
        case 'focus': focus(message); break;
        case 'seatView': { const seat = resolve(message.seat); const group = (Array.isArray(message.seats) ? message.seats : []).map(resolve).filter(Boolean).map((x) => x.id); if (seat && window.maps2d.venue?.has3d) window.maps2d.openSeatView?.(seat.id, group, { total: typeof message.total === 'string' ? message.total.slice(0, 24) : '', onContinue: () => send('continue') }); break; } // seats: every picked seat, all green in the view; seat: the one it is seen from
        case 'closeSeatView': window.maps2d.closeSeatView?.(!!message.animate); break; // animate: the flight back to the map, not a cut
        case 'seatViewTo': { const seat = resolve(message.seat); const group = (Array.isArray(message.seats) ? message.seats : []).map(resolve).filter(Boolean).map((x) => x.id); if (seat || group.length) window.maps2d.setSeatViewSeats?.(group, seat?.id); break; } // the picked seats changed while the view is open
        case 'snapshot': snapshot(message); break;
        case 'resetView': api.player?.()?.reset?.(); break; // back to the whole venue
        case 'theme': {
          // the page repeats its theme while the player loads: the same one again is skipped (re-theming repaints the whole map)
          const themeKey = `${message.theme}|${message.background ?? ''}`; if (themeKey === lastTheme) break; lastTheme = themeKey;
          window.maps2d.setTheme?.(message.theme);
          // the page may name the colour the map's floor should be (its own panels' colour), so the map and the page read as one surface; light maps only
          const bg = typeof message.background === 'string' && message.background.length < 120 && /^[a-z0-9#(),.%\s/-]+$/i.test(message.background) ? message.background : '';
          if (bg) document.documentElement.style.setProperty('--host-map-bg', bg); else document.documentElement.style.removeProperty('--host-map-bg');
          document.documentElement.classList.toggle('host-bg', !!bg);
          break;
        }
        case 'pins': {
          // price pins: the cheapest price per section, shown in each section's badge (a phone page); an empty list puts the names back
          pinsWanted = Array.isArray(message.pins) && message.pins.length ? message.pins : null;
          applyPins();
          break;
        }
        case 'party': party = Math.max(1, Math.min(20, Number(message.n) || 1)); break;
        case 'viewPhotos': window.maps2d.setViewPhotos?.(message.photos); break;
        case 'layout': {
          document.body.classList.toggle('host-phone', !!message.phone);
          document.body.classList.toggle('host-covered', !!message.phone && !!message.covered);
          document.body.classList.toggle('host-nosheet', !message.phone && !!message.nosheet); // a wide screen with the page's side sheet folded away
          document.body.classList.toggle('host-static', !!message.phone && !!message.static); // a phone page: a fixed overview, the page does the rest
          // the page's overlays (insets, CSS px) plus, on a phone, the player's own seat key row along the bottom: the map is fitted inside what is left
          const i = message.insets && typeof message.insets === 'object' ? message.insets : {}, n = (v) => Math.max(0, Math.min(4000, Number(v) || 0)), keyRow = message.phone ? 42 : 48;
          api.player?.()?.setSafeArea?.({ top: n(i.top), right: n(i.right), bottom: n(i.bottom) + keyRow, left: n(i.left), cut: n(i.cut), fit: Number(message.fit) > 0 ? Math.min(1.5, Number(message.fit)) : 0 }); // the map buttons stand on the right edge only, so they take no bottom room // a phone: the two map buttons stand above the key, bottom right
          document.body.style.setProperty('--host-top', `${n(i.top)}px`);
          document.body.style.setProperty('--host-bottom', `${n(i.bottom)}px`); // a tall player cropped by its card: the bottom controls stay in the visible part // the player's own top cards (the section chip) sit under the page's top overlays
          break;
        }
        case 'deckLive': {
          // a phone: the page's deck is being dragged (or is settling); its top edge is where the seat key and the map buttons stand, so they ride it frame by frame. Only the controls move: the camera and the fit wait for the page's layout message.
          document.body.classList.toggle('host-live', !!message.live);
          document.body.style.setProperty('--host-bottom', `${Math.max(0, Math.min(4000, Number(message.bottom) || 0))}px`);
          break;
        }
        default: send('error', { message: `unknown message type "${message.type}"` });
      }
    } catch (error) { send('error', { message: String(error.message || error), type: message.type }); }
  }

  function ready() {
    const map = api.map();
    send('ready', { venue: window.maps2d.venue?.slug ?? null, has3d: !!window.maps2d.venue?.has3d, seats: map.seats.length, sections: map.sections.map((s) => ({ id: s.id, name: s.name })) });
  }

  const host = {
    active: true, version: HOST_VERSION, sent, receive,
    /** the seats that go together under this one (hover and focus treat them as one), or null for the seat alone */
    unitFor(id) { return api ? unitFor(id) : null; },
    /** the ticket count the page asked for: the seat card says whether a tap adds a seat or moves the pick */
    get party() { return party; },
    /** the player's own seat tap: reported, and the player opens no card */
    onSeat(id) { if (!api) return false; const seat = api.map().seatById.get(id); if (seat) send('seat', { seat: ref(seat), status: api.store().status(id) }); return true; },
    /** the buyer tapped outside the open section: it is let go */
    onSectionCleared(id) { if (!api) return; send('sectionCleared', { section: { id, name: api.map().sectionById.get(id)?.name } }); },
    /** a section the buyer opened (not one the page asked for) */
    onSection(id) { if (!api) return; const section = api.map().sectionById.get(id); if (section) send('section', { section: { id, name: section.name } }); },
    start(playerApi) {
      api = playerApi;
      if (window.__hostLayout) receive(window.__hostLayout); // the page's layout heard while loading: the first fit is already the right one
      window.addEventListener('message', (event) => { if (event.source === window.parent && window.parent !== window) receive(event.data); });
      // seats added in the 3D view change the player's own cart: tell the page
      let viewSeat = null, viewReady = false;
      // the sections in view, once the camera has settled (zoom or pan): a page can narrow its list to what is on the map; whole: the map shows the whole venue
      let lastViewKey = '', settledKey = '', sentView = null; // null: nothing sent yet (an empty view is a real answer)
      setInterval(() => {
        const now = cartSeats().sort().join('|'); if (now !== lastCart) { lastCart = now; send('cart', { seats: cartSeats().map((id) => ref(api.map().seatById.get(id))) }); }
        { const p = api.player?.(), vs = p?.viewState?.(), cv = p?.captureView?.(), key = cv ? cv.values.map((v) => v.toFixed(2)).join('|') + cv.theta.toFixed(2) : '';
          if (vs && !vs.moving && key === lastViewKey && key !== settledKey) { settledKey = key; const ids = vs.atHome ? [] : p.sectionsInView?.() ?? [], msg = vs.atHome ? 'whole' : 'in:' + ids.sort().join('|');
            { const open = window.maps2d.getState?.().currentSection; if (open && !vs.atHome && !ids.includes(open)) window.dispatchEvent(new CustomEvent('maps2d:section-out')); } // the open section is no longer on screen: it is let go (buyer-navigation.js)
            if (msg !== sentView) { sentView = msg; send('view', { whole: !!vs.atHome, sections: ids.map((id) => ({ id, name: api.map().sectionById.get(id)?.name })) }); } }
          lastViewKey = key; }
        if (!lookBound) { lookBound = true; window.addEventListener('maps2d:seat-look', (e) => send('seatViewLook', { angle: e.detail })); }
        const view = window.maps2d.seatViewState?.(), open = view ? view.seatId : null; // closed for the page only once the view has fully gone (its way back into the map is a long dissolve; the page keeps the map full screen until then)
        { const rdy = !!(view && view.ready && !view.closing); if (rdy !== viewReady) { viewReady = rdy; send('seatViewReady', { ready: rdy }); } }
        if (open !== viewSeat) { viewSeat = open; send('seatViewChanged', open ? { open: true, seat: ref(api.map().seatById.get(open)) } : { open: false }); }
      }, 250);
      ready();
    },
  };
  return host;
}
