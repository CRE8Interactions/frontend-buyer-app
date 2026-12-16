import { describe, expect, it } from "vitest";
import {
  demoBrowseEvents,
  demoBrowseOrgs,
  demoBrowseStorefront,
  demoBrowseVenues,
  demoEventUuid,
  demoEvents,
  demoOfferCodeForUuid,
} from "@/lib/demo/fixtures";

describe("browse discovery API payloads", () => {
  it("lists each demo game once with a uuid for dedupe and offer lookups", () => {
    const events = demoBrowseEvents();
    const catalog = demoEvents();
    expect(events.length).toBe(catalog.length);
    const uuids = new Set(events.map((e) => e.uuid));
    expect(uuids.size).toBe(events.length);
    expect(events[0].uuid).toBe(demoEventUuid(catalog[0]));
  });

  it("returns null storefront when the org slug is unknown", () => {
    expect(demoBrowseStorefront("not-a-real-org-slug")).toBeNull();
  });

  it("returns storefront events only for the requested org", () => {
    const slug = "nm-state";
    const org = demoBrowseOrgs().find((o) => o.slug === slug);
    expect(org).toBeTruthy();
    const sf = demoBrowseStorefront(slug);
    expect(sf?.events.length).toBeGreaterThan(0);
    expect(sf?.events.every((e) => e.organization?.name === org!.name)).toBe(true);
  });

  it("lists venues that include on-sale games from the event feed", () => {
    const events = demoBrowseEvents();
    const host = events.find((e) => e.venue?.name)?.venue?.name;
    expect(host).toBeTruthy();
    const venues = demoBrowseVenues();
    expect(venues.some((v) => v.name === host && v.allEvents.length > 0)).toBe(true);
  });

  it("maps a demo event uuid to an offers snapshot code", () => {
    const game = demoEvents()[0];
    expect(demoOfferCodeForUuid(demoEventUuid(game))).toBeTruthy();
    expect(demoOfferCodeForUuid("not-a-demo-uuid")).toBeUndefined();
  });
});