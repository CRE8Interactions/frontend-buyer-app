import type { RawTicketGroup } from "@/lib/ticketQuantityLimits";

export function ticketGroupIsResale(group: {
  resale?: boolean;
  on_sale_status?: string;
}): boolean {
  return (
    group.resale === true ||
    String(group.on_sale_status || "").trim() === "resaleAvailable"
  );
}

/** Merge GET /tickets resaleAvailable rows when ticket groups omit resale. */
export function mergeResaleTicketGroups(
  groups: RawTicketGroup[],
  resaleGroups: RawTicketGroup[],
): RawTicketGroup[] {
  if (groups.some(ticketGroupIsResale) || !resaleGroups.length) return groups;
  const seen = new Set(
    groups.map((group) => String(group.id ?? group.ticketGroupUUID ?? "")),
  );
  const extra = resaleGroups
    .map((group) => ({
      ...group,
      resale: true,
      on_sale_status: group.on_sale_status || "resaleAvailable",
    }))
    .filter((group) => {
      const key = String(group.id ?? group.ticketGroupUUID ?? "");
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  return extra.length ? [...extra, ...groups] : groups;
}

export function resaleGroupsFromPayload(payload: unknown): RawTicketGroup[] {
  if (Array.isArray(payload)) return payload as RawTicketGroup[];
  if (!payload || typeof payload !== "object") return [];
  const record = payload as Record<string, unknown>;
  if (Array.isArray(record.data)) return record.data as RawTicketGroup[];
  if (Array.isArray(record.tickets)) return record.tickets as RawTicketGroup[];
  return [];
}

/** When primary ticket-groups omit resale, load marketplace rows and merge. */
export async function withResaleInventory<T extends RawTicketGroup>(
  event: { id?: string | number; uuid?: string } | null | undefined,
  groups: T[],
  getResale: (eventId: string) => Promise<{ data?: unknown }>,
): Promise<T[]> {
  if (groups.some(ticketGroupIsResale)) return groups;
  if (event?.id == null && !event?.uuid) return groups;
  try {
    const res = await getResale(String(event.id ?? event.uuid));
    return mergeResaleTicketGroups(
      groups,
      resaleGroupsFromPayload(res.data),
    ) as T[];
  } catch {
    return groups;
  }
}