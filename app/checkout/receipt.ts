import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { eventVenueTimezone, intlTimeZone, type TimezoneLike } from "@/lib/helpers";

/* A receipt is everything about a payment in one place: who sold it, what was bought, what the total is made of, how it was paid and the reference to quote. It is built from the
   order the confirmation already has (no extra request), shown on the page (ReceiptSheet), and drawn to a PDF in the browser, so downloading it needs nothing from a server.
   The page and the PDF say the same things in the same order: the amount first, then who, when and how, then what, then what it is made of. */

export type ReceiptData = {
  /** the order number, or the payment reference when the order has none */
  number: string;
  /** when it was paid, when the order says */
  paidAt?: string;
  seller: string;
  /** the seller's mark, for the page */
  logo?: string;
  /** the team colour (hex), the one accent */
  color?: string;
  /** the seller's tax registration, when it is shown on receipts */
  taxId?: { label: string; value: string };
  title: string;
  where?: string;
  items: { title: string; note?: string; amount?: string }[];
  rows: { label: string; value: string }[];
  total: string;
  /** "Visa ending 4242", "Complimentary" */
  method: string;
  /** the payment reference (Stripe's payment intent), for support */
  reference?: string;
  /** a made-up receipt from the demo checkout: no order or payment is behind it, and the foot says so, on the page and in the PDF */
  sample?: boolean;
};

export const SAMPLE_NOTE = "Sample receipt. No order was placed and no payment was made.";

function parseReceiptInstant(value: unknown): Date | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "number" && Number.isFinite(value)) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === "string") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/** First usable paid/created timestamp on order payloads from the tickets API. */
export function orderPaidInstant(order: Record<string, unknown>): Date | null {
  const attrs =
    order.attributes && typeof order.attributes === "object"
      ? (order.attributes as Record<string, unknown>)
      : null;
  for (const source of [order, attrs].filter(Boolean) as Record<string, unknown>[]) {
    for (const key of [
      "createdAt",
      "updatedAt",
      "paidAt",
      "purchaseDate",
      "completedAt",
      "created_at",
      "updated_at",
    ] as const) {
      const d = parseReceiptInstant(source[key]);
      if (d) return d;
    }
  }
  return null;
}

/** Unwrap `{ order }` / `{ data }` shapes from get-order-by-payment-intent-id. */
export function normalizeOrderByPaymentIntentPayload(
  data: unknown,
): Record<string, unknown> {
  if (!data || typeof data !== "object") return {};
  const row = data as Record<string, unknown>;
  if (row.order && typeof row.order === "object") {
    return row.order as Record<string, unknown>;
  }
  if (row.data && typeof row.data === "object") {
    const inner = row.data as Record<string, unknown>;
    if (inner.order && typeof inner.order === "object") {
      return inner.order as Record<string, unknown>;
    }
    return inner;
  }
  return row;
}

/** Receipt meta date line — medium date in venue timezone when valid (no time of day). */
export function formatReceiptPaidAt(
  order: Record<string, unknown>,
  options?: { timeZone?: TimezoneLike; event?: unknown; fallback?: Date },
): string | undefined {
  const instant = orderPaidInstant(order) ?? options?.fallback ?? null;
  if (!instant) return undefined;
  const tz =
    intlTimeZone(options?.timeZone) ??
    intlTimeZone(eventVenueTimezone(options?.event)) ??
    intlTimeZone(eventVenueTimezone(order.event));
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    ...(tz ? { timeZone: tz } : {}),
  }).format(instant);
}

/** the receipt as a plain-text block, for copying into an email or a ticket */
export const receiptText = (r: ReceiptData) =>
  [
    `Receipt ${r.number}`, r.seller, r.title, r.where ?? "", r.paidAt ? `Paid ${r.paidAt}` : "", "",
    ...r.items.map((i) => `${i.title}${i.amount ? `  ${i.amount}` : ""}`), "",
    ...r.rows.map((x) => `${x.label}  ${x.value}`), `Total  ${r.total}`, "", `Paid with ${r.method}`, r.reference ? `Reference ${r.reference}` : "", r.sample ? SAMPLE_NOTE : "",
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");

/* The PDF's built-in fonts only know Western characters; anything else is drawn as "?" instead of failing the whole receipt. */
const safe = (font: PDFFont, text: string) => Array.from(text).map((c) => { try { font.encodeText(c); return c; } catch { return "?"; } }).join("");
const hex = (h?: string) => {
  const n = parseInt((h && /^#[0-9a-f]{6}$/i.test(h) ? h : "#1f419c").slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

export async function receiptPdf(r: ReceiptData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.07, 0.07, 0.09), mute = rgb(0.45, 0.45, 0.5), hair = rgb(0.88, 0.88, 0.9), accent = hex(r.color);
  const W = 595, H = 842, M = 52, COL = W - 2 * M;
  let page!: PDFPage;
  let y = 0;
  const fresh = (first: boolean) => {
    page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: H - 7, width: W, height: 7, color: accent });
    y = H - M - 8;
    if (!first) { page.drawText(safe(font, `Receipt · Order ${r.number}`), { x: M, y, size: 9.5, font, color: mute }); y -= 30; }
  };
  fresh(true);
  const room = (need: number) => { if (y - need < M + 64) fresh(false); };
  const put = (t: string, o: { x?: number; size?: number; f?: PDFFont; color?: ReturnType<typeof rgb>; right?: number } = {}) => {
    const f = o.f ?? font, size = o.size ?? 11, s = safe(f, t);
    const x = o.right !== undefined ? o.right - f.widthOfTextAtSize(s, size) : o.x ?? M;
    page.drawText(s, { x, y, size, font: f, color: o.color ?? ink });
  };
  const wrap = (t: string, size: number, f: PDFFont, width: number) => {
    const out: string[] = []; let cur = "";
    for (const word of safe(f, t).split(/\s+/)) {
      const next = cur ? `${cur} ${word}` : word;
      if (f.widthOfTextAtSize(next, size) > width && cur) { out.push(cur); cur = word; } else cur = next;
    }
    if (cur) out.push(cur);
    return out;
  };
  const hairline = (gap = 18) => { page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: hair }); y -= gap; };

  /* the head: who it is from, the word, and the amount, large, on the right */
  put(r.seller, { size: 11, f: bold }); put("PAID", { size: 9.5, f: bold, color: accent, right: W - M }); y -= 52;
  const headY = y;
  put("Receipt", { size: 38, f: bold });
  y = headY + 8; put("Amount paid", { size: 9.5, color: mute, right: W - M }); y -= 26;
  put(r.total, { size: 28, f: bold, right: W - M });
  y = headY - 30;
  page.drawLine({ start: { x: M, y }, end: { x: M + 44, y }, thickness: 3, color: accent }); y -= 30;

  /* who, when, how: two by two */
  const cell = (label: string, value: string, x: number) => {
    page.drawText(safe(font, label), { x, y, size: 9, font, color: mute });
    page.drawText(safe(bold, value), { x, y: y - 15, size: 11, font: bold, color: ink });
  };
  cell("Order number", r.number, M); cell("Date", r.paidAt ?? "—", M + 270); y -= 42;
  cell("Paid with", r.method, M); if (r.reference) cell("Payment reference", r.reference.length > 30 ? `${r.reference.slice(0, 30)}…` : r.reference, M + 270); y -= 46;
  hairline(26);

  /* what: the event once, then the lines */
  for (const l of wrap(r.title, 15, bold, COL)) { room(22); put(l, { size: 15, f: bold }); y -= 20; }
  if (r.where) for (const l of wrap(r.where, 10.5, font, COL)) { room(15); put(l, { size: 10.5, color: mute }); y -= 14.5; }
  y -= 14;
  room(40); put("Item", { size: 9, color: mute }); put("Amount", { size: 9, color: mute, right: W - M }); y -= 8; hairline(18);
  for (const i of r.items) {
    const head = wrap(i.title, 12, bold, COL - 100);
    room(20 * head.length + 30);
    head.forEach((l, n) => { put(l, { size: 12, f: bold }); if (n === 0 && i.amount) put(i.amount, { size: 12, right: W - M }); y -= 16; });
    if (i.note) for (const l of wrap(i.note, 9.5, font, COL - 100)) { room(14); put(l, { size: 9.5, color: mute }); y -= 13; }
    y -= 9;
  }
  y -= 2; room(120); hairline(20);

  /* what it is made of: a block on the right, the total last */
  const lx = W - M - 210;
  for (const x of r.rows) { room(20); page.drawText(safe(font, x.label), { x: lx, y, size: 10.5, font, color: mute }); put(x.value, { size: 10.5, right: W - M }); y -= 17; }
  y -= 4; page.drawLine({ start: { x: lx, y: y + 10 }, end: { x: W - M, y: y + 10 }, thickness: 0.6, color: hair });
  room(44); y -= 12; page.drawText(safe(bold, "Total"), { x: lx, y, size: 13, font: bold, color: ink }); put(r.total, { size: 20, f: bold, right: W - M }); y -= 36;

  /* the foot of the last page */
  room(46);
  hairline(16);
  put([r.seller, r.taxId ? `${r.taxId.label} ${r.taxId.value}` : ""].filter(Boolean).join("  ·  "), { size: 9, color: mute }); y -= 13;
  put(r.sample ? SAMPLE_NOTE : "Thank you for your purchase. Keep this receipt for your records.", { size: 9, color: mute });

  const pages = doc.getPages();
  if (pages.length > 1) pages.forEach((p, n) => p.drawText(`${n + 1} / ${pages.length}`, { x: W - M - 28, y: 28, size: 9, font, color: mute }));
  return doc.save();
}

/** saves the receipt as a PDF file */
export async function downloadReceipt(r: ReceiptData) {
  const bytes = await receiptPdf(r);
  const url = URL.createObjectURL(new Blob([bytes as unknown as BlobPart], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `receipt-${r.number.replace(/[^a-z0-9-]+/gi, "")}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
