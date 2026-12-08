import TeamShell from "@/app/[slug]/shell";
import { formatEventWhen } from "@/lib/helpers";
import { teamOf, type EventInfo } from "@/app/e/[slug]/[shortcode]/tickets/event";
import { venuePhoto } from "@/lib/venue-photos";
import GaStudio, { type GaContent, type GaTier } from "../ui/GaStudio";

export const metadata = { title: "GA studio | Blocktickets", robots: { index: false, follow: false } };

/* OUR SPACE for the general-admission page (an event with no seat map): /map-studio/ga
   The event is the saved copy of a real GA game (public/demo/event-KpIeUYbz.json: NMSU soccer, Standard Admission at $7 + fees = $10.08). Its date is moved to nine days
   from now, so the doors countdown has something to count. The other ticket types are the demo fixtures' (lib/demo/fixtures.ts): sample content for the design, the real
   ones come from the event's offers. When the design is approved it moves to /e/<slug>/<code> for events whose seatmap is ga_only. */

const DAY = 864e5;
const when = Date.now() + 9 * DAY;
const at = (hh: number, mm: number) => { const d = new Date(when); d.setUTCHours(hh, mm, 0, 0); return d.toISOString(); };
const startISO = at(2, 0), doorsISO = at(1, 0), endISO = at(6, 0); // the real game: doors 6:00 PM, start 7:00 PM, Mountain time (the page shows it in the venue zone)
const tz = "MDT";

const info: EventInfo = {
  slug: "new-mexico-state-soccer", code: "KpIeUYbz", uuid: "af194e70-d31e-4837-b96d-1771d3ec3fac",
  name: "New Mexico State Soccer vs. Grand Canyon (Exhibition)", sport: "Soccer", verb: "Kickoff",
  home: { name: "New Mexico State", art: "/clients/nmstate.png" },
  away: { name: "Grand Canyon", art: "/teams/grand-canyon.png", mono: "GC" },
  startISO, doorsISO, endISO,
  day: formatEventWhen(startISO, tz, "ddd"), date: formatEventWhen(startISO, tz, "MMM D"), time: formatEventWhen(startISO, tz, "h:mm A"), doors: formatEventWhen(doorsISO, tz, "h:mm A"), tz,
  venue: { name: "NMSU Soccer Field", slug: "nmsu-soccer-field", address: "1830 Stewart St, Las Cruces, NM 88003", line: "NMSU Soccer Field, Las Cruces, NM", maps: "NMSU Soccer Field 1830 Stewart St Las Cruces NM", capacity: 1000 },
  org: { name: "New Mexico State", logo: "/clients/nmstate.png", color: "#8c0b42" },
  prices: [10.08], lockedOffers: 1, fees: true, limit: 8, age: "", soldOut: false,
};

const opensISO = new Date(Date.now() + 2 * DAY).toISOString().replace(/T.*/, "T16:00:00.000Z"); // 10:00 AM Mountain
const opens = `${formatEventWhen(opensISO, tz, "dddd, MMM D")} at ${formatEventWhen(opensISO, tz, "h:mm A")} MT`;

/* the first is the real offer; the rest are sample content that shows every state the page has (on sale, code-locked, not on sale yet, sold out) */
const tiers: GaTier[] = [
  { id: "standard", name: "Standard admission", price: 10.08, state: "live" },
  { id: "family", name: "Family zone", price: 18, state: "live" },
  { id: "presale", name: "Season-ticket holder presale", price: 30, state: "locked", code: "GO2026" },
  { id: "sideline", name: "Sideline reserved", price: 18, state: "scheduled", opens },
  { id: "student", name: "Aggie student", price: 0, state: "soldout" },
];

const content: GaContent = {
  about: info.summary ?? "", // the event's own summary, when it has one
  providerLabel: "Official ticketing marketplace for New Mexico State",
  trust: [
    { title: "Mobile tickets", text: "Securely stored in your account." },
    { title: "Buyer protection", text: "Safe from bots and scalpers." },
  ],
};

export default async function GaStudioPage() {
  const event = { ...info, venue: { ...info.venue, photo: await venuePhoto(info.venue.slug) } }; // the photo comes from the venue photo lookup, like a real event
  const team = { ...teamOf(event), slug: "nm-state-athletics" }; // the event data names no team page, so the sample points at the real NMSU storefront
  return (
    <TeamShell team={team} gate="none">
      <GaStudio info={event} team={team} tiers={tiers} content={content} />
    </TeamShell>
  );
}
