import * as THREE from 'three';
import {SVGLoader} from './vendor/SVGLoader.js';

/* The highlight of a section (selected outline, hover outlines, the soft glow and floor tint inside it, the wash over everything else) drawn in the WebGL scene, so the
   map has no SVG layer on top of or under the canvas. flat-webgl.js drives it through nodes that answer to the few calls it used to make on SVG elements
   (setAttribute d/fill/stroke/stroke-width, style.opacity, style.transition, animate), so the rules about when each shows stay where they were.
   shortcut: the easing is one smooth-step curve, not the CSS cubic-bezier; the fade lengths are the ones the CSS gave. */
const NS = 'http://www.w3.org/2000/svg', ease = (t) => t * t * (3 - 2 * t), now = () => performance.now(), loader = new SVGLoader();
const rgba = (v) => { if (!v || v === 'none' || v === 'transparent') return [0, 0, 0, 0]; let m = /^#([0-9a-f]{6})$/i.exec(v); if (m) { const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255, 1]; } m = /^rgba?\(([^)]+)\)$/.exec(v); if (m) { const p = m[1].split(',').map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; } return [0, 0, 0, 0]; };
class Tween { constructor(v) { this.v = this.a = this.b = v; this.t0 = 0; this.d = 0; } to(b, d) { if (b === this.b) return; this.a = this.v; this.b = b; this.t0 = now(); this.d = d; } step(t) { if (this.v === this.b) return false; const k = this.d ? Math.min(1, (t - this.t0) / this.d) : 1; this.v = k === 1 ? this.b : this.a + (this.b - this.a) * ease(k); return k < 1; } }

export function createSectionOverlay({ scene, world, scale, alignment, cx, cy, veilReach, glowSeat, glowRGB }) {
  const root = new THREE.Group(), nodes = [], shapes = new Map(), tmp = new THREE.Color();
  scene.add(root);
  // a section's path in the artwork's own coordinates: its rings (outline points) and its filled triangles
  const shape = (d) => {
    let hit = shapes.get(d); if (hit) return hit;
    const paths = loader.parse(`<svg xmlns="${NS}"><path d="${d}" transform="${alignment}"/></svg>`).paths, rings = paths.flatMap((p) => p.subPaths.map((s) => s.getPoints(8))).filter((r) => r.length > 1), tris = [];
    for (const p of paths) for (const s of SVGLoader.createShapes(p)) { const g = new THREE.ShapeGeometry(s, 8).toNonIndexed(), a = g.getAttribute('position'); for (let i = 0; i < a.count; i++) tris.push(a.getX(i), a.getY(i)); g.dispose(); }
    const box = new THREE.Box2().setFromPoints(rings.flat());
    if (shapes.size > 40) shapes.clear();
    shapes.set(d, hit = { rings, tris, box }); return hit;
  };
  const path2d = (rings, x0, y0, f) => { const p = new Path2D(); for (const r of rings) { r.forEach((q, i) => i ? p.lineTo((q.x - x0) * f, (q.y - y0) * f) : p.moveTo((q.x - x0) * f, (q.y - y0) * f)); p.closePath(); } return p; };
  const quad = (box, margin, map) => { const w = box.max.x - box.min.x + margin * 2, h = box.max.y - box.min.y + margin * 2, c = world((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2), m = new THREE.Mesh(new THREE.PlaneGeometry(w * scale, h * scale).rotateX(-Math.PI / 2), map); m.position.set(c.x, .09, c.z); return m; };
  const dispose = (obj) => { obj.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.alphaMap?.dispose(); o.material?.dispose(); }); };

  class Node {
    constructor(kind, layer) {
      this.kind = kind; this.attrs = {}; this.op = new Tween(0); this.opMs = 340; this.hidden = false; this.sw = 0; this.d = null; this.object = null; this.wq = null; this.dirty = false; this.colDirty = true; this.layer = layer;
      this.fillT = [0, 0, 0, 0].map((v) => new Tween(v)); this.strokeT = [0, 0, 0, 0].map((v) => new Tween(v)); this.solid = '#f4f4f5';
      const self = this;
      this.style = { get opacity() { return self.opS ?? ''; }, set opacity(v) { self.opS = String(v); self.op.to(Number(v) || 0, self.opMs); }, get display() { return self.hidden ? 'none' : ''; }, set display(v) { self.hidden = v === 'none'; },
        get transition() { return ''; }, set transition(v) { const m = /opacity\s+(\d+)ms/.exec(v); if (m) self.opMs = +m[1]; } };
    }
    classList = { add() {}, remove() {} };
    getAttribute(n) { return this.attrs[n] ?? null; }
    setAttribute(n, v) {
      v = String(v); this.attrs[n] = v;
      if (n === 'd') { if (v !== this.d) { this.d = v; this.dirty = true; } }
      else if (n === 'fill' && this.kind === 'veil') { this.solid = v; this.colDirty = true; }
      else if (n === 'fill' || n === 'stroke') { const c = rgba(v), tw = n === 'fill' ? this.fillT : this.strokeT; if (tw[3].v < .002) for (let i = 0; i < 3; i++) tw[i].v = tw[i].a = tw[i].b = c[i]; tw.forEach((t, i) => t.to(c[i], 300)); this.colDirty = true; }
      else if (n === 'stroke-width') { this.sw = +v || 0; this.wq = null; }
    }
    // a fade between two values; the node then rests at the last one (the calls this stands in for were element.animate with fill kept)
    animate(frames, { duration }) { const a = Number(frames[0].opacity), b = Number(frames[frames.length - 1].opacity); this.op.v = this.op.a = a; this.op.b = a; this.op.to(b, duration); this.opS = String(b); }
    build(ppu) {
      if (this.object) { root.remove(this.object); dispose(this.object); this.object = null; }
      if (!this.d) return; const data = shape(this.d); if (!data.rings.length) return;
      if (this.kind === 'glow') {
        const b = data.box, w = b.max.x - b.min.x, h = b.max.y - b.min.y, f = 1024 / Math.max(w, h, 1), c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * f)); c.height = Math.max(1, Math.ceil(h * f));
        const ctx = c.getContext('2d'), p = path2d(data.rings, b.min.x, b.min.y, f); ctx.clip(p, 'evenodd'); ctx.lineJoin = 'round';
        for (let n = 0; n < 14; n++) { const near = (n + 1) / 14; ctx.strokeStyle = `rgba(${glowRGB.join(',')},.016)`; ctx.lineWidth = glowSeat * (5.6 * (1 - near) * (1 - near) + .25) * f; ctx.stroke(p); }
        const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
        this.object = quad(b, 0, new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
      } else if (this.kind === 'veil') {
        // the wash: full strength far away, thinning towards the section in focus, nothing inside it. The thinning is a grey picture of bands hugging the section's outline, used as the wash's opacity.
        const b = data.box.clone().expandByScalar(veilReach), w = b.max.x - b.min.x, h = b.max.y - b.min.y, f = 1024 / Math.max(w, h, 1), c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * f)); c.height = Math.max(1, Math.ceil(h * f));
        const ctx = c.getContext('2d'), p = path2d(data.rings, b.min.x, b.min.y, f); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.lineJoin = 'round';
        const steps = 40; for (let n = 0; n < steps; n++) { const near = n / (steps - 1), e = near * near * near * (near * (near * 6 - 15) + 10), level = Math.round(255 * (1 - .3 * e)); ctx.strokeStyle = `rgb(${level},${level},${level})`; ctx.lineWidth = (veilReach * 2 * (1 - near) + 1) * f; ctx.stroke(p); }
        ctx.fillStyle = '#000'; ctx.fill(p, 'evenodd');
        const alphaMap = new THREE.CanvasTexture(c), mat = () => new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), inner = quad(b, 0, Object.assign(mat(), { alphaMap }));
        // everything beyond that picture is washed fully: one big sheet with a hole where the picture sits
        const big = 6000, a = world(cx - big, cy - big), z = world(cx + big, cy + big), lo = world(b.min.x, b.min.y), hi = world(b.max.x, b.max.y), sheet = new THREE.Shape([new THREE.Vector2(a.x, a.z), new THREE.Vector2(z.x, a.z), new THREE.Vector2(z.x, z.z), new THREE.Vector2(a.x, z.z)]);
        sheet.holes.push(new THREE.Path([new THREE.Vector2(lo.x, lo.z), new THREE.Vector2(lo.x, hi.z), new THREE.Vector2(hi.x, hi.z), new THREE.Vector2(hi.x, lo.z)]));
        const outer = new THREE.Mesh(new THREE.ShapeGeometry(sheet).rotateX(Math.PI / 2), mat()); outer.position.y = .09;
        this.object = new THREE.Group(); this.object.add(inner, outer);
      } else {
        const pos = [], col = [], pts = data.tris, nf = pts.length / 2;
        for (let i = 0; i < pts.length; i += 2) { const p = world(pts[i], pts[i + 1]); pos.push(p.x, .09, p.z); }
        let ns = 0;
        if (this.sw > 0) { const width = this.sw / ppu; for (const ring of data.rings) { const line = ring.map((q) => { const p = world(q.x, q.y); return new THREE.Vector2(p.x, p.z); }), g = SVGLoader.pointsToStroke(line, { strokeWidth: width, strokeLineJoin: 'round', strokeLineCap: 'butt', strokeMiterLimit: 4 }); if (!g) continue; const a = (g.index ? g.toNonIndexed() : g).getAttribute('position'); for (let i = 0; i < a.count; i++) pos.push(a.getX(i), .1, a.getY(i)); ns += a.count; g.dispose(); } }
        this.nf = nf; this.ns = ns; col.length = (nf + ns) * 4;
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array((nf + ns) * 4), 4));
        this.object = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false }));
        this.colDirty = true;
      }
      this.object.renderOrder = this.layer === 'under' ? -5 : 20; this.object.traverse((o) => { o.renderOrder = this.object.renderOrder; o.frustumCulled = false; }); root.add(this.object);
    }
    step(t, ppu) {
      let moving = this.op.step(t); for (const tw of [...this.fillT, ...this.strokeT]) { const before = tw.v; if (tw.step(t)) moving = true; if (tw.v !== before) this.colDirty = true; }
      const wq = Math.round(Math.log(ppu) * 60);
      if (this.dirty || (this.kind === 'shape' && wq !== this.wq && this.sw > 0 && (this.op.v > .002 || this.op.b > 0))) { this.dirty = false; this.wq = wq; this.build(ppu); this.colDirty = true; }
      const o = this.object; if (!o) return moving;
      o.visible = !this.hidden && this.op.v > .002;
      if (this.kind === 'glow') o.material.opacity = this.op.v;
      else if (this.kind === 'veil') { const s = rgba(this.solid); tmp.setRGB(s[0] / 255, s[1] / 255, s[2] / 255, THREE.SRGBColorSpace); for (const m of o.children) { m.material.color.copy(tmp); m.material.opacity = .9 * this.op.v; } }
      else {
        o.material.opacity = this.op.v;
        if (this.colDirty) { this.colDirty = false; const arr = o.geometry.getAttribute('color'), put = (from, to, tw) => { tmp.setRGB(tw[0].v / 255, tw[1].v / 255, tw[2].v / 255, THREE.SRGBColorSpace); for (let i = from; i < to; i++) { arr.array[i * 4] = tmp.r; arr.array[i * 4 + 1] = tmp.g; arr.array[i * 4 + 2] = tmp.b; arr.array[i * 4 + 3] = Math.max(0, Math.min(1, tw[3].v)); } }; put(0, this.nf, this.fillT); put(this.nf, this.nf + this.ns, this.strokeT); arr.needsUpdate = true; }
      }
      return moving;
    }
  }
  return {
    node(kind, layer) { const n = new Node(kind, layer); nodes.push(n); return n; },
    /** call once per frame before drawing, with the screen pixels per map unit; true while anything is still fading */
    update(ppu) { const t = now(); let moving = false; for (const n of nodes) if (n.step(t, ppu)) moving = true; return moving; },
    setVisible(v) { root.visible = !!v; },
    destroy() { scene.remove(root); dispose(root); nodes.length = 0; },
  };
}
