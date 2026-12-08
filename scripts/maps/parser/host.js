/* The parser's maps run the player the way the demo page (/map-studio) does: in host mode. That is the player without its minimap and its own seat card, with the page
   deciding what is for sale. The parser has no real inventory, so every seat is offered at one sample price: the map then looks and behaves as it does for a buyer
   (hover cards, section zoom, picked seats), and a tapped seat is reported here instead of opening the player's own card. Messages: runtime/host-bridge.js. */
// light or dark: the header switch's choice (kept in this browser), else the system setting
export const theme = () => document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
export function themeSwitch(button) {
  const label = () => { const to = theme() === 'dark' ? 'Light' : 'Dark'; button.textContent = to + ' mode'; };
  button.onclick = () => { const t = theme() === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('parser-theme', t); } catch { /* not kept: private window */ } label(); dispatchEvent(new Event('parser-theme')); };
  label();
}
export const hostUrl = (url) => `${url}&host=1&dummy=0&3d=off&theme=${theme()}`; // no 3D view here: the parser is for the 2D map and seat data, and with it off nothing 3D is downloaded or built
export function hostPlayer(frame, { onSeat, onReady } = {}) {
  const post = (m) => frame.contentWindow?.postMessage({ target: 'maps2d', v: 1, ...m }, location.origin);
  addEventListener('message', (e) => {
    const m = e.data; if (e.source !== frame.contentWindow || m?.source !== 'maps2d') return;
    if (m.type === 'ready') {
      const p = frame.contentWindow.maps2d, map = p.map();
      post({ type: 'layout', fit: matchMedia('(min-width: 1024px)').matches ? 1 : 0 }); post({ type: 'theme', theme: theme() });
      post({ type: 'inventory', revision: Date.now(), currency: p.venue?.view2d?.currency || 'USD', seats: map.seats.map((s) => ({ id: s.id, section: s.sectionNumber, row: s.rowNumber, number: s.number, price: 2500, standard: true })),
        ga: map.sections.filter((s) => s.ga).map((s) => ({ section: s.name, available: s.gaConfig?.capacity || 100, price: 2500 })) });
      onReady?.();
    } else if (m.type === 'seat' && m.seat?.id) onSeat?.(m.seat.id);
  });
  addEventListener('parser-theme', () => post({ type: 'theme', theme: theme() })); // the map follows the switch
  return { select: (ids) => { const map = frame.contentWindow?.maps2d?.map?.(); post({ type: 'selection', seats: ids.map((id) => map?.seatById.get(id)).filter(Boolean).map((s) => ({ id: s.id, section: s.sectionNumber, row: s.rowNumber, number: s.number })) }); } };
}
