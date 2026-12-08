/* Updating a saved venue from a re-drawn SVG (the parser's "Update saved venue"): the new map takes the saved venue's ids wherever a section, row or seat is the
   same one (extract-venue.mjs keepIds: matched by id, else by section name, row name and seat number), and then everything the SVG cannot say is carried over.
   Self-check: node scripts/maps/parser/update-venue.mjs */
import assert from "node:assert";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { keepIds } from "../extract-venue.mjs";

const MAP_3D = ["decks", "rails", "corridorSettings", "elevationModel"], SECTION_3D = ["physicalGroupId", "deckId", "spatial3D", "seatStyle"]; // the importer reads no 3D from an SVG: without these a tuned venue would go flat
export function updateMap(built, old) {
  const { map, report } = keepIds(built, old), was = new Map(Object.values(old.sections).flatMap((s) => Object.values(s.rows).flatMap((r) => r.seats.map((q) => [q.id, q]))));
  for (const k of MAP_3D) if (old[k] !== undefined) map[k] = old[k];
  for (const s of Object.values(map.sections)) {
    const o = old.sections[s.id]; if (o) for (const k of SECTION_3D) if (o[k] !== undefined) s[k] = o[k];
    for (const r of Object.values(s.rows)) for (const q of r.seats) { const oq = was.get(q.id); if (!oq) continue;
      if (oq.z) q.z = oq.z;
      // seat info: what the SVG now says about accessibility wins; obstructed view and notes exist only in the saved venue, so they are kept
      if (oq.attributes) q.attributes = { ...oq.attributes, ...(q.attributes?.accessibility ? { accessibility: q.attributes.accessibility } : {}) };
    }
  }
  const names = (m) => new Map(Object.values(m.sections).map((s) => [s.id, s.name]));
  const now = names(map), before = names(old);
  return { map, report: { seatsKept: report.seats, seatsAdded: report.added, seatsRemoved: report.removed.length, removedSample: report.removed.slice(0, 6),
    sectionsAdded: [...now].filter(([id]) => !before.has(id)).map(([, n]) => n), sectionsRemoved: [...before].filter(([id]) => !now.has(id)).map(([, n]) => n) } };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const seat = (id, number, extra = {}) => ({ id, key: "", row: "", number, x: 0, y: 0, z: 0, ...extra });
  const old = { id: "OLD", decks: [1], sections: { S1: { id: "S1", name: "101", spatial3D: { baseElevation: 4 }, rows: { R1: { id: "R1", sectionId: "S1", rowNumber: "A", seats: [seat("u1", 1, { z: 3, attributes: { accessibility: "DA", obstructedView: true, obstructedReason: "Rail", viewNotes: ["n"] } }), seat("u2", 2)] } } },
    S2: { id: "S2", name: "102", rows: { R2: { id: "R2", sectionId: "S2", rowNumber: "A", seats: [seat("u3", 1)] } } } } };
  const built = { id: "NEW", sections: { "101": { id: "101", name: "101", spatial3D: { baseElevation: 0 }, rows: { "101-A": { id: "101-A", sectionId: "101", rowNumber: "A", seats: [seat("101-A-1", 1, { attributes: { accessibility: "DB", obstructedView: false, viewNotes: [] } }), seat("101-A-3", 3)] } } },
    "103": { id: "103", name: "103", rows: {} } } };
  const { map, report } = updateMap(built, old), s = map.sections.S1, q = s.rows.R1.seats;
  assert.equal(map.id, "OLD"); assert.deepEqual(map.decks, [1]); assert.equal(s.spatial3D.baseElevation, 4); // the venue's ids and its 3D data stay
  assert.equal(q[0].id, "u1"); assert.equal(q[0].z, 3); assert.deepEqual(q[0].attributes, { accessibility: "DB", obstructedView: true, obstructedReason: "Rail", viewNotes: ["n"] }); // the SVG's DB wins, the note and the obstruction stay
  assert.equal(q[1].id, "101-A-3"); // a seat that is new keeps the id it was given
  assert.deepEqual(report, { seatsKept: 1, seatsAdded: 1, seatsRemoved: 2, removedSample: ["101 row A seat 2", "102 row A seat 1"], sectionsAdded: ["103"], sectionsRemoved: ["102"] });
  console.log("update-venue: ok");
}
