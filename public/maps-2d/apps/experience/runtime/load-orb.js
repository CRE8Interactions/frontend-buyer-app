// @ts-check
/* The player's only loading mark: the thinking orb (thinking-orb.js), one 64px canvas, no words on screen. It is drawn into a loading layer when that layer is shown, again if
   the map's light or dark changed since, and it pauses by itself while the layer is hidden (thinking-orb.js watches whether it is on screen). */
import { mountOrb } from './thinking-orb.js';

/** @param {HTMLElement | null} layer  #loading or #map-transition */
export function showLoadOrb(layer) {
  const canvas = /** @type {(HTMLCanvasElement & { stopOrb?: () => void }) | null} */ (layer?.querySelector('canvas.bt-load-orb') ?? null);
  if (!canvas) return;
  const dark = document.body.classList.contains('bt-map-dark') || document.documentElement.classList.contains('bt-map-dark') ? '1' : '0';
  if (canvas.stopOrb && canvas.dataset.dark === dark) return;
  canvas.stopOrb?.();
  canvas.dataset.dark = dark;
  canvas.stopOrb = mountOrb(canvas, { state: 'working', size: 64, speed: 0.5, dark: dark === '1', grow: 1.6 }); // about 100px, drawn sharp at that size
}

/* the first load: the shell shows #loading from the start, before any code shows it, so the orb is started as soon as the layer is on the page */
if (typeof document !== 'undefined') {
  const t0 = performance.now();
  const first = () => {
    const layer = document.getElementById('loading');
    if (layer && !layer.hidden) { showLoadOrb(layer); return; }
    if (performance.now() - t0 < 8000) requestAnimationFrame(first);
  };
  first();
}

/* a host page sends its layout from the start; the visible part of the player (what the page's own overlays and a cropping card leave) is known before the map loads,
   so the loading layer centres the orb in what can be seen, not in the whole frame */
if (typeof window !== 'undefined') {
  /* in a host page the orb waits, unseen, until the page has said where the visible part is (or 1.5s), so it appears already in the middle */
  const hosted = new URLSearchParams(location.search).get('host') === '1';
  const laid = () => document.documentElement.classList.add('host-laid');
  if (hosted) { document.documentElement.classList.add('host-waiting'); setTimeout(laid, 900); try { window.parent.postMessage({ source: 'maps2d', v: 1, type: 'boot' }, '*'); } catch {} } else laid(); // boot: the page answers with its layout at once
  window.addEventListener('message', (event) => {
    const m = event.data;
    if (!m || m.target !== 'maps2d' || m.type !== 'layout' || event.source !== window.parent) return;
    window.__hostLayout = m; // kept for the bridge, which starts only once the map has loaded (host-bridge.js start applies it before the map is shown)
    const i = m.insets && typeof m.insets === 'object' ? m.insets : {}, n = (v) => Math.max(0, Math.min(4000, Number(v) || 0));
    document.body.style.setProperty('--host-top', `${n(i.top)}px`);
    document.body.style.setProperty('--host-bottom', `${n(i.bottom)}px`);
    requestAnimationFrame(laid);
  });
}
