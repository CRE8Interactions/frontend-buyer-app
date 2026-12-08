import { icons } from './icons.js';
import { closePopupDialog } from './buyer-popups.js';
export function createBuyerShellController({
  state: session,
  $,
  dismissGeneralAdmission,
  recenter,
  refresh,
  resetOverview,
  setViewMode,
  setWorkspace,
  usesPlayer,
}) {
  function bindShell() {
    $('buyer-tab').onclick = () => setWorkspace('buyer');
    
    $('overview').onclick = resetOverview;
    $('view-2d').onclick = () => setViewMode('2d');
    
    document.addEventListener(
      'pointerdown',
      (event) => {
        const popup = $('seat-popup');
        if (
          !popup.hidden &&
          popup.classList.contains('ga-popup') &&
          !popup.contains(event.target)
        ) {
          dismissGeneralAdmission();
        }
      },
      { capture: true },
    );
    $('expand').onclick = () => {
      const open = $('workspace').classList.toggle('map-expanded'),
        button = $('expand');
      document.body.classList.toggle('map-fullscreen', open);
      button.classList.toggle('active', open);
      button.title = open ? 'Exit full screen' : 'Expand map to full screen';
      button.setAttribute('aria-label', button.title);
      button.innerHTML = icons[open ? 'corners-in' : 'maximize'];
      window.dispatchEvent(new Event('resize'));
    };
    // The map's controls match the page's own map (the event page's SVG map): find my seats, zoom in, zoom out, and a round "back to the whole map" that is only there while
    // the map is zoomed or a section is open. In the player, "find my seats" goes to the section of the seats picked last; the old "recenter" is the other renderers'.
    $('recenter').onclick = () => {
      if (!document.body.classList.contains('player-only')) return recenter();
      if (session.player?.returnToTarget?.()) return; // back to where the map was sent (the seats, or the section tapped)
      const line = [...(session.store?.cart.values() || [])].reverse().find((l) => l.sectionId);
      if (line) window.maps2d?.showSection?.(line.sectionId);
    };
    $('zoom-in').onclick = () =>
      usesPlayer() ? session.player.zoomBy(0.72) : session.flatZoomBy?.(0.72);
    $('zoom-out').onclick = () =>
      usesPlayer() ? session.player.zoomBy(1.38) : session.flatZoomBy?.(1.38);
    for (const button of document.querySelectorAll('[data-three-mode]'))
      button.onclick = () => {
        const mode = button.dataset.threeMode;
        session.player?.setControlMode(mode);
        for (const item of document.querySelectorAll('[data-three-mode]')) {
          const active = item === button;
          item.classList.toggle('active', active);
          item.setAttribute('aria-pressed', String(active));
        }
      };

    for (const b of document.querySelectorAll('dialog .close'))
      b.onclick = () => closePopupDialog(b.closest('dialog'));
    for (const dialog of document.querySelectorAll('dialog'))
      dialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        closePopupDialog(dialog);
      });
  }
  function decorateShell() {
    for (const b of document.querySelectorAll('[data-map-scope]'))
      b.onclick = () => {
        session.adminScope = b.dataset.mapScope;
        session.hoverSection = null;
        session.hoverRow = null;
        for (const el of session.svgInfo?.root.querySelectorAll('[data-row-hovered]') || [])
          el.removeAttribute('data-row-hovered');
        refresh();
      };
    const controlIcons = {
      overview: 'house',
      recenter: 'locate-fixed',
      'svg-info': 'info',
      expand: 'maximize',
      'zoom-in': 'plus',
      'zoom-out': 'minus',
    };
    for (const [id, name] of Object.entries(controlIcons)) $(id).innerHTML = icons[name];
    for (const b of document.querySelectorAll('[data-three-mode]'))
      b.innerHTML = icons[b.dataset.threeMode === 'rotate' ? 'rotate-3d' : 'move'];
    for (const close of document.querySelectorAll('dialog .close')) close.innerHTML = icons.x;
    for (const [id, name] of Object.entries({ 'view-2d': 'map-trifold', 'view-3d': 'cube' }))
      $(id).innerHTML = icons[name];
    for (const [scope, name] of Object.entries({
      section: 'selection',
      row: 'stack',
      seat: 'seat',
    })) {
      const button = document.querySelector(`[data-map-scope="${scope}"]`);
      if (button) {
        const label = button.textContent;
        button.innerHTML = icons[name] + `<span>${label}</span>`;
      }
    }
    for (const link of document.querySelectorAll('a'))
      if (link.textContent.trim().endsWith('↗')) {
        link.lastChild.textContent = link.lastChild.textContent.replace(/\s*↗\s*$/, ' ');
        link.insertAdjacentHTML('beforeend', icons['arrow-square-out']);
      }
    const dataOpen = $('data-open');
    dataOpen.innerHTML = 'Map & handoff ' + icons['arrow-square-out'];
    const rail = document.querySelector('.map-control-rail');
    rail.append($('zoom-in'), $('zoom-out'));
    if (document.body.classList.contains('player-only')) {
      const find = $('recenter'), whole = $('overview');
      find.title = 'My seats';
      find.setAttribute('aria-label', 'Find my seats');
      whole.className = 'bt-whole';
      whole.title = 'Whole map';
      whole.setAttribute('aria-label', 'Back to the whole map');
      whole.innerHTML = icons['arrow-counter-clockwise'];
      $('expand').hidden = true;
      // 2026-11-28 the controls are two small pills in one column on the right: zoom (+ and -) and view (find my seats, whole map). Each view button shows only while it
      // would do something and the view pill goes when neither does, so no pill ever holds a greyed-out button or an empty gap. Phones pinch, so they have no zoom pill.
      const controls = document.createElement('div'), view = document.createElement('div');
      controls.className = 'bt-controls';
      view.className = 'bt-view-pill';
      view.setAttribute('role', 'group'); view.setAttribute('aria-label', 'Map view');
      rail.setAttribute('role', 'group'); rail.setAttribute('aria-label', 'Zoom');
      view.append(find, whole);
      controls.append(rail, view);
      $('map-area').append(controls);
      // it writes to the page only when something changed: a write (even of the same value) makes the browser restyle
      let lastBack = null, lastAway = null;
      const look = () => {
        const mine = !!session.store && session.store.cart.size > 0, vs = session.player?.viewState?.();
        // "find my seats" only once the map has moved off the seats or section it was sent to; "whole map" only once it is not the whole venue as it opened
        const back = vs ? vs.away : mine;
        const away = vs ? !vs.atHome && !vs.moving : !!session.currentSection || !!session.focusSeat || session.player?.navigationState?.()?.view === 'section';
        if (back === lastBack && away === lastAway) return;
        lastBack = back; lastAway = away;
        find.disabled = false; find.hidden = !back;
        whole.hidden = !away; whole.classList.toggle('is-away', away);
        view.classList.toggle('is-on', back || away);
        rail.classList.toggle('bt-no-seats', !back);
      };
      setInterval(look, 200);
      look();
    }
    document.querySelector('.map-zoom-controls').remove();
    const deckButton = $('svg-info');
    deckButton.innerHTML = icons.info + '<span>Rise & slope</span>';
    deckButton.title = 'Rise & slope';
    deckButton.setAttribute('aria-label', 'Rise and slope');
    if (document.body.classList.contains('admin-only')) $('venue-name').after(deckButton);
    else deckButton.hidden = true;
    $('map-help').remove();
    const legend = document.querySelector('.legend');
    $('map-area').append(legend);
    const minimapToggle=$('minimap-toggle');
    if(document.body.classList.contains('player-only')&&minimapToggle)$('map-area').append(minimapToggle);
  }
  return { bindShell, decorateShell };
}
