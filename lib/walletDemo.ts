/**
 * Demo data for the wallet (no backend yet). Kept apart from the UI so the
 * pass, the runway and the transfer flow all read the same tickets.
 * `tone` points at a library colour token class, never a raw colour.
 */

export type WalletTone = "navy" | "seat" | "feature" | "card";

export type WalletEvent = {
  id: string;
  past: boolean;
  /** Days from today. 0 is tonight, negative is past. */
  inDays: number;
  title: string;
  date: string;
  time: string;
  doors: string;
  venue: string;
  city: string;
  address: string;
  tone: WalletTone;
  initials: string;
  kind: string;
  row: string;
  seats: string[];
  total: string;
  bought: string;
  /** Set when the ticket holder no longer has the seats, or has already been scanned in. */
  state?: "transferred" | "attended";
  /** Real artwork already used on Browse and the team pages: a wide photo, a 16:9 matchup poster, the opponent's crest. */
  photo?: string; poster?: string; crest?: string; art?: string;
  /** Printed offer and seating notes, shown as chips. */
  badges?: string[];
  /** Real tickets and order lines (the signed-in ticket page): they replace the made-up codes, seats and order rows below. */
  live?: { tickets: WalletTicket[]; order: { k: string; v: string }[]; /** the real order, event and tickets, for the actions (send, sell) */ raw?: unknown };
  /** real events: the venue-local calendar day as UTC midnight (the lists read dates in UTC), the order it came from and the event's own id */
  dayIso?: string; orderId?: string; eventUuid?: string;
  /** guest passes the host was given for this event (not bought, so they cannot be sent or sold) */
  guest?: boolean;
  /** the team storefront this belongs to (a team account shows only its own); left out for everything else */
  team?: string;
  /** a game covered by the team's season seats (a team account shows only these) */
  season?: boolean;
};

export type WalletTicket = { seat: string; code: string; no: string };

/* The demo's "today" is the real today, so every upcoming game is in the future whenever the page is opened (a fixed date went stale: its "upcoming" games were already past).
   All the dates below count from it. */
/* the venue pictures the platform already holds for its two hockey venues that have no local photo (the same ones its venue pages use) */
const DEEP_SOUTH = "https://blocktickets-development.nyc3.digitaloceanspaces.com/4379e7547f9b309e2d819854a20f3255.avif";
const MASON_CITY = "https://blocktickets-development.nyc3.digitaloceanspaces.com/87c62611cc4a620be094d0dce1f8e6bb.jpeg";
const _n = new Date();
const BASE = Date.UTC(_n.getFullYear(), _n.getMonth(), _n.getDate());
/** the sample "today" in ms, for turning a real date into a day count the lists can print */
export const BASE_MS = BASE;
export const dayOf = (inDays: number) => new Date(BASE + inDays * 86400000);
const fmtDate = (d: Date) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "2-digit", timeZone: "UTC" });
/** "Jul 30, 2026" and "Jul 30": a day that many days from today, for the transfer and listing rows */
const onLong = (n: number) => dayOf(n).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric", timeZone: "UTC" });
const onShort = (n: number) => dayOf(n).toLocaleDateString("en-US", { month: "short", day: "2-digit", timeZone: "UTC" });
const wd = (n: number) => fmtDate(dayOf(n));

export const EVENTS: WalletEvent[] = [
  /* real teams, matchups and venues from the platform (the dates run on the demo's own clock, below) */
  { id: "rockets", past: false, inDays: 0, title: "Niagara IceDogs vs Brantford Bulldogs", date: "Tonight", time: "7:00 PM", doors: "6:00 PM", venue: "Meridian Centre", city: "St. Catharines, ON", address: "1 David S. Howes Way, St. Catharines, ON L2R 0B3", tone: "feature", initials: "NI", kind: "Single game", row: "Sec 108 · Row E", seats: ["1", "2"], total: "$42.78", bought: `${wd(-1)} · 4:12 PM`, photo: "/cases/icedogs.jpg" },
  { id: "neon", past: false, inDays: 22, title: "Houston Bulls vs. Shreveport Mudbugs", date: wd(22), time: "7:05 PM", doors: "6:05 PM", venue: "Deep South Ice & Sports Complex", city: "Richmond, TX", address: "8925 Harlem Rd, Richmond, TX 77407", tone: "seat", initials: "HB", kind: "Single game", row: "Sec 102 · Row H", seats: ["7", "8"], total: "$58.00", bought: `${wd(-45)} · 9:40 AM`, photo: DEEP_SOUTH },
  { id: "icedogs", past: false, inDays: 72, title: "Niagara IceDogs vs North Bay Battalion", date: wd(72), time: "7:00 PM", doors: "6:00 PM", venue: "Meridian Centre", city: "St. Catharines, ON", address: "1 David S. Howes Way, St. Catharines, ON L2R 0B3", tone: "feature", initials: "NI", kind: "Single game", row: "Sec 109 · Row A", seats: ["11"], total: "$32.00", bought: `${wd(-3)} · 1:05 PM`, badges: ["Student offer"], photo: "/cases/icedogs.jpg" },
  { id: "hawks", past: false, inDays: 9, title: "North Iowa Bulls vs. Willmar WarHawks", date: wd(9), time: "7:10 PM", doors: "6:10 PM", venue: "Mason City Arena", city: "Mason City, IA", address: "111 S Washington Ave, Mason City, IA 50401", tone: "navy", initials: "NB", kind: "Single game", row: "Sec 113 · Row F", seats: ["17", "18"], total: "$30.34", bought: `${wd(-12)} · 8:30 PM`, state: "transferred", photo: MASON_CITY },
  { id: "harvest", past: true, inDays: -78, title: "Des Moines Buccaneers vs. Cedar Rapids Roughriders", date: wd(-78), time: "7:05 PM", doors: "6:05 PM", venue: "MidAmerican Energy Company RecPlex", city: "West Des Moines, IA", address: "6500 Grand Ave Suite 160, West Des Moines, IA 50266", tone: "card", initials: "DM", kind: "Single game", row: "Sec 104 · Row C", seats: ["5", "6"], total: "$44.00", bought: `${wd(-104)} · 6:15 PM`, state: "attended", photo: "/cases/buccaneers.jpg" },
];

type More = { team?: string; title: string; venue: string; city: string; kind: string; tone: WalletTone; ini: string; photo?: string; poster?: string; crest?: string; time?: string; season?: boolean; art?: string };
const STADIUM = "Aggie Memorial Stadium";
const NMSU = { team: "nm-state", city: "Las Cruces, NM", tone: "feature" as WalletTone, ini: "NM" };
const FOOTBALL = { ...NMSU, venue: STADIUM, kind: "Single game", photo: "/cases/nmstate.jpg", season: true };
/* Real games from the NM State schedule on the team page, on their real dates (the demo's today is Jul 23, 2026). Only art that belongs to the
   game is used: the matchup poster, the opponent's crest, and the stadium photo for football. */
const UPCOMING: [number, More][] = [
  [4, { title: "Des Moines Buccaneers vs. Cedar Rapids Roughriders", venue: "MidAmerican Energy Company RecPlex", city: "West Des Moines, IA", kind: "Single game", tone: "navy", ini: "DM", photo: "/cases/buccaneers.jpg" }],
  [11, { title: "North Iowa Bulls vs. Minnesota Vulcans", venue: "Mason City Arena", city: "Mason City, IA", kind: "Single game", tone: "navy", ini: "NB", photo: MASON_CITY }],
  [30, { title: "Niagara IceDogs vs Brantford Bulldogs", venue: "Meridian Centre", city: "St. Catharines, ON", kind: "Single game", tone: "feature", ini: "NI", photo: "/cases/icedogs.jpg" }],
  [42, { ...NMSU, title: "Soccer vs. Grand Canyon", venue: "NMSU Soccer Field", kind: "General admission", photo: "/venues/nmsu-soccer-field.webp", crest: "/teams/grand-canyon.png" }],
  [44, { ...FOOTBALL, title: "Aggies vs. Mercyhurst", poster: "/matchups/sm/nmsu-vs-mercyhurst.webp", art: "/teams/mercyhurst-card.png", crest: "/teams/mercyhurst.png" }],
  [65, { ...FOOTBALL, title: "Aggies vs. New Mexico", time: "3:30 PM", poster: "/matchups/sm/nmsu-vs-new-mexico.webp", art: "/teams/new-mexico-lobos-card.png", crest: "/teams/new-mexico-lobos.png" }],
  [70, { ...FOOTBALL, title: "Aggies vs. Western Kentucky", time: "8:00 PM", poster: "/matchups/sm/nmsu-vs-wku.webp", art: "/teams/wku-hilltoppers-card.png", crest: "/teams/wku-hilltoppers.png" }],
  [97, { ...FOOTBALL, title: "Aggies vs. Jax State", time: "8:00 PM", poster: "/matchups/nmsu-vs-jax-state.png", art: "/teams/jax-state-card.png", crest: "/teams/jax-state.png" }],
  [107, { ...FOOTBALL, title: "Aggies vs. Liberty", time: "5:00 PM", poster: "/matchups/nmsu-vs-liberty.png", art: "/teams/liberty-flames-card.png", crest: "/teams/liberty-flames.png" }],
  [121, { ...FOOTBALL, title: "Aggies vs. Delaware", time: "3:00 PM", poster: "/matchups/nmsu-vs-delaware.png", art: "/teams/delaware-blue-hens-card.png", crest: "/teams/delaware-blue-hens.png" }],
  [88, { title: "Houston Bulls vs. Shreveport Mudbugs", venue: "Deep South Ice & Sports Complex", city: "Richmond, TX", kind: "Single game", tone: "seat", ini: "HB", photo: DEEP_SOUTH }],
  [112, { ...NMSU, title: "Men's Basketball vs. UTEP", venue: "Pan American Center", kind: "Single game", photo: "/venues/pan-american-center.png", crest: "/teams/utep-miners.png" }],
];
/* Past events are the teams and places whose games have already been played by the demo's today. */
const PAST_KINDS: More[] = [
  { title: "Des Moines Buccaneers vs. Cedar Rapids Roughriders", venue: "MidAmerican Energy Company RecPlex", city: "West Des Moines, IA", kind: "Single game", tone: "navy", ini: "DM", photo: "/cases/buccaneers.jpg" },
  { title: "Niagara IceDogs vs North Bay Battalion", venue: "Meridian Centre", city: "St. Catharines, ON", kind: "Single game", tone: "feature", ini: "NI", photo: "/cases/icedogs.jpg" },
  { title: "Houston Bulls vs. Shreveport Mudbugs", venue: "Deep South Ice & Sports Complex", city: "Richmond, TX", kind: "Single game", tone: "seat", ini: "HB", photo: DEEP_SOUTH },
  { title: "North Iowa Bulls vs. Willmar WarHawks", venue: "Mason City Arena", city: "Mason City, IA", kind: "Single game", tone: "navy", ini: "NB", photo: MASON_CITY },
  { ...FOOTBALL, title: "Aggies vs. Sam Houston", crest: "/teams/mercyhurst.png" },
];
const MORE_PAST = [-4, -9, -15, -23, -31, -38, -47, -55, -64, -90, -112, -140, -171, -204];
function mk(inDays: number, i: number, past: boolean, m: More): WalletEvent {
  const d = dayOf(inDays);
  const row = m.kind === "General admission" ? "General admission" : `Sec ${100 + ((i * 7) % 20)} · Row ${String.fromCharCode(65 + ((i * 5) % 14))}`;
  const seats = i % 3 === 0 ? ["4"] : i % 3 === 1 ? ["12", "13"] : ["8", "9", "10"];
  const total = `$${(seats.length * (28 + (i % 5) * 6)).toFixed(2)}`;
  return {
    id: `${past ? "p" : "u"}${i}`, past, inDays, title: m.title, date: fmtDate(d), time: m.time ?? "7:00 PM", doors: "6:00 PM",
    venue: m.venue, city: m.city, address: `${m.venue}, ${m.city}`, tone: m.tone, initials: m.ini, kind: m.kind, row, seats, total,
    photo: m.photo, poster: m.poster, crest: m.crest, team: m.team, season: m.season, art: m.art,
    bought: `${fmtDate(dayOf(inDays - 30 - i))} · ${1 + (i % 11)}:${i % 2 ? "40" : "15"} PM`,
    ...(past ? { state: "attended" as const } : {}),
  };
}
EVENTS.push(...UPCOMING.map(([d, m], i) => mk(d, i, false, m)), ...MORE_PAST.map((d, i) => mk(d, i, true, PAST_KINDS[i % PAST_KINDS.length])));

export function ticketsFor(e: WalletEvent): WalletTicket[] {
  if (e.live) return e.live.tickets;
  return e.seats.map((n, i) => ({
    seat: `${e.row} · Seat ${n}`,
    code: `BT-${e.id.toUpperCase()}-4407-${100 + i}`,
    no: n,
  }));
}

export function orderFor(e: WalletEvent) {
  if (e.live) return e.live.order;
  return [
    { k: "Order number", v: `BT-${e.id.toUpperCase()}-8021` },
    { k: "Purchased", v: e.bought },
    { k: "Total paid", v: e.total },
    { k: "Delivery", v: "Mobile entry" },
  ];
}

/** A stable, scannable-looking QR matrix from a seed (demo only, not a real code). */
export function qrMatrix(seed: string): { n: number; on: boolean[] } {
  const N = 25;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  let r = h >>> 0;
  const rnd = () => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return r / 4294967296; };
  const g: boolean[][] = Array.from({ length: N }, () => Array.from({ length: N }, () => rnd() > 0.5));
  const finder = (ox: number, oy: number) => {
    for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) {
      const yy = oy + y, xx = ox + x;
      if (yy < 0 || xx < 0 || yy >= N || xx >= N) continue;
      const inside = x >= 0 && x < 7 && y >= 0 && y < 7;
      const edge = x === 0 || y === 0 || x === 6 || y === 6;
      const core = x > 1 && x < 5 && y > 1 && y < 5;
      g[yy][xx] = inside && (edge || core);
    }
  };
  finder(0, 0); finder(N - 7, 0); finder(0, N - 7);
  for (let i = 8; i < N - 8; i++) { g[6][i] = i % 2 === 0; g[i][6] = i % 2 === 0; }
  return { n: N, on: g.flat() };
}

export function countdownLabel(inDays: number) {
  if (inDays === 0) return "Tonight";
  if (inDays < 0) return `${Math.abs(inDays)} days ago`;
  if (inDays === 1) return "Tomorrow";
  return `In ${inDays} days`;
}

export type Transfer = { /** the team this belongs to (shown in that team's account) */ team?: string; id: string; to?: string; from?: string; title: string; seat: string; on: string; status: "pending" | "claimed" | "cancelled";
  /** What is being sent. Left out, it is tickets. */
  kind?: "ticket" | "package" | "pass";
  /** The person or group the sender is acting for. */
  behalf?: string;
  /** Demo: the server answers this row's accept or cancel with this error. */
  fail?: "claimed" | "tech" };

export const SENT_DEFAULT: Transfer[] = [
  { id: "s4", team: "nm-state", to: "d.salas@gmail.com", title: "Aggies vs. Mercyhurst", seat: "Sec 112 · Row 18 · Seat 8", on: onLong(7), status: "claimed" },
  { id: "s1", to: "m.ortega@gmail.com", title: "Niagara IceDogs vs North Bay Battalion", seat: "Sec 109 · Row A · Seat 11", on: onLong(8), status: "pending" },
  { id: "s3", to: "late.claimer@gmail.com", title: "Houston Bulls vs. Shreveport Mudbugs", seat: "Sec 102 · Row H · Seat 7", on: onLong(-3), status: "pending", fail: "claimed" },
  { id: "s2", to: "rach.venneri@gmail.com", title: "Des Moines Buccaneers vs. Cedar Rapids Roughriders", seat: "Sec 104 · Row C · Seat 6", on: onLong(-75), status: "claimed" },
];
export const RECEIVED: Transfer[] = [
  { id: "r2", from: "sam.okafor@gmail.com", title: "North Iowa Bulls vs. Minnesota Vulcans", seat: "Sec 113 · Row F · Seats 5–6", on: "Today", status: "pending", behalf: "the Okafor family" },
  { id: "r4", team: "nm-state", from: "alex.m@gmail.com", title: "Aggie Football Season Seats", seat: "6 games · Sec 112 · Row 18 · Seats 7–8", on: "Today", status: "pending", kind: "package" },
  { id: "r5", team: "nm-state", from: "member.services@aggieclub.org", title: "Aggie Club Access Pass", seat: "3 games · Club entry", on: "Yesterday", status: "pending", kind: "pass", behalf: "Aggie Club" },
  { id: "r3", team: "nm-state", from: "priya.n@gmail.com", title: "Aggies vs. Western Kentucky", seat: "Sec 120 · Row 9 · Seat 14", on: "Yesterday", status: "pending", fail: "claimed" },
  { id: "r1", from: "dad@reyesfamily.com", title: "Houston Bulls vs. Shreveport Mudbugs", seat: "Sec 102 · Row H · Seat 8", on: onLong(-45), status: "claimed" },
];

export const BUYER_EMAIL = "jordan.reyes@gmail.com";
export const BUYER_NAME = "Jordan Reyes";


/** Availability of an event's tickets, shared by the runway, the pass and the detail views. */
export function availability(e: WalletEvent): { label: string; color: "success" | "warning" | "neutral" | "info" } {
  if (e.state === "transferred") return { label: "Transferred", color: "info" };
  if (e.past || e.state === "attended") return { label: "Attended", color: "neutral" };
  if (e.inDays === 0) return { label: "Tonight", color: "success" };
  return { label: "Upcoming", color: "warning" };
}

export type WalletGame = { id: string; title: string; date: string; seat: string; state: "upcoming" | "attended" | "transferred"; /** the real check-in code, on the signed-in pages */ code?: string; /** the seat the code belongs to, when the row names several */ codeSeat?: string; /** who a sent game went to (an email address) */ to?: string };
export type WalletPackage = { team?: string; id: string; name: string; venue: string; season: string; tone: WalletTone; initials: string; games: WalletGame[]; transferred?: boolean; /** the real picture, on the signed-in pages */ image?: string };
export type WalletVoucher = { id: string; label: string; redeemed?: string; /** the 6-digit code the box office scans or types; a real account sends its own */ code?: string };
export type WalletFlex = { team?: string; id: string; name: string; blurb: string; venue: string; vouchers: WalletVoucher[] };
export type WalletPassCard = {
  team?: string; id: string; name: string; season: string; status: "active" | "transferred"; bg: string; fg: string; code: string; cover?: string;
  games: WalletGame[];
};

export const PACKAGES: WalletPackage[] = [
  {
    id: "season", team: "nm-state", name: "Aggie Football Season Seats", venue: "Aggie Memorial Stadium", season: "2026 season", tone: "feature", initials: "AF",
    games: [
      { id: "g2", title: "vs. Mercyhurst", date: wd(44), seat: "Sec 112 · Row 18 · Seats 7–8", state: "upcoming" },
      { id: "g3", title: "vs. New Mexico", date: wd(65), seat: "Sec 112 · Row 18 · Seats 7–8", state: "upcoming" },
      { id: "g4", title: "vs. Western Kentucky", date: wd(70), seat: "Sec 112 · Row 18 · Seats 7–8", state: "transferred", to: "d.salas@gmail.com" },
      { id: "g5", title: "vs. Jax State", date: wd(97), seat: "Sec 112 · Row 18 · Seats 7–8", state: "upcoming" },
      { id: "g6", title: "vs. Liberty", date: wd(107), seat: "Sec 112 · Row 18 · Seats 7–8", state: "upcoming" },
      { id: "g7", title: "vs. Delaware", date: wd(121), seat: "Sec 112 · Row 18 · Seats 7–8", state: "upcoming" },
    ],
  },
  {
    id: "partial", name: "Houston Bulls Weekend Pack", venue: "Deep South Ice & Sports Complex", season: "2026–27 season", tone: "seat", initials: "HB", transferred: true,
    games: [
      { id: "p1", title: "vs. Shreveport Mudbugs", date: wd(29), seat: "Sec 102 · Row H · Seats 7–8", state: "transferred" },
      { id: "p2", title: "vs. Shreveport Mudbugs", date: wd(36), seat: "Sec 102 · Row H · Seats 7–8", state: "transferred" },
    ],
  },
];

export const FLEX_PACKS: WalletFlex[] = [
  {
    id: "pick4", team: "nm-state", name: "Aggie Pick-4 Flex Pack", blurb: "Redeem any four home games", venue: "Aggie Memorial Stadium",
    vouchers: [
      { id: "v1", label: "Voucher 1", redeemed: `${wd(-30)} · vs. Sam Houston` },
      { id: "v2", label: "Voucher 2", redeemed: `${wd(-9)} · vs. Tarleton` },
      { id: "v3", label: "Voucher 3", code: "482913" },
      { id: "v4", label: "Voucher 4", code: "239487" },
    ],
  },
  { id: "pick2", name: "IceDogs Pick-2 Flex Pack", blurb: "Redeem any two weeknight games", venue: "Meridian Centre", vouchers: [
    { id: "w1", label: "Voucher 1", redeemed: `${wd(-37)} · vs Brantford Bulldogs` },
    { id: "w2", label: "Voucher 2", redeemed: `${wd(-16)} · vs North Bay Battalion` },
  ] },
];

export const ACCESS_PASSES: WalletPassCard[] = [
  {
    id: "club", team: "nm-state", name: "Aggie Club Access Pass", season: "2026 season", status: "active", bg: "#5c0025", fg: "#ffffff", code: "BT-PASS-AGCLUB-7741", cover: "/nmstate/aggie-country-pass.png",
    games: [
      { id: "a1", title: "vs. Sam Houston", date: wd(-20), seat: "Club entry", state: "attended" },
      { id: "a2", title: "vs. Texas State", date: wd(79), seat: "Club entry", state: "upcoming" },
      { id: "a3", title: "vs. UTEP", date: wd(93), seat: "Club entry", state: "upcoming" },
    ],
  },
  {
    id: "lot", name: "Tailgate Lot Pass", season: "2026 season", status: "transferred", bg: "#1b2a41", fg: "#ffffff", code: "BT-PASS-LOT-2210",
    games: [{ id: "l1", title: "vs. Texas State", date: wd(79), seat: "Lot C", state: "transferred" }],
  },
];

export type WalletListing = {
  id: string; title: string; seat: string; qty: number; price: number; status: "active" | "sold" | "expired";
  on: string; soldTo?: string; payout?: number;
};
export const LISTINGS_DEFAULT: WalletListing[] = [
  { id: "l1", title: "Niagara IceDogs vs North Bay Battalion", seat: "Sec 109 · Row A · Seat 11", qty: 1, price: 42, status: "active", on: onShort(8) },
  { id: "l2", title: "Houston Bulls vs. Shreveport Mudbugs", seat: "Sec 102 · Row H · Seat 8", qty: 1, price: 95, status: "sold", on: onShort(-11), soldTo: "t***@gmail.com", payout: 85.5 },
  { id: "l3", title: "Des Moines Buccaneers vs. Cedar Rapids Roughriders", seat: "Sec 104 · Row C · Seat 5", qty: 1, price: 60, status: "expired", on: onShort(-68) },
];

/** Every demo outcome is logged here and to the console: window.__walletDemo.log */
export function demoLog(kind: string, detail: Record<string, unknown>) {
  const entry = { kind, at: new Date().toISOString(), ...detail };
  if (typeof window === "undefined") return;
  const w = window as unknown as { __walletDemo?: { log: unknown[] } };
  (w.__walletDemo ??= { log: [] }).log.push(entry);
  console.info("[wallet-demo]", entry);
}

/** The picture that stands for an event in a list: its opponent's crest, else its photo. */
/* The same picture lookup as Browse (app/browse/BrowseStudio.tsx), so an event wears the same image in both places. */
export const imageFor = (t: string) => {
  const s = t.toLowerCase();
  if (s.includes("raptor")) return "/cases/buccaneers.jpg";
  if (s.includes("nm state") || s.includes("aggie")) return "/cases/nmstate.jpg";
  if (s.includes("icedogs") || s.includes("niagara")) return "/cases/icedogs.jpg";
  return null;
};
export const thumbOf = (e: WalletEvent) => e.art ?? (e.live ? e.photo ?? imageFor(e.title) : imageFor(e.title)) ?? e.photo ?? undefined; /* a sample event with no matchup art still shows its own photo */
/** the calendar day of an event: a real one carries it, a sample one counts from the sample "today" */
export const dayFor = (e: WalletEvent) => (e.dayIso ? new Date(e.dayIso) : dayOf(e.inDays));


/* Client demo: a ticket bought in the demo checkout is kept in this browser and shows up first in the wallet (reset with ?reset on the wallet). */
const DEMO_KEY = "bt-demo-orders";
export type DemoOrder = { title: string; day: string; date: string; time: string; doors: string; venue: string; city: string; row: string; seats: string[]; total: string; art?: string; team?: string };
export function recordDemoOrder(o: DemoOrder) {
  if (process.env.NEXT_PUBLIC_DEMO !== "true" || typeof localStorage === "undefined") return;
  const all: DemoOrder[] = JSON.parse(localStorage.getItem(DEMO_KEY) || "[]");
  localStorage.setItem(DEMO_KEY, JSON.stringify([o, ...all].slice(0, 6)));
}
if (process.env.NEXT_PUBLIC_DEMO === "true" && typeof localStorage !== "undefined") {
  if (new URLSearchParams(location.search).has("reset")) localStorage.removeItem(DEMO_KEY);
  const mine: DemoOrder[] = JSON.parse(localStorage.getItem(DEMO_KEY) || "[]");
  EVENTS.unshift(...mine.map((o, i): WalletEvent => ({ id: `demo-${i}-${o.title}`, past: false, inDays: 1 + i, title: o.title, date: o.date, time: o.time, doors: o.doors, venue: o.venue, city: o.city, address: `${o.venue}, ${o.city}`, tone: "navy", initials: o.title.split(" ").filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join(""), kind: "Single game", row: o.row, seats: o.seats, total: o.total, bought: "Just now", art: o.art, team: o.team })));
}

/* The signed-in pages put real orders where the sample ones are, so the wallet's own lists and sheets (which read these arrays) show them without being rebuilt. The sample data
   comes back when those pages close. */
const SAMPLE = { events: [...EVENTS], packages: [...PACKAGES], flex: [...FLEX_PACKS], passes: [...ACCESS_PASSES] };
export function setWalletData(d: { events: WalletEvent[]; packages: WalletPackage[]; flex: WalletFlex[]; passes: WalletPassCard[] }) {
  EVENTS.splice(0, EVENTS.length, ...d.events); PACKAGES.splice(0, PACKAGES.length, ...d.packages); FLEX_PACKS.splice(0, FLEX_PACKS.length, ...d.flex); ACCESS_PASSES.splice(0, ACCESS_PASSES.length, ...d.passes);
}
export function resetWalletData() {
  setWalletData(SAMPLE);
}
/** Browse's monogram: the first letters of the venue's words, for a row with no picture. */
export const monogram = (n: string) => n.split(" ").filter((w) => /^[A-Za-z]/.test(w)).slice(0, 3).map((w) => w[0].toUpperCase()).join("");
export type Sport = "Baseball" | "Hockey" | "Football" | "Soccer" | "Basketball" | "Music" | "Other";
export function sportOf(e: WalletEvent): Sport {
  const t = `${e.title} ${e.venue}`.toLowerCase();
  if (/raptor|hawks|baseball/.test(t)) return "Baseball";
  if (/icedogs|hockey/.test(t)) return "Hockey";
  if (/soccer/.test(t)) return "Soccer";
  if (/basketball|pan american/.test(t)) return "Basketball";
  if (/aggies|football|stadium/.test(t)) return "Football";
  if (/neon|summer nights|live/.test(t)) return "Music";
  return "Other";
}
