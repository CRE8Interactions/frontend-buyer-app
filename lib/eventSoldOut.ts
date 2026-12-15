import { getTicketGroups } from "@/lib/api";
import { formatOnSaleBadge, toIanaTimezone, type TimezoneLike } from "@/lib/helpers";
import moment from "moment-timezone";

export type SoldOutSource = {
  id?: string | number;
  uuid?: string;
  shortCode?: string;
  shortcode?: string;
  status?: string | null;
  soldout?: boolean | null;
  soldOut?: boolean | null;
  generalOnsale?: string | null;
  hideGeneralOnsale?: boolean | null;
  scheduled?: boolean | null;
  scheduledTime?: string | null;
  isGeneralAdmissionOnly?: boolean | null;
  generalAdmissionOnly?: boolean | null;
  venue?: { timezone?: TimezoneLike; isGeneralAdmissionOnly?: boolean | null } | null;
  seatmap?: { ga_only?: boolean } | null;
};

/** The API can keep status "on_sale" while the event record says soldOut. */
export function isEventSoldOut(ev: SoldOutSource | null | undefined) {
  if (!ev) return false;
  if (ev.soldOut === true || ev.soldout === true) return true;
  return (ev.status || "").replace(/[\s_]+/g, "").toLowerCase() === "soldout";
}

function nowInVenue(ev: SoldOutSource) {
  const tz = toIanaTimezone(ev.venue?.timezone);
  return tz ? moment.tz(tz) : moment();
}

/**
 * Public ticket on-sale instant. `status` is often `published` (listed) before
 * tickets sell; use `generalOnsale`, not publish/visibility or status.
 */
function publicOnSaleIso(ev: SoldOutSource) {
  if (ev.hideGeneralOnsale) return ev.scheduledTime || null;
  if (ev.generalOnsale) return ev.generalOnsale;
  if (ev.scheduled && ev.scheduledTime) return ev.scheduledTime;
  return ev.scheduledTime || null;
}

function onSaleMoment(iso: string, ev: SoldOutSource) {
  const tz = toIanaTimezone(ev.venue?.timezone);
  const when = tz ? moment.tz(iso, tz) : moment(iso);
  return when.isValid() ? when : null;
}

/** Tickets are not on sale yet when the general on-sale time is still in the future. */
export function isNotYetOnSale(ev: SoldOutSource | null | undefined) {
  if (!ev || isEventSoldOut(ev)) return false;
  const iso = publicOnSaleIso(ev);
  if (!iso) return false;
  const when = onSaleMoment(iso, ev);
  if (!when) return false;
  return when.isAfter(nowInVenue(ev));
}

function upcomingOnSaleIso(ev: SoldOutSource) {
  const iso = publicOnSaleIso(ev);
  if (!iso) return null;
  const when = onSaleMoment(iso, ev);
  if (!when || !when.isAfter(nowInVenue(ev))) return null;
  return iso;
}

/**
 * On-sale badge for seated and GA events whose public on-sale time is still
 * ahead. Sold-out events keep the sold-out badge instead.
 */
export function onSaleBadgeLabel(ev: SoldOutSource | null | undefined) {
  if (!ev || isEventSoldOut(ev)) return "";
  const iso = upcomingOnSaleIso(ev);
  if (!iso) return "";
  return formatOnSaleBadge(iso, ev.venue?.timezone);
}

function gaOnly(ev: SoldOutSource | undefined) {
  const seatmap = ev?.seatmap as
    | { ga_only?: boolean; data?: { attributes?: { ga_only?: boolean } } }
    | null
    | undefined;
  if (seatmap?.ga_only ?? seatmap?.data?.attributes?.ga_only) return true;
  return Boolean(
    ev?.isGeneralAdmissionOnly ||
      ev?.generalAdmissionOnly ||
      ev?.venue?.isGeneralAdmissionOnly,
  );
}

export function isGaOnlyEvent(ev: SoldOutSource | null | undefined) {
  return gaOnly(ev ?? undefined);
}

const GA_INVENTORY_MS = 60_000;
const gaInventoryCache = new Map<string, { expires: number; soldOut: Promise<boolean> }>();

/**
 * GA events can sell out without the event record saying so; only the
 * ticket-group inventory reports it. Matches the GA page: sold out with
 * nothing left to sell.
 */
function gaInventorySoldOut(ev: SoldOutSource): Promise<boolean> {
  const uuid = String(ev.uuid || "");
  const id = ev.id ?? ev.uuid;
  if (!uuid || id == null || id === "") return Promise.resolve(false);
  const key = `${id}:${uuid}`;
  const hit = gaInventoryCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.soldOut;
  const soldOut = Promise.resolve()
    .then(() =>
      getTicketGroups({
        event: { ...ev, id, uuid },
        quantity: 0,
        offerIds: [],
        priceRange: [0, 500],
        accessCodes: [],
        accessible: false,
        sort: "price",
        returnLocked: true,
      }),
    )
    .then((res) => {
      const data = res?.data as { soldout?: boolean; ticketGroups?: unknown[] } | undefined;
      return Boolean(data?.soldout) && !(data?.ticketGroups || []).length;
    })
    .catch(() => false);
  gaInventoryCache.set(key, { expires: Date.now() + GA_INVENTORY_MS, soldOut });
  return soldOut;
}

async function markGaSoldOut<T extends SoldOutSource>(ev: T, detail?: SoldOutSource): Promise<T> {
  if (isEventSoldOut(ev) || isNotYetOnSale(ev)) return ev;
  if ((gaOnly(ev) ?? gaOnly(detail)) !== true) return ev;
  const uuid = String(ev.uuid || detail?.uuid || "");
  const id = ev.id ?? ev.uuid ?? detail?.id ?? detail?.uuid;
  if (!uuid || id == null || id === "") return ev;
  return (await gaInventorySoldOut(ev)) ? { ...ev, soldOut: true } : ev;
}

/** Marks GA events whose ticket inventory is sold out. */
export function withGaInventorySoldOut<T extends SoldOutSource>(events: T[]): Promise<T[]> {
  return Promise.all(events.map((ev) => markGaSoldOut(ev)));
}