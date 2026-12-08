import { imageUrl } from "@/lib/helpers";
import { monogram, type WalletEvent, type WalletGame, type WalletPackage, type WalletPassCard } from "@/lib/walletDemo";
import { type AccessPassLike, type EventLike, type OrderLike, type TicketLike, eventImage, seatLabel } from "@/lib/wallet";

/* The signed-in pages hold real orders; the wallet's pack and pass pages read the wallet's own shapes. These put the one in the other, so the real pages are the wallet's design. */

const day = (e: EventLike) => {
  const d = e.start ? new Date(e.start) : null;
  return d && !Number.isNaN(+d) ? new Intl.DateTimeFormat("en-US", { timeZone: e.venue?.timezone || undefined, weekday: "short", month: "short", day: "2-digit" }).format(d) : "";
};
const byStart = (a: EventLike, b: EventLike) => new Date(a.start || 0).getTime() - new Date(b.start || 0).getTime();

export function toWalletPass(pass: AccessPassLike): WalletPassCard {
  const seat = seatLabel(pass);
  const games: WalletGame[] = [...(pass.events || [])].sort(byStart).map((e, i) => ({
    id: e.uuid || `g${i}`, title: e.name || "Event", date: day(e), seat: seat !== "Ticket" ? seat : "Access pass", state: e.status === "complete" ? "attended" : "upcoming", code: pass.checkInCode,
  }));
  return {
    id: pass.uuid || "pass", name: pass.name || "Access pass", season: pass.type === "organizer" ? "All-access pass" : "Season pass", status: "active",
    bg: pass.backgroundColor || "#0a2747", fg: pass.fontColor || "#ffffff", code: String(pass.checkInCode ?? pass.uuid ?? "pass"),
    cover: pass.artwork ? imageUrl(pass.artwork) : undefined, games,
  };
}

export function toWalletPackage(pkg: NonNullable<OrderLike["package"]>, rows: { event: EventLike; tickets: TicketLike[] }[], id: string): WalletPackage {
  const sorted = [...rows].sort((a, b) => byStart(a.event, b.event));
  const first = sorted[0]?.event.start ? new Date(sorted[0].event.start).getFullYear() : null;
  const games: WalletGame[] = sorted.map(({ event, tickets }, i) => ({
    id: event.uuid || `g${i}`, title: event.name || "Event", date: day(event),
    seat: tickets.length === 0 ? "Not included" : tickets.length > 1 ? `${seatLabel(tickets[0])} +${tickets.length - 1} more` : seatLabel(tickets[0]),
    state: event.status === "complete" ? "attended" : "upcoming",
    code: tickets[0]?.checkInCode ? String(tickets[0].checkInCode) : undefined,
    codeSeat: tickets[0] ? seatLabel(tickets[0]) : undefined,
  }));
  return {
    id, name: pkg.name || "Season package", venue: pkg.venue?.name || pkg.organization?.name || "", season: first ? `${first} season` : "Season package",
    tone: "navy", initials: monogram(pkg.name || "Package") || "BT", games, image: pkg.image ? imageUrl(pkg.image) : undefined,
  };
}

/** One event of a real order, in the shape the wallet's lists and its event page read. */
export function toWalletEvent(event: EventLike, order: OrderLike | null, tickets: TicketLike[]): WalletEvent {
  const tz = event.venue?.timezone || undefined;
  const start = event.start ? new Date(event.start) : null;
  const ok = (d: Date | null) => !!d && !Number.isNaN(+d);
  const fmt = (d: Date | null, o: Intl.DateTimeFormatOptions) => (ok(d) ? new Intl.DateTimeFormat("en-US", { timeZone: tz, ...o }).format(d!) : "");
  const time = event.display_start_time === false ? "" : fmt(start, { hour: "numeric", minute: "2-digit" });
  const doorsAt = event.realDoorsOpen || event.doorsOpen;
  const doors = doorsAt ? fmt(new Date(doorsAt), { hour: "numeric", minute: "2-digit" }) || time : time;
  const addr = event.venue?.address?.[0];
  const city = [addr?.city, addr?.state].filter(Boolean).join(", ");
  const part = (t: string) => Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, [t]: "numeric" } as Intl.DateTimeFormatOptions).format(start!));
  const dayIso = ok(start) ? new Date(Date.UTC(part("year"), part("month") - 1, part("day"))).toISOString() : undefined;
  const midnight = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const inDays = ok(start) ? Math.round((Date.UTC(part("year"), part("month") - 1, part("day")) - midnight(new Date())) / 864e5) : 0;
  const past = event.status === "complete" || inDays < 0;
  const list = tickets.map((t, i) => ({ seat: seatLabel(t) || "Ticket", code: String(t.checkInCode ?? t.uuid ?? t.id ?? `ticket-${i}`), no: String(t.id ?? i) }));
  const paid = typeof order?.total === "number" ? `$${(order.total / (order.total > 5000 ? 100 : 1)).toFixed(2)}` : "";
  const created = order?.createdAt ? new Date(order.createdAt) : null;
  const bought = ok(created) ? `${fmt(created, { weekday: "short", month: "short", day: "numeric" })} · ${fmt(created, { hour: "numeric", minute: "2-digit" })}` : "";
  return {
    id: `${order?.id ?? "o"}-${event.uuid ?? "e"}`, orderId: order?.id != null ? String(order.id) : undefined, eventUuid: event.uuid, dayIso, past, inDays,
    title: event.name ?? "Event", date: fmt(start, { weekday: "short", month: "short", day: "numeric", year: "numeric" }), time: time || "TBA", doors: doors || time || "TBA",
    venue: event.venue?.name ?? "", city, address: [event.venue?.name, city].filter(Boolean).join(", "), tone: "navy",
    initials: monogram((event.name ?? "Event").replace(/\bvs\.?\b.*$/i, "").trim() || "Event") || "BT", kind: "Event",
    row: list[0]?.seat.replace(/ · Seat .+$/, "") ?? "", seats: list.map((k, i) => k.seat.match(/Seat (.+)$/)?.[1] ?? String(i + 1)), total: paid, bought,
    photo: event.image ? eventImage(event) : undefined,
    live: {
      raw: { event, order, tickets },
      tickets: list,
      order: [
        { k: "Order number", v: String(order?.orderId ?? order?.id ?? "") },
        ...(bought ? [{ k: "Purchased", v: bought }] : []),
        ...(paid ? [{ k: "Total paid", v: paid }] : []),
        { k: "Tickets", v: String(list.length) },
      ].filter((r) => r.v),
    },
  };
}
