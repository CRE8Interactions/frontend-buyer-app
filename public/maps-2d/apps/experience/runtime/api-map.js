/* The API's own seat map, drawn by the player with no venue folder.

   The ticketing API hands a page two things for a map: `mapping` (sections, rows and seats, flat, in the coordinates of the artwork: seats as cx, cy, w, h, every id a UUID) and
   `background` (a file: the artwork, an SVG with the building, the playing surface and the row letters, and nothing of the sections or seats). This turns them into what the
   player reads: a version 3 venue map (ids kept exactly as the API has them, so live inventory joins by id) and the artwork SVG with every section's cover and label put back
   in the way the editor's own export has them (`g[data-section-id] > g.identifier > path.overlay[data-section-boundary]`), because the cover and the label are in `mapping`, not in
   the file.

   Everything here is read from the API's data; nothing is written down about a venue. A seat number that is not a whole number stops the conversion (v3 seat numbers are integers):
   the caller falls back to the old SVG map rather than show a map whose seats cannot be told apart.
   shortcut: sections are sampled to polygons the way svg-import.js does it (2 units apart), so a big map is a second or so of work on a phone; the result could be cached per map uuid. */
import {isValidId, validateVenueMap, newId} from './venue-state.js';

const NS = 'http://www.w3.org/2000/svg';
const SPACING = 2;
const pathString = (ring) => 'M' + ring.map((p) => `${p.x},${p.y}`).join(' L') + ' Z';

/** every closed piece of an SVG path as a ring of points, in the path's own coordinates */
function rings(d, probe) {
  const out = [];
  for (const part of d.split(/(?=[Mm])/).map((s) => s.trim()).filter(Boolean)) {
    probe.setAttribute('d', /[zZ]\s*$/.test(part) ? part : part + 'Z');
    const length = probe.getTotalLength();
    if (!(length > 0)) continue;
    const count = Math.min(20000, Math.max(16, Math.ceil(length / SPACING)));
    const ring = Array.from({length: count}, (_, i) => { const p = probe.getPointAtLength((length * i) / count); return {x: +p.x.toFixed(2), y: +p.y.toFixed(2)}; });
    const area = Math.abs(ring.reduce((a, v, i) => { const w = ring[(i + 1) % ring.length]; return a + v.x * w.y - w.x * v.y; }, 0));
    if (area > 1e-6) out.push(ring);
  }
  return out;
}

/** the API's map response -> {map (version 3), sections: [{id, name, d, fill, stroke, strokeWidth, label, labelFill}]} */
export function apiMapToVenue(api) {
  const m = api?.mapping;
  if (!m || typeof m.sections !== 'object' || typeof m.seats !== 'object') throw Error('This is not an API seat map.');
  const mount = document.createElement('div');
  mount.style.cssText = 'position:fixed;left:-100000px;top:0;width:10px;height:10px;visibility:hidden;pointer-events:none';
  const svg = document.createElementNS(NS, 'svg'), probe = document.createElementNS(NS, 'path');
  svg.append(probe); mount.append(svg); document.body.append(mount);
  try {
    const sections = {}, drawn = [], widths = [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [key, s] of Object.entries(m.sections)) {
      const id = s.sectionId || key;
      if (!isValidId(id)) throw Error(`Section id "${String(id).slice(0, 40)}" is not one the player can use.`);
      const name = String(s.sectionNumber ?? s.sectionName ?? '').trim() || `Section ${Object.keys(sections).length + 1}`;
      const boundary = rings(s.path || '', probe);
      if (!boundary.length) throw Error(`Section ${name} has no usable outline.`);
      for (const p of boundary.flat()) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
      const all = boundary.flat(), centre = {x: all.reduce((a, p) => a + p.x, 0) / all.length, y: all.reduce((a, p) => a + p.y, 0) / all.length};
      const section = {id, name, type: 'reserved', boundary, pathString: boundary.map(pathString).join(' '), identifier: {text: name, path: '', center: centre},
        spatial3D: {tierIndex: 0, baseElevation: 0, seatingSlope: 0, rowPitch: 0, rowRiser: 0, skirtingBase: 0},
        reservedConfig: {layoutType: 'linear_grid', seatSpacing: 500, rowStagger: false, numberingRule: 'ltr'}, rows: {}};
      const rowIds = Array.isArray(s.rows) ? s.rows : [];
      if (!rowIds.length) {
        // no seats: general admission, one place for each "spot" the API lists for it
        section.type = 'general_admission';
        section.gaConfig = {capacity: Array.isArray(s.spots) ? s.spots.length : 0, renderStyle: 'stepped_terraces', benches: false, caption: 'Non Reserved Seating'};
        delete section.reservedConfig;
      }
      let rowIndex = 0;
      for (const rowId of rowIds) {
        const r = m.rows?.[rowId]; if (!r) continue;
        if (!isValidId(rowId)) throw Error(`Row id "${String(rowId).slice(0, 40)}" is not one the player can use.`);
        const row = {id: rowId, sectionId: id, rowNumber: String(r.rowNumber), rowIndex: rowIndex++, seats: []};
        const seatIds = Array.isArray(r.seats) ? r.seats : [];
        for (const seatId of seatIds) {
          const q = m.seats[seatId]; if (!q) continue;
          const number = Number(q.seatNumber);
          if (!Number.isSafeInteger(number) || number < 0) throw Error(`Section ${name}, row ${row.rowNumber}: seat number "${q.seatNumber}" is not a whole number.`);
          widths.push(q.w);
          row.seats.push({id: q.seatId || seatId, key: `${name}/${row.rowNumber}/${number}`, row: rowId, number, x: q.cx, y: q.cy, z: 0, status: 'available', category: '', isPinned: true,
            ...(q.accessible ? {attributes: {accessibility: 'DA', obstructedView: false, viewNotes: []}} : {})});
        }
        row.seats.sort((a, b) => a.number - b.number);
        if (row.seats.length) section.rows[rowId] = row;
      }
      sections[id] = section;
      drawn.push({id, name, d: s.path, fill: s.fill, stroke: s.stroke, strokeWidth: s.strokeWidth, label: s.identifier?.path || '', labelFill: s.identifier?.fill || '#FCFCFD'});
    }
    if (!Object.keys(sections).length) throw Error('The map has no sections.');
    const w = widths.sort((a, b) => a - b)[widths.length >> 1] || 10;
    const map = {version: 3, id: isValidId(api.uuid) ? api.uuid : newId(), name: String(api.name || api.configuration || 'Venue'), activeVariant: newId(),
      focalPoint: {x: (x0 + x1) / 2, y: (y0 + y1) / 2}, coordinates: {unit: 'svg_user_unit', millimetersPerUnit: null}, landmarks: [], sections, rendering: {seatWidth: +w.toFixed(2), seatHeight: +w.toFixed(2)}};
    return {map: validateVenueMap(map), drawn};
  } finally { mount.remove(); }
}

/** Minified exports (vecta's nano, svgo) keep colours in a stylesheet of one-letter classes and repeat shapes with <use>. The player's art reader wants plain attributes on plain
    shapes, so each <use> becomes a copy of what it points at, and every shape gets the paint the browser worked out for it. Done in a hidden copy in the page, where the browser can say. */
function flatten(svg) {
  for (let pass = 0; pass < 4; pass++) {
    const uses = [...svg.querySelectorAll('use')]; if (!uses.length) break;
    for (const use of uses) {
      const id = (use.getAttribute('href') || use.getAttribute('xlink:href') || '').replace(/^#/, ''), target = id ? svg.querySelector(`[id="${CSS.escape(id)}"]`) : null;
      if (!target || target.closest('use')) { use.remove(); continue; }
      const copy = target.cloneNode(true); copy.removeAttribute('id');
      for (const e of copy.querySelectorAll('[id]')) e.removeAttribute('id');
      const g = document.createElementNS(NS, 'g'), x = Number(use.getAttribute('x') || 0), y = Number(use.getAttribute('y') || 0), t = (use.getAttribute('transform') || '') + (x || y ? ` translate(${x} ${y})` : '');
      if (t.trim()) g.setAttribute('transform', t.trim());
      for (const a of ['class', 'fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity', 'filter', 'clip-path', 'mask']) if (use.hasAttribute(a)) g.setAttribute(a, use.getAttribute(a));
      g.append(copy); use.replaceWith(g);
    }
  }
  for (const e of svg.querySelectorAll('path,rect,circle,ellipse,line,polygon,polyline')) {
    if (e.closest('defs,clipPath,mask,pattern,marker,symbol')) continue;
    const c = getComputedStyle(e);
    e.setAttribute('fill', c.fill); if (c.fillOpacity !== '1') e.setAttribute('fill-opacity', c.fillOpacity);
    e.setAttribute('stroke', c.stroke);
    if (c.stroke !== 'none') { e.setAttribute('stroke-width', c.strokeWidth); if (c.strokeOpacity !== '1') e.setAttribute('stroke-opacity', c.strokeOpacity); if (c.strokeLinecap !== 'butt') e.setAttribute('stroke-linecap', c.strokeLinecap); if (c.strokeLinejoin !== 'miter') e.setAttribute('stroke-linejoin', c.strokeLinejoin); }
    if (c.opacity !== '1') e.setAttribute('opacity', c.opacity);
  }
  for (const e of svg.querySelectorAll('[class]')) e.removeAttribute('class');
  for (const e of svg.querySelectorAll('style')) e.remove();
}

/** the API's background SVG with each section's cover and label in it, the way the editor's own export has them */
export function apiArtSVG(backgroundText, drawn) {
  const parsed = new DOMParser().parseFromString(backgroundText, 'image/svg+xml');
  if (parsed.querySelector('parsererror') || parsed.documentElement.localName !== 'svg') throw Error('The map artwork is not a valid SVG.');
  const mount = document.createElement('div');
  mount.style.cssText = 'position:fixed;left:-100000px;top:0;width:3000px;height:2250px;visibility:hidden;pointer-events:none';
  const root = document.importNode(parsed.documentElement, true); mount.append(root); document.body.append(mount);
  try {
    if (!root.getAttribute('viewBox')) { const w = parseFloat(root.getAttribute('width')), h = parseFloat(root.getAttribute('height')); if (w > 0 && h > 0) root.setAttribute('viewBox', `0 0 ${w} ${h}`); }
    flatten(root);
    const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== '') e.setAttribute(k, v); return e; };
    for (const s of drawn) {
      const g = el('g', {class: `sec-${s.name.replace(/[^A-Za-z0-9_-]+/g, '_')}`, 'data-section-id': s.id}), ident = el('g', {class: 'identifier'});
      ident.append(el('path', {fill: s.fill, stroke: s.stroke, 'stroke-width': s.strokeWidth, d: s.d, class: 'overlay', 'data-section-boundary': s.id}));
      if (s.label) ident.append(el('path', {fill: s.labelFill, d: s.label}));
      g.append(ident); root.append(g);
    }
    return new XMLSerializer().serializeToString(root);
  } finally { mount.remove(); }
}
