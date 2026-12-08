import {
  acceptIncomingTransfers, cancelMyTransfers, createListing, createTicketTransfer, getAvailableFunds, getBankAccount, getIncomingTransfers, getMyAccessPasses, getMyEvents,
  downloadApplePass, downloadGooglePass, getGuestList, getMyListings, getMyReceivedTransfers, getMySentTransfers, getMyUpcomingOrders, removeMyListings, updateMyListings, createBankAccount, removeBankAccount, updatePersonalDetails,
} from "@/lib/api";
import { getSession, setSession, type AuthUser } from "@/lib/auth";
import { downloadBlobPass } from "@/lib/wallet";
import { type AccessPassLike, type EventLike, type OrderLike, type TicketLike, seatLabel, strapiAttr, strapiRel, unwrapList } from "@/lib/wallet";
import { type ActivityRow, type Payout, type Gift, setMoneyData, type BankState } from "@/lib/walletMoneyDemo";
import { BASE_MS, setWalletData, type Transfer, type WalletEvent, type WalletListing } from "@/lib/walletDemo";
import { toWalletEvent, toWalletPackage, toWalletPass } from "@/lib/walletReal";

/* The wallet is one design with two sources: sample data (the demo, /wallet?demo) and the buyer's real account. This is the real one. It reads every endpoint the old pages used and puts
   the answers in the shapes the wallet's screens already read, and it holds the actions those screens call (send, sell, cancel, accept, edit, remove, rename). Nothing here draws anything. */

export type LiveSnapshot = {
  sent: Transfer[]; received: Transfer[]; listings: WalletListing[]; bank: BankState; funds: number;
  name: string; email: string; phone?: string; since?: string; hasEvents: boolean;
};

/** the wallet screens ask this to decide between the real call and the demo's pretend one */
export const live = { on: false, bankLast4: undefined as string | undefined };

const msg = (err: unknown, fallback: string) => {
  const e = err as { response?: { data?: { error?: { message?: string }; message?: string } }; message?: string };
  return e?.response?.data?.error?.message || e?.response?.data?.message || fallback;
};
export const failure = msg;

const day = (iso?: string) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(+d) ? new Intl.DateTimeFormat("en-US", { month: "short", day: "2-digit", year: "numeric" }).format(d) : "";
};
/** a date counted from the wallet's sample "today", so the lists that print dates from a day count print the real one */
const sinceBase = (iso?: string) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(+d) ? Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - BASE_MS) / 864e5) : 0;
};

function transferOf(raw: unknown, kind: "sent" | "received"): Transfer {
  const t = strapiAttr<Record<string, unknown>>(raw);
  const event = strapiRel<{ name?: string }>(t.event);
  const tickets = strapiRel<TicketLike[]>(t.tickets);
  const list = Array.isArray(tickets) ? tickets : [];
  const status = String(t.status || "pending").toLowerCase();
  return {
    id: String(t.id), title: event?.name || "Tickets", seat: list.map((k) => seatLabel(k)).join(", ") || `${list.length} tickets`, on: day(t.createdAt as string),
    ...(kind === "sent" ? { to: String(t.emailAddressToUser || "") } : { from: String(t.fromUserEmail || "") }),
    status: /cancel/.test(status) ? "cancelled" : status === "pending" || status === "new" ? "pending" : "claimed",
  };
}

export async function loadLiveWallet(user: AuthUser): Promise<LiveSnapshot> {
  const email = String(user.email || "");
  const [eventsRes, passesRes, sentRes, recvRes, incomingRes, listingsRes, ordersRes, bankRes, fundsRes, guestRes] = await Promise.all([
    getMyEvents().catch(() => ({ data: [] })), getMyAccessPasses("organizer").catch(() => ({ data: [] })),
    getMySentTransfers(email, 1).catch(() => ({ data: [] })), getMyReceivedTransfers(email, 1).catch(() => ({ data: [] })), getIncomingTransfers().catch(() => ({ data: [] })),
    getMyListings().catch(() => ({ data: [] })), getMyUpcomingOrders().catch(() => ({ data: [] })), getBankAccount().catch(() => ({ data: null })), getAvailableFunds().catch(() => ({ data: [] })),
    user.phoneNumber ? getGuestList(encodeURIComponent(String(user.phoneNumber))).catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
  ]);

  /* tickets: games, packages, passes */
  const orders = unwrapList<OrderLike>(eventsRes.data);
  const games: WalletEvent[] = [];
  for (const o of orders) {
    if (o?.package || !o?.event || !(o.tickets?.length ?? 0)) continue;
    games.push(toWalletEvent(o.event, o, o.tickets!));
  }
  /* guest passes: tickets a host was given by phone number. They sit in the same list as bought tickets, with the same sheet and codes, marked as guest passes and not sendable. */
  type GuestList = { eventId?: string; event?: EventLike; guest_passes?: TicketLike[] };
  for (const g of unwrapList<GuestList>(guestRes.data)) {
    if (!g?.event || !(g.guest_passes?.length ?? 0)) continue;
    const w = toWalletEvent(g.event, { id: `guest-${g.event.uuid ?? g.eventId ?? ""}` } as OrderLike, g.guest_passes!);
    w.guest = true; w.kind = "Guest pass"; w.badges = ["Guest pass"]; w.orderId = undefined; w.total = ""; w.bought = "";
    if (w.live) w.live.order = [{ k: "Type", v: "Guest passes" }, { k: "Passes", v: String(g.guest_passes!.length) }];
    games.push(w);
  }
  const packages = orders.filter((o) => o?.package).map((o) => {
    const rows = (o.package!.events || []).map((event: EventLike) => ({ event, tickets: (o.tickets || []).filter((t) => (t.eventUUID || t.eventId) === event.uuid) }));
    return toWalletPackage(o.package!, rows, String(o.id));
  });
  const passes = unwrapList<AccessPassLike>((passesRes.data as { data?: unknown })?.data ?? passesRes.data).map(toWalletPass);
  setWalletData({ events: games, packages, flex: [], passes });

  /* transfers: what you sent, what was sent to you (the incoming ones that are still waiting are the ones Accept works on) */
  const sent = unwrapList((sentRes.data as { data?: unknown })?.data ?? sentRes.data).map((r) => transferOf(r, "sent"));
  const received = unwrapList((recvRes.data as { data?: unknown })?.data ?? recvRes.data).map((r) => transferOf(r, "received"));
  for (const i of unwrapList<{ id: number | string; event?: EventLike; tickets?: TicketLike[]; fromUserEmail?: string; status?: string }>(incomingRes.data)) {
    if (received.some((r) => r.id === String(i.id))) continue;
    received.push({ id: String(i.id), from: i.fromUserEmail, title: i.event?.name || "Tickets", seat: (i.tickets || []).map((k) => seatLabel(k)).join(", ") || `${i.tickets?.length ?? 0} tickets`, on: "", status: "pending" });
  }

  /* listings */
  type L = { id: number | string; status?: string; askingPrice?: number; payout?: number; quantity?: number; createdAt?: string; event?: EventLike | null; tickets?: TicketLike[] };
  const rawListings = unwrapList<L>(listingsRes.data);
  const listings: WalletListing[] = rawListings.filter((l) => l.status === "new" || l.status === "complete" || l.status === "expired").map((l) => ({
    id: String(l.id), title: l.event?.name || "Tickets", seat: (l.tickets || []).map((k) => seatLabel(k)).join(", ") || `${l.quantity ?? 1} tickets`, qty: l.quantity ?? (l.tickets?.length || 1),
    price: l.askingPrice ?? 0, status: l.status === "new" ? "active" : l.status === "complete" ? "sold" : "expired", on: day(l.createdAt), ...(l.status === "complete" && l.payout != null ? { payout: l.payout } : {}),
  }));

  /* money: what you paid, what you sold for, what is waiting to pay out */
  const activity: ActivityRow[] = [
    ...unwrapList<OrderLike>(ordersRes.data).map<ActivityRow>((o, i) => ({ id: `o${o.id ?? i}`, kind: o.package ? "purchase" : "purchase", title: o.event?.name || o.package?.name || "Order", inDays: sinceBase(o.createdAt), amount: -(Number(o.total) || 0) })),
    ...rawListings.filter((l) => l.status === "complete").map<ActivityRow>((l) => ({ id: `r${l.id}`, kind: "resale", title: l.event?.name || "Resale", inDays: sinceBase(l.createdAt), amount: l.payout ?? l.askingPrice ?? 0 })),
  ].sort((a, b) => b.inDays - a.inDays);
  const payouts: Payout[] = rawListings.filter((l) => l.status === "complete").map((l) => {
    const past = l.event?.start ? +new Date(l.event.start) < Date.now() : false;
    return { id: `p${l.id}`, title: l.event?.name || "Resale", amount: l.payout ?? l.askingPrice ?? 0, status: past ? "deposited" : "hold", note: past ? "Deposited to your bank account." : "Held until the event ends, then deposited to your bank." };
  });
  const gifts: Gift[] = [];
  setMoneyData(activity, payouts, gifts);
  const bankData = bankRes.data as { external_accounts?: { data?: { last4?: string }[] }; charges_enabled?: boolean; payouts_enabled?: boolean } | null;
  live.bankLast4 = bankData?.external_accounts?.data?.[0]?.last4;
  const funds = unwrapList<{ payout?: number }>(fundsRes.data).reduce((a, d) => a + (d.payout || 0), 0);

  const name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  return { sent, received, listings, bank: !bankData?.external_accounts ? "none" : bankData.charges_enabled && bankData.payouts_enabled ? "linked" : "incomplete", funds, name, email, phone: user.phoneNumber ? String(user.phoneNumber) : undefined, since: typeof user.createdAt === "string" ? String(new Date(user.createdAt).getFullYear()) : undefined, hasEvents: games.length + packages.length + passes.length > 0 };
}

/* ---------- actions ---------- */

const rawOf = (e: WalletEvent) => e.live?.raw as { event: EventLike; order: OrderLike | null; tickets: TicketLike[] } | undefined;

export async function sendTransfer(e: WalletEvent, ticketNos: string[], to: string) {
  const raw = rawOf(e);
  if (!raw?.order?.id) throw new Error("We couldn't find this order.");
  const ids = raw.tickets.filter((t) => ticketNos.includes(String(t.id))).map((t) => t.id!);
  await createTicketTransfer({ email: to.trim(), orderId: raw.order.id, event: raw.event, ticketIds: ids, eventUUID: raw.event.uuid });
}

export async function sellTickets(e: WalletEvent, ticketNos: string[], price: number) {
  const raw = rawOf(e);
  if (!raw?.order) throw new Error("We couldn't find this order.");
  const selected = raw.tickets.filter((t) => ticketNos.includes(String(t.id)));
  const first = selected[0];
  await createListing({
    tickets: selected, quantity: selected.length, askingPrice: price, event: raw.event, fromOrder: raw.order.id, type: first?.generalAdmission ? "GA" : "SEATED",
    ...(first?.rowId && first?.sectionId ? { rowId: first.rowId, sectionId: first.sectionId, sectionNumber: first.sectionNumber, rowNumber: first.rowNumber } : {}),
  });
}

export const cancelTransfer = (id: string) => cancelMyTransfers({ data: { transferId: id } });
export const acceptTransfer = (id: string) => acceptIncomingTransfers({ transferId: id });
export const removeListing = (id: string) => removeMyListings(id);
export const repriceListing = (id: string, price: number) => updateMyListings(id, { askingPrice: price });

export async function renameUser(name: string) {
  const [firstName, ...rest] = name.trim().split(/\s+/);
  const lastName = rest.join(" ");
  const session = getSession();
  const res = await updatePersonalDetails({ data: { firstName, lastName, email: session?.user?.email } });
  if (session && res.data) {
    const next = (res.data as { user?: AuthUser }).user || (res.data as AuthUser);
    setSession({ ...session, user: { ...session.user, ...(next as object), firstName, lastName } });
  }
}

/** Adds the seat shown (or every seat of the order) to Apple or Google Wallet. */
export async function addToPhoneWallet(e: WalletEvent, seat: number, kind: "apple" | "google", count: number) {
  const raw = rawOf(e);
  if (!raw) throw new Error("We couldn't find this ticket.");
  const list = count > 1 ? raw.tickets : raw.tickets[seat] ? [raw.tickets[seat]] : [];
  for (const t of list) {
    if (kind === "apple") {
      const res = await downloadApplePass({ event: raw.event, obj: t });
      await downloadBlobPass(res.data as Blob, "event.pkpass");
    } else {
      const res = await downloadGooglePass({ event: raw.event, ticket: t });
      const link = typeof res.data === "string" ? res.data : (res.data as { url?: string; data?: { url?: string } })?.url || (res.data as { data?: { url?: string } })?.data?.url;
      if (!link) throw new Error("Could not open Google Wallet.");
      window.open(link, "_blank", "noopener,noreferrer");
    }
  }
}

/** Opens the page where the buyer links (or finishes linking) the bank account their payouts go to. */
export async function linkBank() {
  const res = await createBankAccount({});
  const link = (res.data as { link?: string })?.link;
  if (!link) throw new Error("We couldn't open the bank setup. Please try again.");
  window.open(link, "_blank", "noopener,noreferrer");
}
export const unlinkBank = () => removeBankAccount();
