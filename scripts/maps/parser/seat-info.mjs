/* Seat info an existing venue's seats can carry: accessibility, obstructed view (with a reason) and notes. Used by the parser's Seat info page (server.mjs).
   Self-check: node scripts/maps/parser/seat-info.mjs */
import assert from "node:assert";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ACCESS = [null, "DA", "DB"]; // DA: wheelchair space, DB: accessible chairback seat (the player's own labels, buyer-popups.js)
// info names only what to change: a key that is absent leaves that part of every seat as it is (a whole row can get "obstructed view" without losing its wheelchair marks)
export function applySeatInfo(map, ids, info) {
  const want = new Set(ids), clean = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max), has = (k) => Object.hasOwn(info, k);
  if (!want.size) throw new Error("pick at least one seat");
  if (has("accessibility") && !ACCESS.includes(info.accessibility ?? null)) throw new Error("accessibility is DA, DB or none");
  const reason = clean(info.obstructedReason, 40), notes = (Array.isArray(info.viewNotes) ? info.viewNotes : []).map((n) => clean(n, 80)).filter(Boolean).slice(0, 4);
  let changed = 0;
  for (const s of Object.values(map.sections || {})) for (const r of Object.values(s.rows || {})) for (const q of r.seats || []) {
    if (!want.delete(q.id)) continue;
    const a = { accessibility: null, obstructedView: false, viewNotes: [], ...(q.attributes || {}) };
    if (has("accessibility")) a.accessibility = info.accessibility ?? null;
    if (has("obstructedView")) { a.obstructedView = info.obstructedView === true; if (a.obstructedView && reason) a.obstructedReason = reason; else delete a.obstructedReason; }
    if (has("viewNotes")) a.viewNotes = notes;
    if (JSON.stringify(a) !== JSON.stringify(q.attributes || {})) { q.attributes = a; changed++; }
  }
  if (want.size) throw new Error(`${want.size} of those seats are not in this map; nothing was saved`);
  return changed;
}

const eachSeat = function* (map) { for (const s of Object.values(map.sections || {})) for (const r of Object.values(s.rows || {})) yield* r.seats || []; };
// what the named seats carry now (null: nothing at all), kept with each save so it can be undone
export function seatAttributes(map, ids) { const want = new Set(ids), out = {}; for (const q of eachSeat(map)) if (want.has(q.id)) out[q.id] = q.attributes ? structuredClone(q.attributes) : null; return out; }
// puts seats back to what seatAttributes recorded; a seat no longer in the map is skipped
export function restoreSeatInfo(map, was) { let changed = 0; for (const q of eachSeat(map)) { if (!Object.hasOwn(was, q.id) || JSON.stringify(q.attributes ?? null) === JSON.stringify(was[q.id])) continue; if (was[q.id]) q.attributes = was[q.id]; else delete q.attributes; changed++; } return changed; }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const blank = { accessibility: null, obstructedView: false, viewNotes: [] };
  const map = { sections: { s: { rows: { r: { seats: [{ id: "a", attributes: { ...blank } }, { id: "b", attributes: { ...blank, accessibility: "DA" } }] } } } } }, seat = (i) => map.sections.s.rows.r.seats[i].attributes;
  assert.equal(applySeatInfo(map, ["a", "b"], { obstructedView: true, obstructedReason: "  Rail ", viewNotes: ["Behind  the glass", ""] }), 2);
  assert.deepEqual(seat(0), { accessibility: null, obstructedView: true, viewNotes: ["Behind the glass"], obstructedReason: "Rail" });
  assert.equal(seat(1).accessibility, "DA"); // the row's wheelchair mark survives a change that did not name accessibility
  assert.equal(applySeatInfo(map, ["a"], { obstructedView: true, obstructedReason: "Rail" }), 0); // nothing new: not counted
  assert.equal(applySeatInfo(map, ["a"], {}), 0); // nothing named: nothing touched
  assert.equal(applySeatInfo(map, ["a", "b"], { accessibility: null, obstructedView: false, viewNotes: [] }), 2); assert.deepEqual(seat(0), blank); assert.deepEqual(seat(1), blank); // cleared, and the reason goes with it
  assert.throws(() => applySeatInfo(map, ["zz"], {}), /not in this map/); assert.throws(() => applySeatInfo(map, ["a"], { accessibility: "wheelchair" }), /DA, DB/); assert.throws(() => applySeatInfo(map, [], {}), /at least one/);
  const was = seatAttributes(map, ["a", "b", "zz"]); assert.deepEqual(Object.keys(was), ["a", "b"]); applySeatInfo(map, ["a", "b"], { accessibility: "DB" }); delete map.sections.s.rows.r.seats[1].attributes; was.b = null;
  assert.equal(restoreSeatInfo(map, was), 1); assert.deepEqual(seat(0), blank); assert.equal(restoreSeatInfo(map, was), 0); // back as recorded; a second time changes nothing
  console.log("seat-info: ok");
}
