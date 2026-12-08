/* Reads a baked artwork (scripts/maps/bake-art.mjs): venue-art.json says what is where, venue-art.bin holds the numbers. Each [byteOffset, count] below points into the .bin.
   Format 2 (current): positions are 16-bit steps inside a box [x0, y0, stepX, stepY]; colours are runs (a count per run, then the colours of the run) in 8-bit sRGB.
   Format 1 (older bakes): float32 positions and one colour per vertex. Either way the player gets the same thing back: float32 positions in the map's own units and a
   colour per vertex (rgba light and dark for the artwork, rgb for the covers). */
const view = (bin, [offset, count], Type) => new Type(bin, offset, count);

function positions(bin, ref, box) {
  const q = view(bin, ref, Uint16Array), out = new Float32Array(q.length), [x0, y0, sx, sy] = box;
  for (let i = 0; i < q.length; i += 2) { out[i] = x0 + q[i] * sx; out[i + 1] = y0 + q[i + 1] * sy; }
  return out;
}
/** one colour set per vertex out of runs: counts[k] vertices take the k-th colour of each channel */
function expand(n, counts, ...channels) {
  const outs = channels.map(([, w]) => new Uint8Array(n * w)); let at = 0;
  for (let k = 0; k < counts.length; k++) {
    const end = at + counts[k];
    channels.forEach(([cols, w], ci) => { const out = outs[ci]; for (let c = 0; c < w; c++) { const v = cols[k * w + c]; for (let i = at; i < end; i++) out[i * w + c] = v; } });
    at = end;
  }
  return outs;
}

export function readBake(json, bin) {
  if (json.format !== 'seatmap-art-baked' || (json.version !== 1 && json.version !== 2)) throw Error('This is not baked artwork the player can read.');
  const { stat, covers } = json;
  if (json.deckLines) for (const deck of Object.values(json.presentation?.authoredDecks || {})) if (typeof deck.line === 'number') deck.line = json.deckLines[deck.line]; // each distinct deck line is stored once (bake-art.mjs)
  if (json.version === 1) return { ...json, stat: { ...stat, pos: view(bin, stat.pos, Float32Array), light: view(bin, stat.light, Uint8Array), dark: view(bin, stat.dark, Uint8Array) }, covers: { ...covers, pos: view(bin, covers.pos, Float32Array), col: view(bin, covers.col, Uint8Array) } };
  const [light, dark] = expand(stat.n, view(bin, stat.runs, Uint32Array), [view(bin, stat.light, Uint8Array), 4], [view(bin, stat.dark, Uint8Array), 4]);
  const [col] = expand(covers.n, view(bin, covers.runs, Uint32Array), [view(bin, covers.col, Uint8Array), 3]);
  return { ...json, stat: { ...stat, pos: positions(bin, stat.pos, stat.box), light, dark }, covers: { ...covers, pos: positions(bin, covers.pos, covers.box), col } };
}
