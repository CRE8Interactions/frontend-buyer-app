import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  organizationPageMetadata,
  packagePageMetadata,
  flexPackPageMetadata,
} from "./seo";

describe("fan storefront metadata titles", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API", "https://api.example.test");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("uses legacy org tab title", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          organization: { name: "Des Moines Buccaneers", image: { url: "https://cdn.example/logo.png" } },
        }),
      }),
    );

    const meta = await organizationPageMetadata("des-moines-buccaneers");
    expect(meta.title).toBe("Des Moines Buccaneers | Tickets & Passes");
    expect(meta.description).toContain("Des Moines Buccaneers");
  });

  it("uses legacy flex pack tab title", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [
          {
            name: "Silver Package",
            description: "Two vouchers",
            organization: { name: "Buccaneers" },
          },
        ],
      }),
    );

    const meta = await flexPackPageMetadata("pack-uuid", "/team/flex-pack/pack-uuid/");
    expect(meta.title).toBe("Silver Package | Blocktickets");
  });

  it("uses legacy season package tab title from get-package", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          name: "Full Season",
          description: "Every home game",
          venue: { name: "Arena" },
        }),
      }),
    );

    const meta = await packagePageMetadata("pkg-uuid", "/team/package/pkg-uuid/");
    expect(meta.title).toBe("Full Season | Season Tickets");
  });
});