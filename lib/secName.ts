/* How a section is named to a buyer, one rule for both map flows (the WebGL player pages and the SVG seat map).
   "Sec 108" for a section that is a code (108, 2B, C12); a named one ("Prime Rib Club") is shown as it is, never "Sec Prime Rib Club".
   Always "Sec", never "Section": the long form only made headers truncate. A named one keeps its name with every word starting in a capital ("club d" reads "Club D",
   "ice-level lounge" reads "Ice-Level Lounge"): our section names are always written that way, so a lower-case name in the data is only a data slip. The rest of each word is left alone (VIP). */
/* the data sometimes writes the word itself ("Section 113", "Sec. B2"): it is dropped first, so the rule below sees 113 and the buyer never sees "Section" */
const bare = (name: string) => name.trim().replace(/^sec(tion)?\.?\s+(?=\S)/i, "");
export const isCode = (name: string) => /^[A-Za-z]{0,3}\s?\d+[A-Za-z]?$/.test(bare(name));

export const secName = (name: string) => { const n = bare(name); return isCode(n) ? `Sec ${n}` : n.replace(/(^|[\s-])([a-z])/g, (_m, lead: string, c: string) => lead + c.toUpperCase()); };

/** for a label-over-value cell ("Sec" over "108"): a code keeps the label "Sec"; a named section has no "Sec" in front of it, so its cell is labelled "Area" */
export const secCell = (name: string) => (isCode(name) ? { label: "Sec", value: bare(name) } : { label: "Area", value: secName(name) });

/** the same cell as a [label, value] pair, for the checkout and ticket-sheet rows */
export const secPair = (name: string): [string, string] => { const c = secCell(name); return [c.label, c.value]; };
