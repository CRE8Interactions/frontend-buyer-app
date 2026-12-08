import {sectionAvailability} from './section-availability.js';
import { setPopupVisible, openPopupDialog, seatInformationHTML, passIdsHTML, offerChipHTML, seasonChipHTML, seeViewHTML } from './buyer-popups.js';
import { locatorSVG } from './seat-locator.js';
/* the seat hover card's picture when the venue has 3D: the same still the page's listings show for the section (the view from its middle seat), drawn once per section
   and kept; until it is ready, and when it cannot be drawn, the section preview (the locator) stands in */
const hoverShots = new Map();
let hoverMap = null;
/* the hover card's picture is the seat card's picture frame (Storybook: Map player / Seat card): a 16:9 rounded frame, the picture filling it, a glass label at the
   bottom left and the two dots that say a second picture (the plan) is there. Not interactive: it is a preview of the card a tap opens. */
const CUBE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>';
const PIN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';
const EYE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
/* a hover is not a place to act: the picture carries no label or button ("View in 3D" is on the card a tap opens) */
const hoverFrame = (inner) => `<div class="bt-view bt-view--hover" aria-hidden="true"><div class="bt-view-track"><div class="bt-view-slide">${inner}</div></div></div>`;
const hoverLocHTML = (s) => hoverFrame(`<div class="bt-view-map bt-view-fill">${hoverMap ? locatorSVG(hoverMap, s) : ''}</div>`, 'On the map', PIN, false);
const hoverPhotoHTML = (url) => hoverFrame(`<span class="bt-view-shot" data-ready="true" style="background-image:url(&quot;${String(url).replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c])}&quot;)"></span>`, 'View from the seat', EYE);
/* the view from the seat being hovered, drawn live from the 3D venue (the same still the seat card shows for that seat, kept per seat); until it is drawn the
   thinking orb holds its place, as on the seat card */
function hoverShotHTML(s) {
  const url = hoverShots.get(s.id);
  if (url) return hoverFrame(`<span class="bt-view-shot" data-ready="true" style="background-image:url(&quot;${url}&quot;)"></span>`, 'View in 3D', CUBE);
  if (url === undefined && window.maps2d?.seatViewSnapshot) {
    hoverShots.set(s.id, null);
    window.maps2d.seatViewSnapshot(s.id).then((u) => {
      hoverShots.set(s.id, u || false);
      if (!u) setTimeout(() => { if (hoverShots.get(s.id) === false) hoverShots.delete(s.id); }, 1500); /* a still can fail for a moment (the full 3D view is open, the arena is busy): the plan stands in now, a later hover asks again */
      const card = document.getElementById('map-hover-card'), el = card?.querySelector('.bt-view--hover');
      if (el && card.dataset.shotSeat === s.id) { el.outerHTML = u ? hoverShotHTML(s) : hoverLocHTML(s); card._lastHtml = null; card._lastFirst = card.firstElementChild; }
    }, () => { hoverShots.set(s.id, false); setTimeout(() => { if (hoverShots.get(s.id) === false) hoverShots.delete(s.id); }, 1500); });
  }
  if (url === false) return hoverLocHTML(s); /* no still can be drawn here: the plan */
  return hoverFrame('<canvas class="bt-view-orb" data-hover-orb aria-hidden="true"></canvas>', 'View in 3D', CUBE);
}
import { startingPrice, contrastText } from './buyer-inventory.js';
import { icons } from './icons.js';
import { playerViewport, observePlayerViewport } from './player-viewport.js';
import { mountOrb } from './thinking-orb.js';

// buyer popup controller: session data and callbacks are injected by buyer-app.
export function createBuyerPopupController({
  state: session,
  $,
  buyerSeatInteractive,
  buyerUnit,
  esc,
  gaDetails,
  guard,
  levelColor,
  message,
  money,
  paintSections,
  popupUnlockHTML,
  refresh,
  returnFromSeat,
  restoreSeatView,
  seatDeckLabel,
  seatInfoLabel,
  seatNumberLabel,
  selectedIDs,
  enterSeatView,
  usesPlayer,
}) {
  function dismissPopup() {
    const sectionId = session.currentSection;
    session.focusSeat = null;
    session.suppressSeatPopup = true;
    refresh();
    const badge = [...document.querySelectorAll('.section-annotation-badge:not([hidden])')]
      .find(button => button.dataset.sectionId === sectionId);
    (badge || $('overview'))?.focus({ preventScroll: true });
  }
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || $('seat-popup').hidden || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    dismissPopup();
  });

  function finishPopup(popup, previousFocus, wasVisible) {
    // a card with no seat behind it (a standing section, a sold-out one) is a bottom sheet on a phone too
    if (popup.classList.contains('ga-popup')) { if (sheetMode()) placeSheet(popup); else popup.classList.remove('bt-sheet'); }
    popup.setAttribute('role', 'region');
    popup.setAttribute('aria-label', 'Ticket offers');
    const sectionId = session.map.seatById.get(session.focusSeat)?.sectionId || session.currentSection;
    const section = session.map.sectionById.get(sectionId);
    const level = section ? seatDeckLabel(section, session.map.seatById.get(session.focusSeat)) : '';
    if (level) popup.dataset.level = level;
    else delete popup.dataset.level;
    popup.tabIndex = -1;
    const slot = popup.querySelector('[data-level-slot]');
    if (slot) {
      if (level) slot.textContent = level;
      else slot.remove();
    }
    const replacement = previousFocus?.id ? document.getElementById(previousFocus.id)
      : [...popup.querySelectorAll('[data-tier-id], [data-ga-tier-id]')].find(button =>
        previousFocus?.tier && button.dataset.tierId === previousFocus.tier ||
        previousFocus?.gaTier && button.dataset.gaTierId === previousFocus.gaTier);
    if (previousFocus || !wasVisible) (replacement || popup).focus({ preventScroll: true });
  }

  function buyerHover(hit) {
    if (document.body.classList.contains('map-loading')) {
      setPopupVisible($('map-hover-card'), false);
      return;
    }
    if (session.focusSeat && !window.maps2d?.host?.active) {
      setPopupVisible($('map-hover-card'), false);
      return;
    }
    const card = $('map-hover-card'),
      next = hit?.sectionId || null;
    if (next !== session.hoverSection) {
      session.hoverSection = next;
      paintSections();
    }
    if (
      !hit ||
      session.workspace !== 'buyer' ||
      (!hit.seatId && hit.sectionId === session.currentSection) ||
      session.player?.navigationState().view === 'seat'
    ) {
      setPopupVisible(card, false);
      return;
    }
    delete card.dataset.availability;
    let html, shotFor = null; // the seat whose view the card shows (from a distance: the row's middle seat, one view for the whole row)
    if (hit.seatId) {
      const s = session.map.seatById.get(hit.seatId);
      if (!s || !buyerSeatInteractive(s.id)) {
        setPopupVisible(card, false);
        return;
      }
      const section = session.map.sectionById.get(s.sectionId),
        level = seatDeckLabel(section, s),
        locked = session.store.status(s.id) === 'locked',
        offerId = session.store.inventory.assignments[s.id],
        offer = locked ? null : session.store.inventory.offers[offerId],
        price = startingPrice(offer),
        count = offer?.tiers?.length || 0;
      if (level) card.dataset.level = level;
      else delete card.dataset.level;
      card.className = 'seat-popover';
      // 2026-11-29 from a distance (rows showing in place of seats) the card is the view and the price, as the ticket sites show it; section, row and seat numbers come close up
      if (session.player?.rowLevel?.()) card.classList.add('bt-card-distant');
      const unit = buyerUnit(s.id), group = unit.length > 1, hosted = !!window.maps2d?.host?.active,
        photos = window.maps2d?.viewPhotos || {},
        // a group of seats shows the row's picture (an average of the row), never one seat's
        /* 2026-11-29 from a distance (row bars showing) the card shows the row's view, not one seat's: the middle seat of the row stands for all of it, so every
           hover along a row shows the same picture (and it is drawn once) */
        distant = !!session.player?.rowLevel?.(), rowSeats = session.map.rowById?.get?.(s.rowId)?.seats || [],
        rep = (distant && rowSeats.length && session.map.seatById.get(rowSeats[Math.floor(rowSeats.length / 2)])) || s,
        photo = hosted ? (!group && !distant && photos[s.id]) || photos[`${s.sectionNumber}:${s.rowNumber}`] || photos[s.sectionId] || photos[s.sectionNumber] || null : null,
        has3d = (hoverMap = session.map, hosted && !!window.maps2d?.venue?.has3d),
        photoHTML = !hosted ? '' : has3d ? hoverShotHTML(rep) : photo ? hoverPhotoHTML(photo) : hoverLocHTML(rep);
      shotFor = rep.id;
      html = `${photoHTML}${seatInformationHTML(s, true)}<div class="bt-pass bt-pass--hover${hosted ? ' bt-pass--card' : ''}">${level || (hosted && offer && !offer.standard) ? `<div class="bt-pass-top">${level ? `<span class="bt-chip">${esc(level)}</span>` : ''}${hosted && offer && !offer.standard ? offerChipHTML(offer.name || 'Standard admission', levelColor(offerId, Object.keys(session.store.inventory.offers).indexOf(offerId))) : ''}</div>` : ''}${passIdsHTML(s.sectionNumber, s.rowNumber, seatNumberLabel(unit), group ? 'Seats' : 'Seat')}</div>${locked ? `<div class="bt-price bt-price--locked"><span><img src="./runtime/assets/figma/lock.svg" alt="" aria-hidden="true">Locked offer</span><strong>Unlock to view</strong></div>` : (() => { /* 2026-11-29 the card says what a tap will do (see host-bridge unitFor): remove this seat, add this seat, start a new pick in another row, or pick the group */ const mine = selectedIDs(), pickRow = [...mine].map((x) => session.map.seatById.get(x)?.rowId).find(Boolean), isMine = mine.has(s.id), count0 = window.maps2d?.host?.party ?? Infinity, order = session.map.rowById?.get?.(s.rowId)?.seats || [], idx = [...mine].map((x) => order.indexOf(x)), at = order.indexOf(s.id), beside = at >= 0 && idx.length > 0 && !idx.includes(-1) && (at === Math.min(...idx) - 1 || at === Math.max(...idx) + 1), adds = !isMine && mine.size > 0 && mine.size < count0 && pickRow === s.rowId && beside, fresh = !isMine && mine.size > 0 && !adds; // fresh: a tap moves the pick here /* 2026-11-29 one idea per line: a small label for what kind of tap it is (only when it is not the plain first pick), the count in full ink, and the price with a quiet "from" */
          const kicker = fresh ? 'Move here' : '', main = isMine ? 'Remove this seat' : adds ? 'Add this seat' : group ? `${unit.length} seats` : hosted ? '1 seat' : `${count || 'No'} offer${count === 1 ? '' : 's'}`,
            from = !isMine && !adds && price !== null, amount = isMine ? '' : price === null ? 'Price pending' : money(group ? price * unit.length : price);
          return `<div class="bt-price${kicker ? ' bt-price--kicker' : ''}"><span><i aria-hidden="true"></i><span class="bt-price-what">${kicker ? `<small>${kicker}</small>` : ''}<b>${main}</b></span></span><strong>${from ? '<small>from</small>' : ''}${amount}</strong></div>`; })()}`;
    } else {
      const section = session.map.sectionById.get(hit.sectionId);
      if (!section) {
        setPopupVisible(card, false);
        return;
      }
      const level = seatDeckLabel(section);
      if (level) card.dataset.level = level;
      else delete card.dataset.level;
      let price = null,
        locked = false;
      if (section.ga) {
        const pool = session.store.inventory.ga[section.id];
        locked = !!pool?.locked && !session.store.unlocked.has(section.id);
        if (!locked) price = startingPrice(session.store.inventory.offers[pool?.offerId]);
      } else {
        const available = section.seats.filter((id) => session.store.status(id) === 'available'),
          prices = available
            .map((id) =>
              startingPrice(
                session.store.inventory.offers[session.store.inventory.assignments[id]],
              ),
            )
            .filter(Number.isFinite);
        price = prices.length ? Math.min(...prices) : null;
        locked =
          !available.length && section.seats.some((id) => session.store.status(id) === 'locked');
      }
      const stock = sectionAvailability(session.store, section, session.presentation.nearSelloutThreshold ?? .1);
      card.dataset.availability = stock.state;
      card.className = locked ? 'section-popover locked-section-popover' : 'section-popover';
      html = stock.state === 'killed'
        ? '<strong>Unavailable</strong>'
        : stock.state === 'sold-out'
        ? '<strong><i aria-hidden="true">●</i>Sold out</strong>'
        : locked
        ? `<span>${icons['lock-key']} Locked offer</span><strong>Unlock to view</strong>`
        : `<span>${stock.state === 'nearly-sold-out' ? 'Few left from' : 'From'}</span><strong><i aria-hidden="true">●</i>${price === null ? 'Price pending' : money(price)}</strong>`;      // the tooltip leads with the section it is about: "Sec 104", or the full name where the section has one ("Suite Overflow")
      const tipName = String(section.name ?? '').trim();
      if (tipName) html = `<b class="bt-tip-sec">${esc(/^[A-Za-z]{0,2}\d+[A-Za-z]?$/.test(tipName) ? 'Sec ' + tipName : tipName)}</b>` + html;
    }
    hoverMap = session.map; if (hit.seatId) card.dataset.shotSeat = shotFor || hit.seatId; else delete card.dataset.shotSeat;
    /* compared with what was last written, not with the page: the thinking orb redraws its own canvas, which must not count as a change */
    if (card._lastHtml !== html || !card.firstElementChild || card._lastFirst !== card.firstElementChild) {
      card.innerHTML = html; card._lastHtml = html; card._lastFirst = card.firstElementChild;
      const orb = card.querySelector('[data-hover-orb]');
      if (orb) mountOrb(orb, { state: 'working', size: 64, speed: 0.5, grow: 1.75, dark: document.body.classList.contains('bt-map-dark') });
    }
    setPopupVisible(card, true);
    const area = $('map-area').getBoundingClientRect(), edge = 10, gap = 12,
      badge = document.elementFromPoint(hit.clientX, hit.clientY)?.closest('.section-annotation-badge'),
      rect = badge?.getBoundingClientRect(),
      /* 2026-11-29 a seat's card keeps clear of every seat the tap would pick (the whole pair or run, with their hover halos), not just the point under the pointer:
         at a close zoom a seat is large, and the card used to land on the hovered seat or its partner */
      seatBox = !rect && hit.seatId && usesPlayer() ? (() => {
        const lit = session.player?.hoveredUnit?.() || [], ids = lit.includes(hit.seatId) ? lit : buyerUnit(hit.seatId);
        const bs = ids.map((id) => session.player?.projectSeat?.(id)).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
          .map((p) => p.bounds || { left: p.x - (p.radius || 14), right: p.x + (p.radius || 14), top: p.y - (p.radius || 14), bottom: p.y + (p.radius || 14) });
        if (!bs.length) return null;
        const halo = Math.max(...bs.map((r) => (r.right - r.left) / 4)); // the hover halo reaches about a quarter of a seat past its edge
        return { left: Math.min(...bs.map((r) => r.left)) - area.left - halo, right: Math.max(...bs.map((r) => r.right)) - area.left + halo, top: Math.min(...bs.map((r) => r.top)) - area.top - halo, bottom: Math.max(...bs.map((r) => r.bottom)) - area.top + halo };
      })() : null,
      anchor = rect
        ? {left:rect.left-area.left,right:rect.right-area.left,top:rect.top-area.top,bottom:rect.bottom-area.top}
        : seatBox || {left:hit.clientX-area.left,right:hit.clientX-area.left,top:hit.clientY-area.top,bottom:hit.clientY-area.top},
      /* the part of the map that can be seen: a host page's overlays cover its top and bottom (the offer chips, a cropped drawer), and the seat key and map buttons sit
         along the bottom; the card always lands inside what is left, on whichever side of the seat has room */
      css = getComputedStyle(document.body), px = (v) => Math.max(0, parseFloat(v) || 0),
      keyEl = document.getElementById('availability-legend'), keyRect = keyEl && keyEl.offsetParent ? keyEl.getBoundingClientRect() : null,
      bandTop = px(css.getPropertyValue('--host-top')),
      bandBottom = Math.max(px(css.getPropertyValue('--host-bottom')), keyRect && keyRect.height ? area.bottom - keyRect.top : 0),
      place = () => {
        const width = card.offsetWidth, height = card.offsetHeight,
          minY = edge + bandTop, maxY = area.height - bandBottom - edge - height,
          clampX = (value) => Math.max(edge, Math.min(value, Math.max(edge, area.width - edge - width))),
          clampY = (value) => Math.max(minY, Math.min(value, Math.max(minY, maxY))),
          positioned = [
            {x:anchor.right+gap,y:anchor.top},
            {x:anchor.left-width-gap,y:anchor.top},
            {x:anchor.left+(anchor.right-anchor.left-width)/2,y:anchor.bottom+gap},
            {x:anchor.left+(anchor.right-anchor.left-width)/2,y:anchor.top-height-gap},
          ].map(p => ({x:clampX(p.x),y:clampY(p.y)})),
          clear = p => p.x+width <= anchor.left-gap || p.x >= anchor.right+gap || p.y+height <= anchor.top-gap || p.y >= anchor.bottom+gap,
          cover = p => Math.max(0, Math.min(p.x+width, anchor.right) - Math.max(p.x, anchor.left)) * Math.max(0, Math.min(p.y+height, anchor.bottom) - Math.max(p.y, anchor.top)),
          fit = positioned.find(clear);
        return { fit, best: fit || positioned.reduce((a, b) => (cover(b) < cover(a) ? b : a)) };
      };
    let { fit, best: position } = place();
    /* no side of the seats has room for the whole card (a small map, the seats in its middle): it drops its picture and tries again, so it never sits on the seats;
       only if even that does not fit does it take the side that covers the least of them */
    if (!fit && seatBox && card.querySelector('.bt-view--hover')) { card.classList.add('bt-card-compact'); ({ best: position } = place()); }
    card.style.left = position.x + 'px';
    card.style.top = position.y + 'px';
    card.style.transformOrigin = `${Math.round(hit.clientX - area.left - position.x)}px ${Math.round(hit.clientY - area.top - position.y)}px`;
  }

  function seatPhotoFor(seat) {
    return (
      seat?.viewPhoto ||
      seat?.photo ||
      session.map.sectionById.get(seat?.sectionId)?.viewPhoto ||
      null
    );
  }

  function focusedSeatBounds() {
    if (!session.focusSeat) return null;
    const ids = session.focusIds?.length > 1 ? session.focusIds : buyerUnit(session.focusSeat),
      rects = [];
    if (usesPlayer())
      for (const id of ids) {
        const p = session.player?.projectSeat(id);
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y))
          rects.push(
            p.bounds
              ? { ...p.bounds, closeup: true }
              : {
                  left: p.x - (p.radius || 14),
                  right: p.x + (p.radius || 14),
                  top: p.y - (p.radius || 14),
                  bottom: p.y + (p.radius || 14),
                },
          );
      }
    else
      for (const id of ids) {
        const r = session.svgInfo?.root
          .querySelector(`[data-seat-id="${CSS.escape(id)}"]`)
          ?.getBoundingClientRect();
        if (r?.width && r?.height)
          rects.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
      }
    if (!rects.length) return null;
    return {
      left: Math.min(...rects.map((r) => r.left)),
      right: Math.max(...rects.map((r) => r.right)),
      top: Math.min(...rects.map((r) => r.top)),
      bottom: Math.max(...rects.map((r) => r.bottom)),
      closeup: rects.some((r) => r.closeup),
    };
  }

  function focusedPoint() {
    const b = focusedSeatBounds();
    return b
      ? {
          x: (b.left + b.right) / 2,
          y: (b.top + b.bottom) / 2,
          radius: Math.max(b.right - b.left, b.bottom - b.top) / 2,
        }
      : null;
  }

  // Where each of these seats is on screen, one rectangle per seat.
  function focusRects(ids) {
    const out = [];
    for (const id of ids) {
      let r = null;
      if (usesPlayer()) {
        const p = session.player?.projectSeat(id);
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
          const q = p.radius || 14;
          r = p.bounds ? { ...p.bounds } : { left: p.x - q, right: p.x + q, top: p.y - q, bottom: p.y + q };
        }
      } else {
        const b = session.svgInfo?.root.querySelector(`[data-seat-id="${CSS.escape(id)}"]`)?.getBoundingClientRect();
        if (b?.width && b?.height) r = { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
      }
      if (r) out.push({ id, ...r });
    }
    return out;
  }

  // The rings of seats picked after the first. They are kept and reused (one element per seat), never rebuilt on a redraw: rebuilding one restarts its animation, and a ring that
  // restarts at every redraw is the glitch. Only a seat that has just joined gets the landing animation.
  const extraRings = [];

  function hideExtraRings() {
    for (const el of extraRings) { el.classList.remove('is-visible', 'bt-land'); delete el.dataset.seat; }
  }

  // Several seats picked (host mode: a listing of 2, 4 or 8 seats, or any number in a row): every seat gets the same pulsing ring a single seat gets, and the blur clears around each one.
  function groupFocus(area, veil, ring, ids) {
    const rects = focusRects(ids);
    if (!rects.length) return false;
    const ar = area.getBoundingClientRect(),
      seats = rects.map((r) => {
        const radius = Math.max(r.right - r.left, r.bottom - r.top) / 2 || 16;
        return { id: r.id, x: (r.left + r.right) / 2 - ar.left, y: (r.top + r.bottom) / 2 - ar.top, radius };
      });
    // each seat keeps the ring it had; seats that are new take a free ring (or a new one) and land; rings left over fade away
    const pool = [ring, ...extraRings.filter((el) => el.isConnected)],
      has = new Map(),
      free = [];
    for (const el of pool) {
      const seat = seats.find((c) => c.id === el.dataset.seat);
      if (seat && !has.has(seat.id)) has.set(seat.id, el);
      else free.push(el);
    }
    for (const c of seats) {
      if (has.has(c.id)) continue;
      let el = free.shift();
      if (!el) {
        el = document.createElement('div');
        el.className = 'bt-focus-extra';
        area.append(el);
        extraRings.push(el);
      }
      el.dataset.seat = c.id;
      el.classList.remove('bt-land');
      void el.offsetWidth;
      el.style.setProperty('--breathe-delay', `${-(performance.now() % 2400)}ms`); // every ring breathes on one shared clock, so picked seats pulse together
      el.classList.add('bt-land');
      has.set(c.id, el);
    }
    for (const el of free) { el.classList.remove('is-visible', 'bt-land'); delete el.dataset.seat; }
    for (const c of seats) {
      const el = has.get(c.id), size = c.radius * 2 + Math.max(16, c.radius * 0.4);
      Object.assign(el.style, { left: c.x + 'px', top: c.y + 'px', width: size + 'px', height: size + 'px', borderWidth: Math.max(2, c.radius * 0.045) + 'px' });
      el.style.setProperty('--pulse-spread', Math.max(8, c.radius * 0.2) + 'px');
      el.style.setProperty('--pulse-color', selectedIDs().has(c.id) ? '#97dd62' : '#f5a524');
      el.classList.add('is-visible');
    }
    // the blur clears around every seat, as it does around one (a hole each, joined)
    const step = Math.max(1, Math.ceil(seats.length / 14)),
      layers = seats
        .filter((_, i) => i % step === 0 || i === seats.length - 1)
        .map((c) => { const clear = Math.max(70, c.radius * 2.4); return `radial-gradient(circle at ${c.x}px ${c.y}px, transparent 0, transparent ${clear}px, #000 ${clear + 140}px)`; })
        .join(', ');
    veil.style.maskImage = veil.style.webkitMaskImage = layers;
    veil.style.maskComposite = 'intersect';
    veil.style.webkitMaskComposite = 'source-in';
    veil.classList.add('is-visible');
    return true;
  }

  // back to the single round ring and the blur that is cleared around one point
  function resetGroupFocus(veil) {
    hideExtraRings();
    veil.style.maskImage = veil.style.webkitMaskImage = veil.style.maskComposite = veil.style.webkitMaskComposite = '';
  }

  function updateFocusEffect() {
    const area = $('map-area'),
      point = focusedPoint(),
      visible =
        session.workspace === 'buyer' &&
        !!session.focusSeat &&
        session.player?.navigationState().view !== 'seat' &&
        session.buyerView === '2d';
    let veil = $('seat-focus-veil'),
      ring = $('seat-focus-ring'),
      created = false;
    if (!veil) {
      veil = document.createElement('div');
      veil.id = 'seat-focus-veil';
      ring = document.createElement('div');
      ring.id = 'seat-focus-ring';
      area.append(veil, ring);
      created = true;
    }
    veil.hidden = ring.hidden = false;
    if (!visible || !point) {
      veil.classList.remove('is-visible');
      ring.classList.remove('is-visible');
      hideExtraRings();
      delete ring.dataset.seat;
      return;
    }
    if (session.focusIds?.length > 1 && groupFocus(area, veil, ring, session.focusIds)) return;
    resetGroupFocus(veil);
    // a newly picked seat: the ring lands on it (the animation restarts each time the seat changes)
    if (ring.dataset.seat !== String(session.focusSeat)) {
      ring.dataset.seat = String(session.focusSeat);
      ring.classList.remove('bt-land');
      void ring.offsetWidth;
      ring.style.setProperty('--breathe-delay', `${-(performance.now() % 2400)}ms`);
      ring.classList.add('bt-land');
    }
    const r = area.getBoundingClientRect(),
      x = point.x - r.left,
      y = point.y - r.top,
      radius = point.radius || 16;
    veil.style.setProperty('--focus-x', x + 'px');
    veil.style.setProperty('--focus-y', y + 'px');
    veil.style.setProperty('--focus-clear', Math.max(70, radius * 2.4) + 'px');
    Object.assign(ring.style, {
      left: x + 'px',
      top: y + 'px',
      width: radius * 2 + Math.max(16, radius * 0.4) + 'px',
      height: radius * 2 + Math.max(16, radius * 0.4) + 'px',
    });
    ring.style.borderWidth = Math.max(2, radius * 0.045) + 'px';
    ring.style.setProperty('--pulse-spread', Math.max(8, radius * 0.2) + 'px');
    ring.style.setProperty(
      '--pulse-color',
      selectedIDs().has(session.focusSeat) ? '#97dd62' : '#f5a524',
    );
    if (created) void veil.offsetWidth;
    veil.classList.add('is-visible');
    ring.classList.add('is-visible');
  }

  let seatReturnAnchor = null;

  function updateSeatReturn() {
    const popup = $('seat-popup'),
      state = session.player?.navigationState();
    if (!session.focusSeat) {
      seatReturnAnchor = null;
      $('return-to-seat')?.remove();
      return;
    }
    if (
      !session.player ||
      state?.view === 'seat' ||
      state?.renderMode !== session.buyerView ||
      !$('map-transition').hidden
    ) {
      if ($('return-to-seat')) $('return-to-seat').hidden = true;
      return;
    }
    const key = session.focusSeat + ':' + session.buyerView;
    if (seatReturnAnchor?.key !== key) {
      seatReturnAnchor = { key, snapshot: session.player.captureView() };
    }
    const outOfView = buyerUnit(session.focusSeat).every(
      (id) => session.player.projectSeat(id)?.inViewport === false,
    );
    const button = $('return-to-seat');
    if (button) {
      button.hidden = !outOfView;
      button.onclick = () => restoreSeatView(seatReturnAnchor.snapshot);
    }
  }

  function clearSeatPopupAnchor(popup = $('seat-popup')) {
    popup.classList.remove('seat-anchored');
    delete popup.dataset.direction;
    delete popup.dataset.keyboardDock;
    for (const property of ['left', 'top', 'right', 'bottom', 'transform', 'max-height'])
      popup.style.removeProperty(property);
  }

  // On a phone held upright the seat card is a bottom sheet, not a card floating by the seat: it sits on the bottom edge, opens short (section, row, seat and the
  // offers) so the map and the seat stay in view, pulls up to show the pictures, and pulls down to close. It keeps the card's own glass and contents; the handle is
  // the component library's drawer grabber. Placement is done by the stylesheet; this only sets its state and keeps it above the on-screen keyboard.
  /* A phone held upright. The keyboard makes the page shorter than it is wide, which reads as "landscape" to a media query and used to turn the sheet back into
     a floating card the moment a field was tapped. The tallest the page has been at this width tells which way the phone is really held. */
  const shape = { w: 0, h: 0 }; let sheetDrag = null, sheetClosing = 0;
  const sheetMode = () => { if (innerWidth !== shape.w) { shape.w = innerWidth; shape.h = 0; } shape.h = Math.max(shape.h, innerHeight); return session.workspace === 'buyer' && innerWidth <= 640 && shape.h > innerWidth; };
  function placeSheet(popup) {
    for (const p of ['left', 'top', 'right', 'bottom', 'transform', 'max-height']) popup.style.removeProperty(p);
    const seated = !!session.focusSeat, key = seated ? String(session.focusSeat) : 'section:' + session.currentSection;
    popup.classList.add('bt-sheet'); popup.classList.toggle('seat-anchored', seated);
    const handle = () => { if (popup.classList.contains('bt-sheet') && !popup.querySelector(':scope > .bt-sheet-grab')) { const grab = document.createElement('div'); grab.className = 'bt-sheet-grab'; grab.setAttribute('aria-hidden', 'true'); popup.prepend(grab); } };
    handle();
    const view = playerViewport(), keyboard = Math.max(0, Math.round(innerHeight - view.top - view.height));
    popup.style.setProperty('--bt-kb', keyboard + 'px'); popup.style.setProperty('--bt-room', Math.max(160, Math.round(view.height - 12)) + 'px');
    const typing = popup.contains(document.activeElement) && document.activeElement.matches('input, textarea, select');
    if (popup.dataset.sheetSeat !== key) {
      popup.dataset.sheetSeat = key; popup.scrollTop = 0;
      if (!sheetDrag && (seated || session.currentSection)) { sheetClosing = 0; popup.style.removeProperty('transition'); popup.style.removeProperty('translate'); } /* a sheet for something new never starts where the last one was left */
      // the picked seat should not end up under the sheet: if it would, the map slides up to bring it clear
      if (seated) try { const at = session.player?.projectSeat?.(session.focusSeat), over = at ? at.y - (innerHeight - keyboard - popup.offsetHeight /* where the sheet comes to rest, not where it is while sliding in */ - 96) : 0; if (over > 0) session.player.shift?.(over, 380); /* the map glides up in the same 380ms the sheet takes to slide in */ } catch {}
    }
    /* the pictures are always there; they only step aside while a field is being typed in, so the field and its button fit above the keyboard */
    popup.dataset.detent = typing ? 'peek' : 'full';
    if (!popup.dataset.sheetGestures) {
      popup.dataset.sheetGestures = 'on';
      /* the card is drawn again whenever its contents change (the 3D picture arriving, a ticket picked); the handle is put back every time */
      new MutationObserver(handle).observe(popup, { childList: true });
      /* The handle does one thing: pull it down to close. The pull is followed on the window, not on the handle, because the card is drawn again while it is
         open (the handle is a new element each time) and a pull must still end cleanly when that happens mid-way. */
      const settleBack = () => { popup.style.removeProperty('transition'); popup.style.removeProperty('translate'); };
      const closeSheet = () => {
        sheetClosing = performance.now(); popup.style.removeProperty('transition'); popup.style.translate = '0 110%';
        setTimeout(() => { delete popup.dataset.sheetSeat; dismissPopup(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220);
        setTimeout(() => { if (sheetClosing && !sheetDrag) { sheetClosing = 0; popup.style.removeProperty('translate'); } }, 520);
      };
      popup.addEventListener('pointerdown', (e) => {
        if (!popup.classList.contains('bt-sheet') || popup.hidden || sheetClosing || sheetDrag || e.isPrimary === false || e.button > 0 || !e.target.closest?.('.bt-sheet-grab')) return;
        e.preventDefault(); sheetDrag = { id: e.pointerId, y: e.clientY, moved: 0, at: performance.now(), speed: 0 }; popup.style.transition = 'none';
      });
      addEventListener('pointermove', (e) => {
        if (!sheetDrag || e.pointerId !== sheetDrag.id) return;
        const now = performance.now(), moved = e.clientY - sheetDrag.y; sheetDrag.speed = (moved - sheetDrag.moved) / Math.max(1, now - sheetDrag.at); sheetDrag.at = now; sheetDrag.moved = moved;
        popup.style.translate = `0 ${Math.max(0, moved)}px`;
      }, { passive: true });
      const end = (e) => {
        if (!sheetDrag || (e.pointerId !== undefined && e.pointerId !== sheetDrag.id)) return;
        const d = sheetDrag; sheetDrag = null;
        const far = d.moved > Math.min(110, popup.offsetHeight * 0.3), flick = d.moved > 24 && d.speed > 0.5 && performance.now() - d.at < 80;
        if (e.type === 'pointerup' && popup.classList.contains('bt-sheet') && (far || flick)) closeSheet(); else settleBack();
      };
      for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, end);
    }
  }

  function positionSeatPopup(id, { force = false } = {}) {
    const popup = $('seat-popup');
    updateSeatReturn();
    updateFocusEffect();
    if (popup.hidden || session.player?.navigationState().view === 'seat') return;
    if (!force && session.lastPopupSeat === id) return;
    session.lastPopupSeat = id;
    cancelAnimationFrame(session.popupPositionFrame);
    session.popupPositionFrame = requestAnimationFrame(() => {
      const seats = focusedSeatBounds(),
        area = $('map-area').getBoundingClientRect(),
        input = document.activeElement,
        editing = popup.contains(input) && input.matches('input, textarea, select'), // typing in the card: it is fitted into what the on-screen keyboard leaves visible
        viewport = editing ? playerViewport() : null;
      if (!seats) return;
      if (sheetMode()) return placeSheet(popup);
      if (popup.classList.contains('bt-sheet')) { popup.classList.remove('bt-sheet'); delete popup.dataset.detent; delete popup.dataset.sheetSeat; popup.style.removeProperty('--bt-kb'); popup.style.removeProperty('--bt-room'); }
      popup.classList.add('seat-anchored');
      popup.style.removeProperty('max-height');
      const width = popup.offsetWidth;
      let height = popup.offsetHeight;
      const seatSpan = Math.max(seats.right - seats.left, seats.bottom - seats.top),
        gap = Math.max(40, Math.min(68, seatSpan * 0.18)),
        edge = 12,
        toolbar = $('mobile-toolbar'),
        toolbarRect =
          toolbar && getComputedStyle(toolbar).display !== 'none'
            ? toolbar.getBoundingClientRect()
            : null;
      const safe = {
        left: area.left + edge,
        right: area.right - edge,
        top: area.top + edge,
        bottom: Math.min(area.bottom - edge, toolbarRect?.top ? toolbarRect.top - 8 : Infinity),
        centerX: (seats.left + seats.right) / 2,
        centerY: (seats.top + seats.bottom) / 2,
      };
      if (viewport) {
        safe.left = Math.max(safe.left, viewport.left + edge);
        safe.right = Math.min(safe.right, viewport.left + viewport.width - edge);
        safe.top = Math.max(safe.top, viewport.top + edge);
        safe.bottom = Math.min(safe.bottom, viewport.top + viewport.height - edge);
        const available = Math.max(96, safe.bottom - safe.top);
        if (height > available) {
          height = available;
          popup.style.setProperty('max-height', height + 'px', 'important');
        }
      }
      const clamp = (n, min, max) => Math.max(min, Math.min(n, max)),
        candidates = [
          {
            direction: 'right',
            space: safe.right - seats.right,
            left: seats.right + gap,
            top: clamp(safe.centerY - height / 2, safe.top, safe.bottom - height),
          },
          {
            direction: 'left',
            space: seats.left - safe.left,
            left: seats.left - gap - width,
            top: clamp(safe.centerY - height / 2, safe.top, safe.bottom - height),
          },
          {
            direction: 'below',
            space: safe.bottom - seats.bottom,
            left: clamp(safe.centerX - width / 2, safe.left, safe.right - width),
            top: seats.bottom + gap,
          },
          {
            direction: 'above',
            space: seats.top - safe.top,
            left: clamp(safe.centerX - width / 2, safe.left, safe.right - width),
            top: seats.top - gap - height,
          },
        ].sort(
          (a, b) =>
            b.space -
            (b.direction === 'left' || b.direction === 'right' ? width : height) -
            (a.space - (a.direction === 'left' || a.direction === 'right' ? width : height)),
        );
      const fits = (c) =>
        c.left >= safe.left &&
        c.left + width <= safe.right &&
        c.top >= safe.top &&
        c.top + height <= safe.bottom;
      let candidate = candidates.find(fits);
      // At close range, scroll a shorter card in the free space above/below the seat.
      if (!candidate && seats.closeup) {
        const vertical = candidates
            .filter((c) => c.direction === 'above' || c.direction === 'below')
            .sort((a, b) => b.space - a.space),
          free = vertical.find((c) => c.space - gap >= 96 && width <= safe.right - safe.left);
        if (free) {
          height = Math.min(height, free.space - gap);
          popup.style.setProperty('max-height', height + 'px', 'important');
          candidate = {
            ...free,
            top: free.direction === 'above' ? seats.top - gap - height : seats.bottom + gap,
          };
        }
      }
      candidate = candidate || candidates[0];
      const left = clamp(candidate.left, safe.left, Math.max(safe.left, safe.right - width)),
        top = clamp(candidate.top, safe.top, Math.max(safe.top, safe.bottom - height));
      popup.dataset.direction = candidate.direction;
      popup.style.setProperty('left', left + 'px', 'important');
      popup.style.setProperty('top', top + 'px', 'important');
      popup.style.setProperty('right', 'auto', 'important');
      popup.style.setProperty('bottom', 'auto', 'important');
      popup.style.setProperty('transform', 'none', 'important');
      popup.style.transformOrigin = `${Math.round(safe.centerX - left)}px ${Math.round(safe.centerY - top)}px`;
      if (editing) {
        const field = input.getBoundingClientRect(),
          card = popup.getBoundingClientRect();
        if (field.bottom > card.bottom - edge) popup.scrollTop += field.bottom - card.bottom + edge;
        else if (field.top < card.top + edge) popup.scrollTop -= card.top + edge - field.top;
      }
    });
  }

  let unlockPositionFrame = 0;

  const positionUnlockInput = () => {
    cancelAnimationFrame(unlockPositionFrame);
    unlockPositionFrame = requestAnimationFrame(() => {
      const popup = $('seat-popup'),
        input = document.activeElement,
        panel = popup?.querySelector('.seat-view-offer-panel');
      const editing =
        session.buyerView === '3d' &&
        popup?.contains(input) &&
        input.matches('.popup-unlock input');
      if (!editing) {
        if (popup?.dataset.keyboardDock) {
          delete popup.dataset.keyboardDock;
          popup.style.removeProperty('bottom');
          popup.style.removeProperty('max-height');
          panel?.style.removeProperty('max-height');
        }
        return;
      }
      if (!popup.classList.contains('seat-view-dock')) {
        if (session.focusSeat) positionSeatPopup(session.focusSeat, { force: true });
        return;
      }
      if (!panel) return;
      const viewport = playerViewport(),
        edge = 12,
        pills = popup.querySelector('.seat-view-pill-row'),
        pillHeight = pills?.getBoundingClientRect().height || 54;
      popup.dataset.keyboardDock = 'true';
      popup.style.setProperty(
        'bottom',
        Math.max(edge, innerHeight - viewport.top - viewport.height + edge) + 'px',
        'important',
      );
      popup.style.setProperty('max-height', 'none', 'important');
      panel.style.setProperty(
        'max-height',
        Math.max(60, viewport.height - edge * 2 - pillHeight - 9) + 'px',
        'important',
      );
      const form = input.closest('.locked-offer-form') || input,
        field = form.getBoundingClientRect(),
        card = panel.getBoundingClientRect();
      if (field.bottom > card.bottom - edge) panel.scrollTop += field.bottom - card.bottom + edge;
      else if (field.top < card.top + edge) panel.scrollTop -= card.top + edge - field.top;
    });
  };

  document.addEventListener('focusin', positionUnlockInput);

  observePlayerViewport(() => {
    positionUnlockInput();
    if (session.focusSeat) positionSeatPopup(session.focusSeat, { force: true });
  });

  function openSeatPhoto(seat) {
    const photo = seatPhotoFor(seat),
      img = $('seat-photo'),
      empty = $('seat-photo-empty');
    $('seat-photo-title').textContent = seatInfoLabel(seat, buyerUnit(seat.id)).replaceAll(
      '&middot;',
      '·',
    );
    img.hidden = !photo;
    empty.hidden = !!photo;
    if (photo) img.src = photo;
    openPopupDialog($('seat-photo-dialog'));
  }

  function renderPopup() {
    updateSeatReturn();
    const popup = $('seat-popup'),
      wasVisible = !popup.hidden,
      active = document.activeElement,
      previousFocus = popup.contains(active) ? { id: active.id, tier: active.dataset.tierId, gaTier: active.dataset.gaTierId } : null,
      firstPerson = session.player?.navigationState().view === 'seat';
    document.body.classList.toggle(
      'seat-view-active',
      session.workspace === 'buyer' && firstPerson,
    );
    const currentSection = session.map.sectionById.get(session.currentSection),
      killed = currentSection?.killed,
      soldOut = sectionAvailability(session.store, currentSection).state === 'sold-out',
      ga = currentSection?.ga,
      cameraMoving = !!session.player?.navigationState().cameraMotion,
      popupVisible =
        !session.suppressSeatPopup &&
        !cameraMoving &&
        session.workspace === 'buyer' &&
        // a page around the player (host mode) shows the seat's details itself
        // 2026-11-28 a GA area's tickets are bought in the page's list when the player is embedded, so it opens no card of its own there
        // 2026-11-29 nor a card for a sold-out or closed section: the page's own panel says what is on sale, and a card with "Back to full map" over the page's map made no sense
        !window.maps2d?.host?.active && (!!session.focusSeat || !!ga || soldOut || killed);
    popup.dataset.seatView = 'false';
    setPopupVisible(popup, popupVisible);
    updateFocusEffect();
    if (!popupVisible) return;
    if ((soldOut || killed) && !session.focusSeat) {
      clearSeatPopupAnchor(popup);
      popup.classList.add('ga-popup');
      popup.dataset.availability = killed ? 'killed' : 'sold-out';
      popup.innerHTML = `<div class="bt-pass"><div class="bt-pass-top"><span class="bt-chip bt-chip--danger">${killed ? 'Unavailable' : 'Sold out'}</span><span class="bt-chip" data-level-slot></span></div><h2 class="bt-title">${esc(currentSection.name)}</h2><p class="bt-sub">${killed ? 'This section is not available for selection.' : 'All released tickets in this section have sold.'}</p></div><button class="primary bt-wide" data-show-available>Back to full map</button>`;
      popup.querySelector('[data-show-available]').onclick = () => $('overview').click();
      finishPopup(popup, previousFocus, wasVisible);
      return;
    }
    delete popup.dataset.availability;
    if (ga && !session.focusSeat) {
      clearSeatPopupAnchor(popup);
      popup.classList.add('ga-popup');
      popup.innerHTML = gaDetails();
      finishPopup(popup, previousFocus, wasVisible);
      return;
    }
    popup.classList.remove('ga-popup');
    const s = session.map.seatById.get(session.focusSeat),
      offerId = session.store.inventory.assignments[s.id],
      offer = session.store.inventory.offers[offerId],
      offerColor = levelColor(
        offerId,
        Object.keys(session.store.inventory.offers).indexOf(offerId),
      ),
      unit = buyerUnit(s.id),
      line = session.store.cart.get('seat:' + unit[0]),
      status = session.store.status(s.id);
    popup.dataset.seatView = String(firstPerson);
    const locked = status === 'locked',
      offerRows =
        (!locked &&
          offer?.tiers
            .map((tier) => {
              const active = line?.tierId === tier.id,
                disabled = status !== 'available' && !active;
              return `<button class="bt-offer ${active ? 'is-chosen' : ''}" data-tier-id="${esc(tier.id)}" aria-pressed="${active}" ${disabled ? 'disabled' : ''}><i>${icons.check}</i><span class="bt-offer-name">${esc(tier.name)}</span><span class="bt-offer-price">${money(tier.price)}</span></button>`;
            })
            .join('')) ||
        (!locked ? '<div class="popup-empty">This seat is not currently on sale.</div>' : '');
    const offerContent = locked
      ? popupUnlockHTML()
      : `<div class="bt-offers" role="group" aria-label="Choose an offer">${offerRows}</div>${offer?.tiers?.length ? '<p class="bt-offers-note">Prices include taxes and fees</p>' : ''}`;
    const noticeHTML = seatInformationHTML(s, true),
      existingNotice = popup.querySelector(
        firstPerson
          ? '.seat-view-offer-panel > .seat-information.compact'
          : ':scope > .seat-information.compact',
      ),
      preserveNotice = popup.dataset.noticeSeatId === s.id && existingNotice,
      noticeMarkup = preserveNotice ? '' : noticeHTML;
    const bindSeatOffers = () => {
      { // the small picture on the view button: a supplied photo if there is one, else a still from the generated view; with neither, the button stays a plain link
        const shot = popup.querySelector('[data-view-shot]'), host = window.maps2d, show = (url) => { if (!shot?.isConnected) return; if (url) { shot.style.backgroundImage = `url("${url}")`; shot.dataset.ready = 'true'; session.lastShot = { url, section: s.sectionId }; } else { shot.style.removeProperty('background-image'); delete shot.dataset.ready; shot.dataset.empty = 'true'; const note = shot.parentElement?.querySelector('[data-view-wait]'); if (note) { note.hidden = false; note.textContent = '3D preview not available'; Promise.resolve(host?.seatViewTimings?.()).then((t) => { if (t?.error && note.isConnected) note.title = t.error; }).catch(() => {}); } } };
        /* moving from one seat to the next in a section: the last picture stays up until the new one is ready, so the slot does not blink empty in between */
        if (shot && session.lastShot?.section === s.sectionId) { shot.style.backgroundImage = `url("${session.lastShot.url}")`; shot.dataset.ready = 'true'; }
        // while the picture is on its way the slot shows the site's thinking orb, and nothing else
        { const orb = popup.querySelector('[data-view-orb]'); if (orb && shot && shot.dataset.ready !== 'true') mountOrb(orb, { state: 'working', size: 64, speed: 0.5, grow: 1.75, dark: document.body.classList.contains('bt-map-dark') }); }
        if (shot) { const photo = host?.realViewPhoto?.(s); if (photo) show(photo); else if (host?.seatViewSnapshot) host.seatViewSnapshot(s.id).then(show, () => show(null)); else show(null); }
      }
      { // the two pictures: arrows and dots follow the scroll position, and the popover remembers which picture this seat was on when it redraws
        const track = popup.querySelector('[data-view-track]'), box = track?.closest('[data-view]'), navs = box ? [...box.querySelectorAll('[data-view-go]')] : [], dots = box ? [...box.querySelectorAll('.bt-view-dots i')] : [];
        if (track && navs.length) {
          const count = track.children.length, mark = () => { const i = Math.min(count - 1, Math.max(0, Math.round(track.scrollLeft / Math.max(1, track.clientWidth)))); session.viewSlide = { id: s.id, i }; dots.forEach((d, k) => d.toggleAttribute('data-on', k === i)); navs[0].hidden = i === 0; navs[1].hidden = i === count - 1; return i; };
          if (session.viewSlide?.id === s.id && session.viewSlide.i) track.scrollLeft = session.viewSlide.i * track.clientWidth;
          track.addEventListener('scroll', mark, { passive: true }); mark();
          for (const nav of navs) nav.addEventListener('click', (e) => { e.stopPropagation(); track.scrollTo({ left: (mark() + Number(nav.dataset.viewGo)) * track.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
        }
      }
      // A tap on a seat can bring the card up under the finger; the click that ends that tap then lands on the card (on a phone, usually on the 3D picture) and
      // used to open the 3D view by itself. A click only counts here if the press began on the card. Clicks made by the keyboard or by code carry no press and pass.
      // The on-screen keyboard. While a field in the card has focus the card is placed again inside the part of the screen the keyboard leaves visible (it is
      // made shorter and scrolls if it has to be), and the field with its button is scrolled into view. It is placed again as the keyboard slides in and out.
      if (!popup.dataset.keyboardAware) {
        popup.dataset.keyboardAware = 'on';
        const typing = () => { const el = document.activeElement; return popup.contains(el) && el.matches('input, textarea, select') ? el : null; };
        const reveal = () => { const el = typing(); if (!el) return; const part = el.closest('.locked-offer-form, .popup-unlock') || el, a = part.getBoundingClientRect(), b = popup.getBoundingClientRect(); if (a.bottom > b.bottom - 12) popup.scrollTop += a.bottom - b.bottom + 12; else if (a.top < b.top + 12) popup.scrollTop -= b.top + 12 - a.top; };
        const settle = () => { if (session.focusSeat) positionSeatPopup(session.focusSeat, { force: true }); else if (popup.classList.contains('bt-sheet')) placeSheet(popup); setTimeout(reveal, 50); };
        popup.addEventListener('focusin', (e) => { if (e.target.matches?.('input, textarea, select')) for (const ms of [0, 150, 350, 650]) setTimeout(settle, ms); });
        popup.addEventListener('focusout', () => setTimeout(settle, 150));
        for (const type of ['resize', 'scroll']) window.visualViewport?.addEventListener(type, () => { if (typing()) settle(); });
      }
      if (!popup.dataset.pressGuard) {
        popup.dataset.pressGuard = 'on'; let began = false;
        window.addEventListener('pointerdown', (e) => { began = popup.contains(e.target); }, true);
        popup.addEventListener('click', (e) => { if (e.detail !== 0 && !began) { e.stopPropagation(); e.preventDefault(); } }, true);
      }
      $('see-view')?.addEventListener('click', () => {
        // generated 3D view unless a real photo was supplied for this seat
        const host = window.maps2d;
        if (host?.venue?.has3d && !host.realViewPhoto?.(s)) host.openSeatView(s.id).catch(() => openSeatPhoto(s));
        else openSeatPhoto(s);
      });
      for (const button of popup.querySelectorAll('[data-tier-id]'))
        button.onclick = guard(() => {
          navigator.vibrate?.(8);
          if (line?.tierId === button.dataset.tierId) session.store.cart.delete('seat:' + unit[0]);
          else session.store.addSeat(s.id, button.dataset.tierId);
          refresh();
        });
      $('popup-unlock')?.addEventListener(
        'click',
        guard(() => {
          if (!session.store.inventory.demo)
            throw Error('Connect the admin unlock endpoint before granting access.');
          if ($('popup-unlock-code').value !== 'DEMO')
            throw Error('That code is not valid for this demo.');
          session.store.unlockSeat(s.id);
          session.inventoryRevision++;
          message('Demo access unlocked.');
          refresh();
        }),
      );
    };
    if (firstPerson) {
      clearSeatPopupAnchor(popup);
      popup.classList.add('seat-view-dock');
      popup.innerHTML = `<div class="seat-view-offer-panel">${noticeMarkup}<div class="bt-pass"><div class="bt-pass-top"><span class="bt-chip" data-level-slot></span>${locked ? '' : offerChipHTML(offer?.name || 'Not on sale', offerColor)}</div>${passIdsHTML(s.sectionNumber, s.rowNumber, seatNumberLabel(unit), unit.length > 1 ? 'Seats' : 'Seat')}</div>${seasonChipHTML()}${session.seatViewOfferOpen ? offerContent : ''}</div><div class="seat-view-pill-row"><button id="seat-go-selection" class="seat-view-pill">${icons['chevron-left']} Go to selection</button><button id="seat-select-offer" class="seat-view-pill primary-pill" aria-expanded="${session.seatViewOfferOpen}">${icons.plus} ${session.seatViewOfferOpen ? 'Close offers' : 'Select offer'}</button></div>`;
      if (preserveNotice) popup.querySelector('.seat-view-offer-panel').prepend(existingNotice);
      popup.dataset.noticeSeatId = s.id;
      bindSeatOffers();
      finishPopup(popup, previousFocus, wasVisible);
      $('seat-go-selection').onclick = () =>
        returnFromSeat({ to2D: session.seatViewReturnMode === '2d' });
      $('seat-select-offer').onclick = () => {
        session.seatViewOfferOpen = !session.seatViewOfferOpen;
        renderPopup();
      };
      return;
    }
    document.body.classList.remove('seat-view-active');
    popup.classList.remove('seat-view-dock');
    popup.innerHTML = `${noticeMarkup}<div class="bt-pass"><div class="bt-pass-top"><span class="bt-chip" data-level-slot></span>${locked ? '' : offerChipHTML(offer?.name || 'Not on sale', offerColor)}</div>${passIdsHTML(s.sectionNumber, s.rowNumber, seatNumberLabel(unit), unit.length > 1 ? 'Seats' : 'Seat')}</div>${seasonChipHTML()}${offerContent}${seatPhotoFor(s) || window.maps2d?.venue?.has3d ? seeViewHTML(locatorSVG(session.map, s)) : ''}<div class="seat-popup-actions"><button id="return-to-seat" type="button" hidden><img src="./runtime/assets/figma/return-to-seat.svg" alt="" aria-hidden="true"><span>Return to seat</span></button></div>`;
    if (preserveNotice) popup.prepend(existingNotice);
    popup.dataset.noticeSeatId = s.id;
    bindSeatOffers();
    updateSeatReturn();
    finishPopup(popup, previousFocus, wasVisible);
    positionSeatPopup(s.id);
  }

  return { buyerHover, updateFocusEffect, updateSeatReturn, positionSeatPopup, renderPopup };
}
