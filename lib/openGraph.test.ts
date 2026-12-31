import { describe, expect, it } from "vitest";
import {
  OPEN_GRAPH_DEFAULT_IMAGE,
  OPEN_GRAPH_SITE_NAME,
  buildEventOpenGraph,
  buildFlexPackOpenGraph,
  buildPackageOpenGraph,
  buildVenueOpenGraph,
  fallbackOpenGraph,
} from "./openGraph";

describe("open graph copy", () => {
  it("builds a flex pack card from the pack name, description, and image", () => {
    const meta = buildFlexPackOpenGraph({
      name: "Five Game Pack",
      description: "<p>Pick any five home games.</p>",
      image: { url: "https://cdn.example/pack.png" },
      organization: { name: "Aggies" },
    });

    expect(meta).toEqual({
      title: "Five Game Pack | Blocktickets",
      description: "Pick any five home games.",
      image: "https://cdn.example/pack.png",
      siteName: OPEN_GRAPH_SITE_NAME,
    });
  });

  it("builds a package card and falls back to the venue image", () => {
    const meta = buildPackageOpenGraph({
      name: "Full Season",
      venue: { image: [{ url: "https://cdn.example/venue.png" }] },
    });

    expect(meta.title).toBe("Full Season | Season Tickets");
    expect(meta.description).toBe("Buy season tickets for Full Season.");
    expect(meta.image).toBe("https://cdn.example/venue.png");
  });

  it("builds a venue calendar card", () => {
    const meta = buildVenueOpenGraph({
      name: "Pan American Center",
      image: [{ url: "https://cdn.example/arena.png" }],
    });

    expect(meta.title).toBe("Pan American Center | Event Calendar");
    expect(meta.description).toContain("Pan American Center");
    expect(meta.image).toBe("https://cdn.example/arena.png");
  });

  it("builds an event card with the local schedule", () => {
    const meta = buildEventOpenGraph({
      name: "Home Opener",
      start: "2026-10-08T23:00:00.000Z",
      venue: {
        name: "Pan American Center",
        timezone: "America/Denver",
        address: [{ city: "las cruces", state: "nm" }],
      },
      image: { url: "https://cdn.example/event.png" },
    });

    expect(meta.title).toContain("Buy Tickets to Home Opener in Las Cruces on Oct 8");
    expect(meta.title).toContain("5:00 PM");
    expect(meta.description).toContain("Pan American Center - Las Cruces, NM");
    expect(meta.image).toBe("https://cdn.example/event.png");
  });

  it("uses legacy fallbacks when data is missing", () => {
    expect(buildFlexPackOpenGraph({ name: "Pack" }).image).toBe(OPEN_GRAPH_DEFAULT_IMAGE);
    expect(buildEventOpenGraph(null).title).toBe("Event Tickets | Blocktickets");
    expect(fallbackOpenGraph("package").title).toBe("Season Tickets | Blocktickets");
  });
});