import moment from "moment-timezone";
import type { BrandingOrganization, OrgBranding } from "@/lib/branding";
import {
  dateChip,
  formatEventWhen,
  imageUrl,
  toIanaTimezone,
  type ApiImage,
} from "@/lib/helpers";

export type VenueLike = {
  name?: string;
  timezone?: string;
  image?: ApiImage | ApiImage[];
  address?: { city?: string; state?: string }[];
};

export type EventLike = {
  id?: number | string;
  uuid?: string;
  name?: string;
  start?: string;
  end?: string;
  status?: string;
  doorsOpen?: string;
  realDoorsOpen?: string;
  display_start_time?: boolean;
  image?: ApiImage;
  venue?: VenueLike & {
    data?: { attributes?: VenueLike | null } | null;
  };
  enableTransfers?: boolean;
  enableResale?: boolean;
  resaleMinimum?: number;
  resaleMinimumPercent?: number;
  secondaryServiceFeeSeller?: number;
  organization?:
    | (BrandingOrganization & {
        email_logo?: ApiImage;
        category?: { name?: string };
      })
    | null;
  branding?: OrgBranding | null;
  category?: { name?: string };
  categoryName?: string;
  attractions?: { name?: string; artwork?: ApiImage }[];
  summary?: string;
  scanned?: boolean;
  checkedIn?: boolean;
  wasScanned?: boolean;
};

export type TicketLike = {
  id?: number | string;
  uuid?: string;
  checkInCode?: string;
  sectionNumber?: string | number;
  rowNumber?: string | number;
  seatNumber?: string | number;
  generalAdmission?: boolean;
  eventId?: string;
  eventUUID?: string;
  cost?: number | string;
  on_sale_status?: string;
  [key: string]: unknown;
};

export type OrderLike = {
  id?: number | string;
  orderId?: string;
  uuid?: string;
  createdAt?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  users_permissions_user?: {
    firstName?: string;
    lastName?: string;
  } | null;
  user?: { firstName?: string; lastName?: string } | null;
  total?: number | string;
  /** Purchase origin; wallet inventory is intentionally not filtered by it. */
  source?: "website" | "box_office" | "ticket_assignment" | string;
  /** Group that bought the order, printed on the ticket PDF when set. */
  purchasedByOrganizationName?: string | null;
  box_office?: boolean;
  event?: EventLike | null;
  package?: {
    uuid?: string;
    name?: string;
    image?: ApiImage;
    venue?: VenueLike;
    organization?: { name?: string };
    events?: EventLike[];
  } | null;
  tickets?: TicketLike[];
  originalTickets?: TicketLike[];
  flex_pack?: {
    uuid?: string;
    id?: number | string;
    name?: string;
    image?: ApiImage;
    organization?: { name?: string };
    venue?: { name?: string };
    start?: string;
    end?: string;
  } | null;
  vouchers?: {
    code?: string;
    status?: string;
    flex_pack?: {
      uuid?: string;
      id?: number | string;
      name?: string;
      image?: ApiImage;
      organization?: { name?: string };
      start?: string;
      end?: string;
    };
  }[];
  timezone?: string;
  details?: Record<string, unknown>;
  [key: string]: unknown;
};

export type IncomingTransfer = {
  id: number | string;
  event?: EventLike;
  tickets?: TicketLike[];
  status?: string;
  fromUserEmail?: string;
  emailAddressToUser?: string;
};

export type AccessPassLike = {
  uuid?: string;
  name?: string;
  type?: string;
  status?: string;
  checkInCode?: string;
  sectionNumber?: string | number;
  rowNumber?: string | number;
  seatNumber?: string | number;
  generalAdmission?: boolean;
  artwork?: ApiImage;
  backgroundColor?: string;
  fontColor?: string;
  primaryColor?: string;
  orderId?: string;
  order?: { orderId?: string };
  package?: {
    name?: string;
    image?: ApiImage;
    events?: EventLike[];
  };
  /** Pass holder, used for the card name when the order has no name saved. */
  email?: string;
  events?: EventLike[];
  [key: string]: unknown;
};

export function unwrapAccessPassRecord(payload: unknown): AccessPassLike | null {
  if (!payload || typeof payload !== "object") return null;
  const root = payload as Record<string, unknown>;
  const nested = root.data;
  if (nested && typeof nested === "object") {
    const data = nested as Record<string, unknown>;
    if (data.data && typeof data.data === "object") {
      return data.data as AccessPassLike;
    }
    return data as AccessPassLike;
  }
  return root as AccessPassLike;
}

export function extractAccessPassPackageImage(
  pass?: AccessPassLike | null,
): ApiImage | undefined {
  if (!pass) return undefined;
  return pass.package?.image ?? pass.artwork;
}

type SeatMatchLike = {
  seatId?: string | number;
  sectionId?: string | number;
  rowId?: string | number;
  sectionNumber?: string | number;
  sectionName?: string;
  rowNumber?: string | number;
  seatNumber?: string | number;
};

function normalizeSeatSection(value: string): string {
  const text = String(value ?? "").trim();
  if (!text) return "";
  return text
    .replace(/^section\s+/i, "")
    .replace(/^sec\.?\s+/i, "")
    .trim();
}

function seatSortValue(value: unknown) {
  if (value == null) return "";
  return String(value).trim();
}

/** Empty / GA parts sort last so reserved seats stay grouped. */
function compareSeatPart(a: unknown, b: unknown) {
  const left = seatSortValue(a);
  const right = seatSortValue(b);
  if (!left && !right) return 0;
  if (!left) return 1;
  if (!right) return -1;
  return left.localeCompare(right, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

function compareAccessPassSeats(a: AccessPassLike, b: AccessPassLike) {
  return (
    compareSeatPart(a.sectionNumber, b.sectionNumber) ||
    compareSeatPart(a.rowNumber, b.rowNumber) ||
    compareSeatPart(a.seatNumber, b.seatNumber) ||
    compareSeatPart(a.checkInCode, b.checkInCode)
  );
}

export function sortAccessPassSummaries<
  T extends { pass?: AccessPassLike; accessPassUUID?: string },
>(rows: T[]): T[] {
  return [...rows].sort((a, b) =>
    compareAccessPassSeats(a.pass ?? {}, b.pass ?? {}),
  );
}

export function mergeAccessPassSummaries<
  T extends { pass?: AccessPassLike; accessPassUUID?: string },
>(existing: T[], incoming: T[]): T[] {
  const incomingIds = new Set(
    incoming
      .map((row) => String(row.accessPassUUID || row.pass?.uuid || "").trim())
      .filter(Boolean),
  );
  const kept = existing.filter(
    (row) =>
      !incomingIds.has(String(row.accessPassUUID || row.pass?.uuid || "").trim()),
  );
  return sortAccessPassSummaries([...kept, ...incoming]);
}

/** Match a season pass to a package ticket seat, mirroring backend access-pass logic. */
export function passMatchesTicketSeat(
  pass: SeatMatchLike | null | undefined,
  ticket: SeatMatchLike | null | undefined,
): boolean {
  if (!pass || !ticket) return false;

  const passSeatId = String(pass.seatId ?? "").trim();
  const ticketSeatId = String(ticket.seatId ?? "").trim();
  if (passSeatId && ticketSeatId) {
    return passSeatId === ticketSeatId;
  }

  const passSectionId = String(pass.sectionId ?? "").trim();
  const ticketSectionId = String(ticket.sectionId ?? "").trim();
  const passRowId = String(pass.rowId ?? "").trim();
  const ticketRowId = String(ticket.rowId ?? "").trim();
  const passSeat = ticketSeatValue(pass) || String(pass.seatNumber ?? "").trim();
  const ticketSeat =
    ticketSeatValue(ticket) || String(ticket.seatNumber ?? "").trim();
  if (
    passSectionId &&
    passRowId &&
    passSeat &&
    ticketSectionId &&
    ticketRowId &&
    ticketSeat
  ) {
    return (
      passSectionId === ticketSectionId &&
      passRowId === ticketRowId &&
      passSeat === ticketSeat
    );
  }

  if (!passSeat || !ticketSeat) return false;
  if (passSeat !== ticketSeat) return false;

  const passSection = normalizeSeatSection(ticketSectionValue(pass));
  const ticketSection = normalizeSeatSection(ticketSectionValue(ticket));
  if (passSection && ticketSection && passSection !== ticketSection) {
    return false;
  }

  const passRow = ticketRowValue(pass);
  const ticketRow = ticketRowValue(ticket);
  if (passRow && ticketRow && passRow !== ticketRow) {
    return false;
  }

  return true;
}

export function accessPassWalletOrderId(pass: AccessPassLike) {
  const nested =
    pass.order && typeof pass.order === "object"
      ? String(pass.order.orderId || "").trim()
      : "";
  return String(pass.orderId || "").trim() || nested || undefined;
}

/** Total games on a pass from the access-pass schedule, not the package. */
export function resolveAccessPassTotalEventCount(
  pass?: { events?: EventLike[] } | null,
  _options: { packageEvents?: EventLike[] } = {},
): number {
  return pass?.events?.length ?? 0;
}

export type AccessPassSummary = {
  key: string;
  /** The pass as the API returned it, for wallet-pass payloads. */
  pass: AccessPassLike;
  accessPassUUID?: string;
  orderId?: string;
  /** Pass holder email, the card's fallback name when the order has none. */
  holderEmail?: string;
  name: string;
  typeLabel: string;
  checkInCode: string;
  seat: string;
  eventCount: number;
  attendedCount: number;
  season: string;
  status: string;
  validThrough: string;
  events: EventLike[];
  nextEvent?: EventLike;
  artwork?: string;
  backgroundColor?: string;
  fontColor?: string;
};

/**
 * Fan-visible access passes returned by GET /events/myAccessPasses.
 * Package screens pass `includeInactive` so a revoked or expired season pass
 * still shows with its real status instead of disappearing.
 */
const WALLET_VISIBLE_ACCESS_PASS_STATUSES = new Set([
  "active",
  "accepted",
]);

function isWalletVisibleAccessPassStatus(status: string) {
  return !status || WALLET_VISIBLE_ACCESS_PASS_STATUSES.has(status);
}

export function buildAccessPassSummaries(
  passes: AccessPassLike[],
  {
    includeInactive = false,
    packageEvents,
  }: { includeInactive?: boolean; packageEvents?: EventLike[] } = {},
): AccessPassSummary[] {
  return [...passes]
    .filter((pass) => {
      const status = String(pass.status || "")
        .trim()
        .toLowerCase();
      return includeInactive || isWalletVisibleAccessPassStatus(status);
    })
    .sort(compareAccessPassSeats)
    .map((pass, index) => {
      const events = [...(pass.events ?? [])].sort((a, b) =>
        String(a.start || "").localeCompare(String(b.start || "")),
      );
      const eventCount = resolveAccessPassTotalEventCount(pass, {
        packageEvents,
      });
      return {
        key: String(pass.uuid || pass.checkInCode || `access-pass-${index + 1}`),
        pass,
        accessPassUUID: String(pass.uuid || "").trim() || undefined,
        orderId: accessPassWalletOrderId(pass),
        holderEmail: String(pass.email || "").trim() || undefined,
        name: pass.name || "Access pass",
        typeLabel: pass.type === "organizer" ? "All-access pass" : "Season pass",
        checkInCode: String(pass.checkInCode || ""),
        seat: seatLabel(pass),
        eventCount,
        attendedCount: events.filter((event) => isEventComplete(event)).length,
        season: events[0]?.start ? moment(events[0].start).format("YYYY") : "",
        status: pass.status
          ? `${pass.status.charAt(0).toUpperCase()}${pass.status.slice(1)}`
          : "Active",
        validThrough: events.at(-1)?.start
          ? moment(events.at(-1)?.start).format("MMM YYYY")
          : "",
        events,
        nextEvent:
          events.find(
            (event) => isWalletListedEvent(event),
          ) || events.find((event) => !isEventComplete(event)),
        artwork: pass.artwork ? imageUrl(pass.artwork, "") : undefined,
        backgroundColor: pass.backgroundColor || pass.primaryColor,
        fontColor: pass.fontColor,
      };
    });
}

type TicketHolderPerson = {
  firstName?: unknown;
  lastName?: unknown;
  first_name?: unknown;
  last_name?: unknown;
};

function ticketHolderPersonName(person?: TicketHolderPerson | null) {
  return [person?.firstName ?? person?.first_name, person?.lastName ?? person?.last_name]
    .map((part) => String(part ?? "").trim())
    .filter(Boolean)
    .join(" ");
}

/** Ticket holders read as "Joe Doe"; the email is only a last resort. */
export function formatTicketHolderName(source?: {
  firstName?: unknown;
  lastName?: unknown;
  first_name?: unknown;
  last_name?: unknown;
  name?: unknown;
  email?: unknown;
  users_permissions_user?: TicketHolderPerson | null;
  user?: TicketHolderPerson | null;
} | null): string {
  const full = ticketHolderPersonName(source);
  const named =
    full ||
    ticketHolderPersonName(source?.users_permissions_user) ||
    ticketHolderPersonName(source?.user) ||
    String(source?.name ?? "").trim();
  if (named) {
    return named
      .toLowerCase()
      .replace(/(^|[\s'-])(\p{L})/gu, (_, lead: string, char: string) => lead + char.toUpperCase());
  }
  return String(source?.email ?? "").trim() || "Guest";
}

export function isGenericGeneralAdmissionLabel(value: unknown): boolean {
  return /^general\s+admission$/i.test(String(value ?? "").trim());
}

/** Prefer concrete section/row values over generic GA placeholder labels. */
export function ticketFieldValue(...candidates: unknown[]): string {
  for (const candidate of candidates) {
    const text = String(candidate ?? "").trim();
    if (text && !isGenericGeneralAdmissionLabel(text)) return text;
  }
  for (const candidate of candidates) {
    const text = String(candidate ?? "").trim();
    if (text) return text;
  }
  return "";
}

export function ticketSectionValue(
  ticket?: TicketLike | Record<string, unknown> | null,
): string {
  if (!ticket) return "";
  const candidates = [
    ticket.sectionNumber,
    ticket.sectionName,
    ticket.section_number,
    ticket.section_name,
  ];
  for (const candidate of candidates) {
    const text = String(candidate ?? "").trim();
    if (text && !isGenericGeneralAdmissionLabel(text)) return text;
  }
  // Legacy My Tickets prints sectionNumber even when it is "General Admission".
  for (const candidate of [ticket.sectionNumber, ticket.section_number]) {
    const text = String(candidate ?? "").trim();
    if (text) return text;
  }
  return "";
}

/**
 * Map seat popups keep a name that already says Section.
 * A bare number or a number-led name ("208 Rail") gets a Sec prefix.
 * A multi-word name that starts with a word ("Suite 303") reads on its own.
 */
export function mapSectionHeading(value: unknown): string {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (/^(?:section|sec)\b/i.test(text)) return text;
  if (/\s/.test(text) && !/^\d/.test(text)) return text;
  return `Sec ${text}`;
}

/**
 * Seated section label: the seatmap name ("Suite 303", "208 Rail") first, and
 * the sectionNumber id ("SUITE_303", "208_R") only when the name is empty.
 */
export function seatedSectionName(
  source?: { sectionName?: unknown; sectionNumber?: unknown } | null,
): string {
  const name = String(source?.sectionName ?? "").trim();
  const number = String(source?.sectionNumber ?? "").trim();
  return sectionDisplayValue(name || number);
}

/** Drop a leading "Sec" or "Section" so a Sec label is not repeated. */
export function sectionDisplayValue(value: unknown): string {
  const text = String(value ?? "").trim();
  const bare = text.replace(/^(?:(?:section|sec)\s+)+/i, "").trim();
  return bare || text;
}

export function ticketRowValue(
  ticket?: TicketLike | Record<string, unknown> | null,
): string {
  if (!ticket) return "";
  for (const candidate of [
    ticket.rowNumber,
    ticket.rowName,
    ticket.row_number,
    ticket.row_name,
  ]) {
    const text = String(candidate ?? "").trim();
    if (text && !isGenericGeneralAdmissionLabel(text)) return text;
  }
  return "";
}

/** Leading digits in a seat label. `13_DA` counts as 13; `DA` has none. */
export function seatNumberDigits(value: unknown): number | null {
  const match = String(value ?? "").match(/\d+/);
  if (!match) return null;
  const numeric = Number(match[0]);
  return Number.isFinite(numeric) ? numeric : null;
}

/** Shopper-facing seat number. `13_DA` and `13_DB` display as 13. */
export function seatDisplayValue(value: unknown): string {
  if (value == null) return "";
  const text = String(value).trim();
  if (!text || text === "undefined" || text === "null") return "";
  const numeric = seatNumberDigits(text);
  return numeric == null ? text : String(numeric);
}

/** Actual seat number/name only — never invent GA for general admission tickets. */
export function ticketSeatValue(
  ticket?: TicketLike | Record<string, unknown> | null,
): string {
  if (!ticket) return "";
  for (const candidate of [
    ticket.seatNumber,
    ticket.seat_number,
    ticket.seatName,
    ticket.seat_name,
  ]) {
    const text = String(candidate ?? "").trim();
    if (text && !/^GA$/i.test(text) && !isGenericGeneralAdmissionLabel(text)) {
      return text;
    }
  }
  return "";
}

export function gaTicketSeatLine(
  ticket?: TicketLike | Record<string, unknown> | null,
): string {
  const sec = ticketSectionValue(ticket);
  const row = ticketRowValue(ticket);
  const seat = seatDisplayValue(ticketSeatValue(ticket));
  const parts: string[] = [];
  const sectionLabel = sectionDisplayValue(sec);
  if (sectionLabel) parts.push(sectionLabel);
  if (row) parts.push(`Row ${row}`);
  if (seat) parts.push(`Seat ${seat}`);
  if (!parts.length) return "GA";
  return parts.join(" · ");
}

function seatTokenFromSeatLine(seatLine: string): string {
  const seatMatch = seatLine.match(/Seat\s+([^·]+)/i);
  if (seatMatch?.[1]) return seatMatch[1].trim();
  const parts = seatLine
    .split("·")
    .map((part) => part.trim())
    .filter(Boolean);
  const last = parts[parts.length - 1] ?? seatLine.trim();
  if (/^GA$/i.test(last) || isGenericGeneralAdmissionLabel(last)) return "GA";
  if (parts.length === 1) return parts[0];
  return last;
}

/** GA wallet lines like "Sec ga" or "GA" without row/seat parts. */
function isGaSeatLine(seatLine?: string | null): boolean {
  const normalized = String(seatLine ?? "").trim();
  if (!normalized) return false;
  if (/^GA$/i.test(normalized) || isGenericGeneralAdmissionLabel(normalized)) {
    return true;
  }
  return (
    /^Sec\s+.+/i.test(normalized) &&
    !/\bRow\b/i.test(normalized) &&
    !/\bSeat\b/i.test(normalized)
  );
}

export function seatLabel(ticket?: TicketLike | null): string {
  if (!ticket) return "Ticket";
  if (ticket.generalAdmission || ticket.GA) {
    return gaTicketSeatLine(ticket);
  }
  const seat = seatDisplayValue(ticket.seatNumber);
  return [
    ticket.sectionNumber != null
      ? `Sec ${sectionDisplayValue(ticket.sectionNumber)}`
      : null,
    ticket.rowNumber != null ? `Row ${ticket.rowNumber}` : null,
    seat ? `Seat ${seat}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Collapse seat numbers: `6-10` consecutive, `6, 10, 11` otherwise. `13_DA` counts as 13. */
export function formatSeatNumberRanges(
  seats: Array<string | number>,
): string {
  const unique = [
    ...new Set(seats.map((seat) => seatDisplayValue(seat)).filter(Boolean)),
  ];
  const nums = unique
    .map((seat) => Number(seat))
    .filter((seat) => Number.isFinite(seat));
  if (nums.length !== unique.length) {
    return unique.join(", ");
  }

  const sorted = [...new Set(nums)].sort((a, b) => a - b);
  if (!sorted.length) return "";
  if (sorted.length === 1) return String(sorted[0]);

  const parts: string[] = [];
  let start = sorted[0]!;
  let end = start;
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] === end + 1) {
      end = sorted[i]!;
      continue;
    }
    parts.push(start === end ? String(start) : `${start}-${end}`);
    start = end = sorted[i]!;
  }
  parts.push(start === end ? String(start) : `${start}-${end}`);
  return parts.join(", ");
}

function formatRowSeatsLabel(seats: Array<string | number>): string {
  const cleaned = seats
    .map((seat) => String(seat ?? "").trim())
    .filter((seat) => seat && seat !== "undefined");
  const ranges = formatSeatNumberRanges(cleaned);
  if (!ranges) return "";
  const multi =
    seats.length > 1 || ranges.includes(",") || ranges.includes("-");
  return multi ? `Seats ${ranges}` : `Seat ${ranges}`;
}

type SectionSeatGroup = {
  sectionDisplay: string;
  isGA: boolean;
  rows: Map<string, Array<string | number>>;
  bareGA: boolean;
  tickets: Array<TicketLike | Record<string, unknown>>;
};

function sectionGroupKey(ticket: TicketLike | Record<string, unknown>) {
  const section = transferGroupSectionValue(ticket);
  return (section || "GA").trim().toLowerCase();
}

function gaGroupLocationLine(
  tickets: Array<TicketLike | Record<string, unknown>>,
): string {
  const first = tickets[0];
  if (!first) return "GA";
  const section = transferGroupSectionValue(first);
  const rows = [
    ...new Set(
      tickets.map((ticket) => ticketRowValue(ticket)).filter(Boolean),
    ),
  ];
  const parts: string[] = [];
  if (section) parts.push(sectionDisplayValue(section));
  if (rows.length === 1) parts.push(`Row ${rows[0]}`);
  return parts.join(" · ") || "GA";
}

/** One line per section; multiple rows on the same line; GA names the section without Sec. */
export function groupedWalletSeatLines(
  tickets: Array<TicketLike | Record<string, unknown>>,
): string[] {
  if (!tickets.length) return [];

  const groups = new Map<string, SectionSeatGroup>();

  for (const ticket of tickets) {
    const isGA = isTransferGroupGeneralAdmission(ticket);
    const section = transferGroupSectionValue(ticket);
    const key = sectionGroupKey(ticket);
    if (!groups.has(key)) {
      groups.set(key, {
        sectionDisplay: section || "GA",
        isGA,
        rows: new Map(),
        bareGA: false,
        tickets: [],
      });
    }
    const group = groups.get(key)!;
    group.isGA = group.isGA && isGA;
    group.tickets.push(ticket);

    const row = ticketRowValue(ticket);
    const seatRaw = ticketSeatValue(ticket);
    const seat =
      seatRaw && seatRaw !== "undefined" && seatRaw !== "null" ? seatRaw : "";
    if (isGA && !row && !seat) {
      group.bareGA = true;
      continue;
    }

    const rowKey = String(row || "—");
    if (!group.rows.has(rowKey)) group.rows.set(rowKey, []);
    if (seat) group.rows.get(rowKey)!.push(seat);
  }

  const lines: string[] = [];
  for (const group of groups.values()) {
    if (group.isGA) {
      if (group.tickets.length === 1) {
        lines.push(gaTicketSeatLine(group.tickets[0]));
        continue;
      }
      lines.push(
        `${gaGroupLocationLine(group.tickets)} x ${group.tickets.length}`,
      );
      continue;
    }

    if (group.bareGA && group.rows.size === 0) {
      lines.push(
        group.sectionDisplay && group.sectionDisplay !== "GA"
          ? `Sec ${sectionDisplayValue(group.sectionDisplay)}`
          : "GA",
      );
      continue;
    }

    const rowParts: string[] = [];
    for (const [row, seats] of group.rows) {
      const seatLabelPart = formatRowSeatsLabel(seats);
      if (row !== "—") {
        rowParts.push(
          seatLabelPart ? `Row ${row} · ${seatLabelPart}` : `Row ${row}`,
        );
      } else if (seatLabelPart) {
        rowParts.push(seatLabelPart);
      }
    }

    if (rowParts.length) {
      lines.push(
        `Sec ${sectionDisplayValue(group.sectionDisplay)} · ${rowParts.join(" · ")}`,
      );
    } else if (group.bareGA) {
      lines.push(
        group.sectionDisplay && group.sectionDisplay !== "GA"
          ? `Sec ${sectionDisplayValue(group.sectionDisplay)}`
          : "GA",
      );
    }
  }

  return lines;
}

/** Pass validity window for transfer cards. */
export function formatPassDateRange(
  start?: string,
  end?: string,
  timezone?: string,
): string {
  const startLabel = start
    ? formatEventWhen(start, timezone, "MMM D, YYYY")
    : "";
  const endLabel = end ? formatEventWhen(end, timezone, "MMM D, YYYY") : "";
  if (startLabel && endLabel && startLabel !== endLabel) {
    return `${startLabel} – ${endLabel}`;
  }
  return startLabel || endLabel || "";
}

/** Whether a ticket was scanned at the gate (Blocktickets scan payloads vary). */
export function isScannedTicket(
  ticket?: TicketLike | EventLike | Record<string, unknown> | null,
): boolean {
  if (!ticket) return false;
  if (
    ticket.scanned === true ||
    ticket.checkedIn === true ||
    ticket.wasScanned === true
  ) {
    return true;
  }
  const row = ticket as Record<string, unknown>;
  const status = String(
    row.status || row.checkInStatus || row.on_sale_status || "",
  )
    .trim()
    .toLowerCase();
  return (
    status === "scanned" ||
    status === "checked_in" ||
    status === "checked-in" ||
    status === "redeemed" ||
    status === "used"
  );
}

function transferGroupSectionValue(
  ticket: TicketLike | Record<string, unknown>,
): string {
  const fromFields = ticketSectionValue(ticket);
  if (fromFields) return fromFields;
  for (const candidate of [
    ticket.sectionNumber,
    ticket.section_number,
    ticket.sectionName,
    ticket.section_name,
  ]) {
    const text = String(candidate ?? "").trim();
    if (text && !isGenericGeneralAdmissionLabel(text)) return text;
  }
  return "";
}

function isTransferGroupGeneralAdmission(
  ticket: TicketLike | Record<string, unknown>,
): boolean {
  if (ticket.generalAdmission || ticket.GA) return true;
  if (ticketRowValue(ticket) || ticketSeatValue(ticket)) return false;
  const section = transferGroupSectionValue(ticket);
  if (/^ga$/i.test(section)) return true;
  return [
    ticket.offerName,
    ticket.offer_name,
    ticket.sectionName,
    ticket.section_name,
  ].some((candidate) => isGenericGeneralAdmissionLabel(candidate));
}

/** Transfer modal group label: Sec/Row for reserved seats; section name only for GA. */
export function transferGroupLabel(
  ticket?: TicketLike | Record<string, unknown> | null,
): string {
  if (!ticket) return "";
  const section = transferGroupSectionValue(ticket);
  const row = ticketRowValue(ticket);
  const isGA = isTransferGroupGeneralAdmission(ticket);

  if (isGA) {
    return sectionDisplayValue(section) || "GA";
  }

  const parts: string[] = [];
  const sectionLabel = sectionDisplayValue(section);
  if (sectionLabel) parts.push(`Sec ${sectionLabel}`);
  if (row) parts.push(`Row ${row}`);
  return parts.join(" · ");
}

/** Transfer modal seat chip: GA tickets show "GA" with no "Seat" prefix. */
export function transferSeatChip(
  ticket?: TicketLike | null,
  seatLine?: string,
): { seatNo: string; isGA: boolean; ariaLabel: string } {
  const actualSeat = ticketSeatValue(ticket);
  const parsed =
    seatLine != null
      ? seatTokenFromSeatLine(seatLine)
      : actualSeat || "—";
  const isGA =
    Boolean(ticket?.generalAdmission || ticket?.GA) ||
    isGaSeatLine(seatLine) ||
    /^GA$/i.test(parsed) ||
    isGenericGeneralAdmissionLabel(parsed) ||
    (ticket?.seatNumber != null &&
      isGenericGeneralAdmissionLabel(String(ticket.seatNumber).trim()));
  const displayedSeat = seatDisplayValue(actualSeat);
  const seatNo = isGA
    ? displayedSeat || "GA"
    : displayedSeat || seatDisplayValue(parsed) || "—";
  return {
    seatNo,
    isGA,
    ariaLabel: isGA ? seatNo : `Seat ${seatNo}`,
  };
}

export function eventTimezone(event?: EventLike | null, fallback?: string) {
  // The transfers REST list returns venue as a Strapi relation, so timezone sits under data.attributes.
  const nested = strapiRel<VenueLike>(event?.venue);
  return event?.venue?.timezone || nested?.timezone || fallback || undefined;
}

export function eventWhenLabel(event?: EventLike | null, timezone?: string) {
  if (!event?.start) return "";
  const tz = timezone || eventTimezone(event);
  const format = event.display_start_time === false ? "ddd, MMM D, YYYY" : "ddd, MMM D, YYYY h:mm A";
  return formatEventWhen(event.start, tz, format);
}

export function eventChip(event?: EventLike | null, timezone?: string) {
  return dateChip(event?.start, timezone || eventTimezone(event));
}

export function eventImage(event?: EventLike | null, fallback = "/blocktickets-logo.svg") {
  return imageUrl(event?.image, fallback);
}

export function venueImage(venue?: VenueLike | null, fallback = "/hero-bg-stadium-generic.jpg") {
  const img = Array.isArray(venue?.image) ? venue?.image?.[0] : venue?.image;
  return imageUrl(img as ApiImage, fallback);
}

function eventStatusValue(event?: EventLike | null) {
  if (!event) return "";
  const status = event.status;
  if (typeof status === "string") return status.trim().toLowerCase();
  if (status && typeof status === "object" && "name" in status) {
    return String((status as { name?: string }).name || "")
      .trim()
      .toLowerCase();
  }
  return "";
}

/** Blocktickets drops completed games from wallet lists once the API marks them. */
export function isEventComplete(event?: EventLike | null) {
  const status = eventStatusValue(event);
  return status === "complete" || status === "completed";
}

/** Wallet lists only include games that have not ended yet (venue-local time). */
export function isUpcomingEvent(event?: EventLike | null) {
  if (!event || isEventComplete(event)) return false;
  if (!event.start) return true;
  const tz = toIanaTimezone(event.venue?.timezone);
  const start = tz ? moment.tz(event.start, tz) : moment(event.start);
  const cutoff = tz
    ? moment.tz(tz).subtract(6, "hours")
    : moment().subtract(6, "hours");
  return start.isAfter(cutoff);
}

/** Wallet my-tickets rows match Blocktickets: status is not complete and still upcoming. */
export function isWalletListedEvent(event?: EventLike | null) {
  return isUpcomingEvent(event);
}

export function isToday(start?: string, timezone?: string) {
  if (!start) return false;
  const tz = toIanaTimezone(timezone);
  const eventDay = tz ? moment.tz(start, tz) : moment(start);
  const today = tz ? moment.tz(tz) : moment();
  return eventDay.isSame(today, "day");
}

/** "Tonight"/"Today" stands in for the calendar date once the event day arrives. */
export function eventDayLabel(start?: string, timezone?: string) {
  if (!isToday(start, timezone)) return "";
  const tz = toIanaTimezone(timezone);
  const eventDay = tz ? moment.tz(start!, tz) : moment(start);
  return eventDay.hour() >= 17 ? "Tonight" : "Today";
}

export function unwrapList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === "object") {
    const obj = payload as { data?: unknown };
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (obj.data && typeof obj.data === "object") {
      return unwrapList<T>(obj.data);
    }
  }
  return [];
}

function listFromUnknown(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  const obj = payload as Record<string, unknown>;
  for (const key of [
    "data",
    "accessPasses",
    "access_passes",
    "results",
    "items",
    "records",
  ]) {
    const value = obj[key];
    if (Array.isArray(value)) return value;
    if (value && typeof value === "object") {
      const nested = listFromUnknown(value);
      if (nested.length) return nested;
    }
  }
  return [];
}

function firstPassText(...values: unknown[]): string {
  for (const value of values) {
    const text = String(value ?? "").trim();
    if (text) return text;
  }
  return "";
}

function normalizeAccessPassRow(row: unknown): AccessPassLike {
  const flat = strapiAttr<Record<string, unknown>>(row);
  const nestedRaw =
    flat.access_pass ?? flat.accessPass ?? flat.accessPassSnapshot;
  const nested =
    strapiRel<AccessPassLike>(nestedRaw) ??
    (nestedRaw && typeof nestedRaw === "object"
      ? strapiAttr<AccessPassLike>(nestedRaw)
      : undefined);
  const eventsRel = strapiRel<EventLike[]>(flat.events ?? nested?.events);
  const events = Array.isArray(eventsRel)
    ? eventsRel
    : Array.isArray(flat.events)
      ? (flat.events as EventLike[])
      : Array.isArray(nested?.events)
        ? nested.events
        : undefined;
  const uuid = firstPassText(
    flat.uuid,
    flat.accessPassUUID,
    flat.access_pass_uuid,
    nested?.uuid,
  );
  const checkInCode = firstPassText(
    flat.checkInCode,
    flat.check_in_code,
    nested?.checkInCode,
  );
  const name = firstPassText(flat.name, flat.passName, nested?.name);
  return {
    ...flat,
    ...(nested ?? {}),
    ...(uuid ? { uuid } : {}),
    ...(checkInCode ? { checkInCode } : {}),
    ...(name ? { name } : {}),
    ...(events ? { events } : {}),
  };
}

/** GET /events/myAccessPasses may nest `data` and wrap rows in Strapi attributes. */
export function unwrapAccessPassList(payload: unknown): AccessPassLike[] {
  return listFromUnknown(payload)
    .map(normalizeAccessPassRow)
    .filter((pass) =>
      Boolean(
        String(pass.uuid || "").trim() ||
          String(pass.checkInCode || "").trim() ||
          String(pass.name || "").trim(),
      ),
    );
}

/** GET /orders answers with the order itself; some deployments wrap it like a list. */
export function unwrapOrder(payload: unknown): OrderLike | null {
  const [first] = unwrapList<OrderLike>(payload);
  if (first) return first;
  if (payload && typeof payload === "object") {
    const row = payload as { data?: unknown; orderId?: unknown };
    if (row.data && typeof row.data === "object") return row.data as OrderLike;
    if (row.orderId != null) return payload as OrderLike;
  }
  return null;
}

export function strapiAttr<T extends Record<string, unknown>>(item: unknown): T & { id?: number | string } {
  if (!item || typeof item !== "object") return {} as T & { id?: number | string };
  const row = item as { id?: number | string; attributes?: T };
  if (row.attributes) return { id: row.id, ...row.attributes };
  return item as T & { id?: number | string };
}

export function strapiRel<T>(rel: unknown): T | undefined {
  if (!rel || typeof rel !== "object") return undefined;
  const r = rel as { data?: unknown };
  if (r.data == null) return undefined;
  if (Array.isArray(r.data)) return r.data.map((d) => strapiAttr(d)) as unknown as T;
  return strapiAttr(r.data) as T;
}

export async function downloadBlobPass(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.style.display = "none";
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  }, 100);
}

export function isIos() {
  if (typeof navigator === "undefined") return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function isAndroid() {
  if (typeof navigator === "undefined") return false;
  return /android/i.test(navigator.userAgent);
}

/** iPhone Safari "Request Desktop Website" keeps iPhone on `navigator.platform`. */
function reportsIphone() {
  return (
    /iPhone|iPod/i.test(navigator.userAgent) ||
    /iPhone|iPod/i.test(navigator.platform || "")
  );
}

type ClientHints = { mobile?: boolean; platform?: string };

function clientHints(): ClientHints | undefined {
  return (
    navigator as Navigator & { userAgentData?: ClientHints }
  ).userAgentData;
}

/**
 * Shorter physical screen side. Desktop site widens `innerWidth`, so the
 * layout viewport cannot separate a phone from a tablet.
 */
function phoneSizedScreen() {
  if (typeof window === "undefined") return false;
  const width = window.screen?.width ?? 0;
  const height = window.screen?.height ?? 0;
  if (!width || !height) return false;
  return Math.min(width, height) < 600;
}

/** Android stays on the client hint when desktop site rewrites the user agent. */
export function reportsAndroidDevice() {
  if (typeof navigator === "undefined") return false;
  if (/android/i.test(navigator.userAgent)) return true;
  return /android/i.test(clientHints()?.platform || "");
}

function reportsAppleOs() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  if (/iPhone|iPad|iPod/i.test(navigator.platform || "")) return true;
  return /Macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
}

/** A touch page at the phone layout width, even when the user agent hides the OS. */
function phoneSizedTouchPage() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  const touch =
    (navigator.maxTouchPoints ?? 0) > 0 ||
    window.matchMedia("(pointer: coarse)").matches;
  return touch && window.matchMedia("(max-width: 900px)").matches;
}

/** iPads and Android tablets lack Apple/Google Wallet on device. */
export function isTabletDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;

  if (/iPad/i.test(ua)) return true;
  if (reportsIphone()) return false;
  // iPadOS 13+ can report as Mac with touch. A phone-sized screen is an
  // iPhone whose platform was rewritten to MacIntel as well.
  if (/Macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1) {
    if (phoneSizedScreen()) return false;
    return true;
  }

  if (/Android/i.test(ua) && !/Mobile/i.test(ua)) {
    // Desktop site drops "Mobile" and reports the mobile hint as false.
    // A phone-sized screen is still a phone.
    if (clientHints()?.mobile || phoneSizedScreen()) return false;
    return true;
  }

  if (reportsAndroidDevice() && phoneSizedScreen()) return false;

  // DevTools tablet presets can keep a desktop UA while emulating touch.
  if (/Android/i.test(ua) && /Mobile/i.test(ua)) return false;
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const hover = window.matchMedia("(hover: hover)").matches;
    const minSide = Math.min(window.innerWidth, window.innerHeight);
    if (coarse && !hover && minSide >= 600) return true;
  }

  return false;
}

/** Phones that can hold a scannable Apple or Google Wallet pass. */
export function isPhoneDevice() {
  if (typeof navigator === "undefined") return false;
  if (reportsIphone()) return true;
  // In-app browsers hide the OS. A phone-sized touch page is still a phone.
  if (phoneSizedTouchPage() && !reportsAndroidDevice() && !reportsAppleOs()) {
    return true;
  }
  if (isTabletDevice()) return false;

  const ua = navigator.userAgent;

  if (/Android/i.test(ua)) {
    if (/Mobile/i.test(ua)) return true;
    if (clientHints()?.mobile || phoneSizedScreen()) return true;
  }

  if (reportsAndroidDevice() && phoneSizedScreen()) return true;

  if (
    /Macintosh/i.test(ua) &&
    (navigator.maxTouchPoints ?? 0) > 1 &&
    phoneSizedScreen()
  ) {
    return true;
  }

  return false;
}

/**
 * Phone layouts belong to phones, so they ask the device rather than
 * `window.innerWidth` — a narrow desktop window keeps the desktop layout.
 */
export function isMobileDevice() {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  const hints = (
    navigator as Navigator & { userAgentData?: { mobile?: boolean } }
  ).userAgentData;
  if (hints?.mobile) return true;
  if (typeof window.matchMedia === "function") {
    // Phones and tablets report a coarse pointer that cannot hover; a
    // touchscreen laptop still reports its mouse, so it stays on desktop.
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const hover = window.matchMedia("(hover: hover)").matches;
    if (coarse && !hover) return true;
  }
  const touch = (navigator.maxTouchPoints ?? 0) > 0 || "ontouchstart" in window;
  return touch && (isIos() || isAndroid());
}
