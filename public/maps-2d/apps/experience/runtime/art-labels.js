import * as THREE from 'three';
import {SVGLoader} from './vendor/SVGLoader.js';

/* Words the artwork draws as outlined glyph paths (PRESS BOX, PENALTY, the bench names) become WebGL text. A venue lists them in view2d.artLabels,
   [{class, text}], class being the glyph path's class in its SVG. Each path is taken out of the SVG and the text is fitted to the box the path covered, so
   nothing moves and the label turns with the map like the rest of the plan. The dark map inverts the SVG layer with a CSS filter (map-dark.css), which
   does not reach the canvas, so dark text is given the colour that filter would have made of it. */
const NS = 'http://www.w3.org/2000/svg', FONT = '600 160px Geist, Inter, system-ui, sans-serif';
const H = [[-.574, 1.43, .144], [.426, .43, .144], [.426, 1.43, -.856]], K = 1.15,
  S = [[.213 + .787 * K, .715 - .715 * K, .072 - .072 * K], [.213 - .213 * K, .715 + .285 * K, .072 - .072 * K], [.213 - .213 * K, .715 - .715 * K, .072 + .928 * K]],
  // invert(1) hue-rotate(180deg) saturate(1.15), the filter in map-dark.css, applied to one #rrggbb
  darkOf = (hex) => { const v = [1, 3, 5].map((i) => 1 - parseInt(hex.slice(i, i + 2), 16) / 255), at = (M) => M.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]); const h = at(H); v.splice(0, 3, ...h); return '#' + at(S).map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join(''); };

export function createArtLabels({ root, labels, alignment, world, scale, scene, invalidate, dark = false, baked = null }) {
  const loader = new SVGLoader(), items = [], specs = [];
  // from the SVG: each glyph path is read, then taken out. From a bake (bake-art.mjs): the same boxes, stored as {text, fill, cx, cy, w, h} in map units
  if (baked) for (const b of baked) specs.push({ text: b.text, fill: b.fill, c: new THREE.Vector2(b.cx, b.cy), size: new THREE.Vector2(b.w, b.h) });
  else for (const { class: cls, text } of labels || []) {
    const el = [...root.querySelectorAll('path')].find((p) => p.getAttribute('class') === cls);
    // shortcut: a glyph path inside a transformed group keeps its SVG drawing, apply the group's transform here when a venue needs it
    if (!el || !text || el.closest('[transform]')) continue;
    const fill = /^#[0-9a-f]{6}$/i.test(el.getAttribute('fill') || '') ? el.getAttribute('fill') : '#353945', d = el.getAttribute('d'),
      points = loader.parse(`<svg xmlns="${NS}"><path d="${d}" transform="${alignment}"/></svg>`).paths.flatMap((p) => p.subPaths.flatMap((s) => s.getPoints(40)));
    if (!points.length) continue;
    const box = new THREE.Box2().setFromPoints(points); el.remove();
    specs.push({ text, fill, c: box.getCenter(new THREE.Vector2()), size: box.getSize(new THREE.Vector2()) });
  }
  for (const { text, fill, c, size } of specs) {
    const p = world(c.x, c.y),
      canvas = document.createElement('canvas'), map = new THREE.CanvasTexture(canvas), mesh = new THREE.Mesh(new THREE.PlaneGeometry(size.x * scale, size.y * scale).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    map.colorSpace = THREE.SRGBColorSpace; mesh.position.set(p.x, .06, p.z); mesh.renderOrder = 6; scene.add(mesh);
    items.push({ text, fill, canvas, map, mesh, spec: { text, fill, cx: c.x, cy: c.y, w: size.x, h: size.y } });
  }
  const paint = (isDark) => {
    for (const it of items) {
      const ctx = it.canvas.getContext('2d'); ctx.font = FONT; const m = ctx.measureText(it.text);
      // the canvas is exactly the ink of the text, so stretching it over the glyphs' old box lines the two up
      it.canvas.width = Math.max(1, Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight)); it.canvas.height = Math.max(1, Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
      ctx.font = FONT; ctx.fillStyle = isDark ? (/^#f[c-f]f[c-f]f[c-f]$/i.test(it.fill) ? '#e4e4e7' : darkOf(it.fill)) : it.fill; ctx.fillText(it.text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent); it.map.needsUpdate = true;
    }
    invalidate();
  };
  paint(dark);
  // the text uses the site font: if it arrives after the first paint, paint again
  document.fonts?.load(FONT).then(() => paint(dark)).catch(() => {});
  return {
    specs: items.map((it) => it.spec),
    setTheme(isDark) { dark = !!isDark; paint(dark); },
    destroy() { for (const it of items) { scene.remove(it.mesh); it.mesh.geometry.dispose(); it.mesh.material.dispose(); it.map.dispose(); } items.length = 0; },
  };
}
export {darkOf};
