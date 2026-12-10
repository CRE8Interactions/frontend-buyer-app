// A stadium's own ground plan for its 3D view. Used only by a venue whose recipe has view3d.plan (off for every other venue).
// The 2D map is a diagram, not a survey: its stands can sit further from the field than the building's do, and its rows wander a little from block to block.
// Two tools, both plain geometry on [x, z] metres with the field's middle at 0, 0:
//   planPull  moves every point straight toward the field by the venue's measured amounts (the field itself stays where it is)
//   planRings puts every seat of a level on even rings: one smooth line for the first row, each row behind it exactly one row depth further out
const hyp = Math.hypot, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// plan.pull: { x: [at the low-x end, at the high-x end], y: [low-y side, high-y side] } in metres; plan.hold: degrees. half: half the field's size along x and z.
// Beside the field a point moves straight in from the side, behind an end line straight in from the end. Round a corner the one turns into the other, and within
// `hold` degrees of the sideline's direction it is still the side's move alone: the stands along a side reach past the end lines, and they keep their length.
// The returned move(x, z, rigid) gives the new point. rigid: for a whole building or box, which must keep its shape: it takes the move of the side or end it stands at, whole.
export function planPull(plan, half) {
  const px = plan?.pull?.x || [0, 0], pz = plan?.pull?.y || [0, 0], hold = ((Number(plan?.hold) || 0) * Math.PI) / 180;
  return (x, z, rigid = false) => {
    const vx = x - clamp(x, -half[0], half[0]), vz = z - clamp(z, -half[1], half[1]), e = hyp(vx, vz); if (e < 1e-9) return [x, z];
    let t = clamp((Math.atan2(Math.abs(vx), Math.abs(vz)) - hold) / (Math.PI / 2 - hold), 0, 1); if (rigid) t = Math.abs(vx) >= Math.abs(vz) ? 1 : 0;
    const dx = -Math.sign(vx) * (Number(px[x < 0 ? 0 : 1]) || 0) * t, dz = -Math.sign(vz) * (Number(pz[z < 0 ? 0 : 1]) || 0) * (1 - t), w = Math.min(1, e / (hyp(dx, dz) + 2)); // close to the field the move fades out, so nothing is ever moved onto it
    return [x + dx * w, z + dz * w];
  };
}

const median = (a) => { a.sort((p, q) => p - q); return a[a.length >> 1]; };

// rows: [{ key, sec, k, pts }] with key the level, sec the block, k how many rows behind the level's first row, pts the row's seats in order along it.
// move: the pull (or nothing). Returns { spots: the new place of every seat, in the same order, pitch: Map(key -> row depth) }.
export function planRings(rows, half, move = (x, z) => [x, z]) {
  const toField = (p) => { const tx = clamp(p[0], -half[0], half[0]) - p[0], tz = clamp(p[1], -half[1], half[1]) - p[1], l = hyp(tx, tz) || 1; return [tx / l, tz / l]; };
  const facing = (a, b, at) => { const l = hyp(b[0] - a[0], b[1] - a[1]), o = toField(at); if (l < 1e-6) return o; let fx = -(b[1] - a[1]) / l, fz = (b[0] - a[0]) / l; if (fx * o[0] + fz * o[1] < 0) { fx = -fx; fz = -fz; } return [fx, fz]; };
  const spots = rows.map((r) => r.pts.map((p) => move(p[0], p[1]))), pitchOf = new Map(), keys = [...new Set(rows.map((r) => r.key))], N = 720, TAU = Math.PI * 2;
  for (const key of keys) {
    const mine = rows.map((r, i) => i).filter((i) => rows[i].key === key && rows[i].pts.length), steps = [], bySec = new Map();
    for (const i of mine) { const r = rows[i]; if (!bySec.has(r.sec)) bySec.set(r.sec, []); bySec.get(r.sec).push(r); }
    for (const list of bySec.values()) { list.sort((a, b) => a.k - b.k); for (let i = 1; i < list.length; i++) { const a = list[i - 1], b = list[i], pa = a.pts[a.pts.length >> 1], f = facing(b.pts[0], b.pts[b.pts.length - 1], b.pts[0]); let best = 1e9, v = 0;
      for (const q of b.pts) { const d = hyp(q[0] - pa[0], q[1] - pa[1]); if (d < best) { best = d; v = Math.abs((q[0] - pa[0]) * f[0] + (q[1] - pa[1]) * f[1]); } } if (v > 0.3 && v < 1.5 * (b.k - a.k)) steps.push(v / Math.max(1, b.k - a.k)); } }
    const pitch = steps.length ? median(steps) : 0.7; pitchOf.set(key, pitch);
    // every seat, stepped forward to where its level's first row would be: a cloud of points along the first row's line, sorted by the direction they lie in from the middle of the field
    const cells = Array.from({ length: N }, () => []);
    for (const i of mine) { const r = rows[i], last = r.pts.length - 1; r.pts.forEach((p, j) => { const f = facing(r.pts[Math.max(0, j - 6)], r.pts[Math.min(last, j + 6)], p), x = p[0] + f[0] * r.k * pitch, z = p[1] + f[1] * r.k * pitch; cells[Math.floor(((Math.atan2(z, x) + TAU) % TAU) / TAU * N) % N].push(hyp(x, z)); }); }
    const rad = cells.map((c) => (c.length >= 3 ? median(c) : null)), filled = rad.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0); if (filled.length < 2) continue;
    let start = filled[0], gap = 0; filled.forEach((i, n) => { const nx = n + 1 < filled.length ? filled[n + 1] : filled[0] + N; if (nx - i > gap) { gap = nx - i; start = nx % N; } }); // begin after the widest stretch with no seats
    const runs = []; let cur = null, prev = -99, was = 0;
    for (let n = 0; n < N; n++) { const i = (start + n) % N; if (rad[i] === null) continue; if (!cur || n - prev > 24) runs.push((cur = [])); // a break of more than 12 degrees ends a stand; a narrower one (an aisle, a tunnel) is bridged
      else for (let m = prev + 1; m < n; m++) cur.push({ n: m, r: was + ((rad[i] - was) * (m - prev)) / (n - prev) });
      cur.push({ n, r: rad[i] }); prev = n; was = rad[i]; }
    const lines = [];
    for (const run of runs) { if (run.length < 4) continue;
      const raw = run.map((q) => { const a = ((start + q.n + 0.5) / N) * TAU; return [Math.cos(a) * q.r, Math.sin(a) * q.r]; });
      const smooth = (raw) => raw.map((p, i) => { let w = 0; while (i - w - 1 >= 0 && i + w + 1 < raw.length && hyp(raw[i + w + 1][0] - p[0], raw[i + w + 1][1] - p[1]) < 3.5 && hyp(raw[i - w - 1][0] - p[0], raw[i - w - 1][1] - p[1]) < 3.5) w++; // smoothed over the same reach on both sides, so a straight stretch stays where it is
        let sx = 0, sz = 0; for (let j = i - w; j <= i + w; j++) { sx += raw[j][0]; sz += raw[j][1]; } return [sx / (2 * w + 1), sz / (2 * w + 1)]; });
      const line = smooth(smooth(raw)), moved = line.map((p) => move(p[0], p[1])), tail = Math.min(line.length - 1, 6);
      for (const l of [line, moved]) { const lead = (a, b) => { const d = hyp(a[0] - b[0], a[1] - b[1]) || 1; return [a[0] + ((a[0] - b[0]) / d) * 40, a[1] + ((a[1] - b[1]) / d) * 40]; }, n = l.length - 1; l.unshift(lead(l[0], l[tail])); l.push(lead(l[n + 1], l[n + 1 - tail])); } // both carried on straight past their ends, for rows that are longer than the first one
      const out = moved.map((p, i) => { const a = moved[Math.max(0, i - 1)], b = moved[Math.min(moved.length - 1, i + 1)], f = facing(a, b, p); return [-f[0], -f[1]]; });
      lines.push({ line, moved, out }); }
    if (!lines.length) continue;
    for (const i of mine) { const r = rows[i]; spots[i] = r.pts.map((p) => { let best = 1e18, hit = null;
      for (const L of lines) for (let j = 0; j < L.line.length - 1; j++) { const a = L.line[j], b = L.line[j + 1], ex = b[0] - a[0], ez = b[1] - a[1], t = clamp(((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1), d = (p[0] - a[0] - ex * t) ** 2 + (p[1] - a[1] - ez * t) ** 2; if (d < best) { best = d; hit = [L, j, t]; } }
      const [L, j, t] = hit, a = L.moved[j], b = L.moved[j + 1], na = L.out[j], nb = L.out[j + 1]; let nx = na[0] + (nb[0] - na[0]) * t, nz = na[1] + (nb[1] - na[1]) * t; const l = hyp(nx, nz) || 1, d = r.k * pitch;
      return [a[0] + (b[0] - a[0]) * t + (nx / l) * d, a[1] + (b[1] - a[1]) * t + (nz / l) * d]; }); }
  }
  return { spots, pitch: pitchOf };
}
