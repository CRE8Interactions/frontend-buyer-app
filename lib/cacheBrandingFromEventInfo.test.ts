import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEMO_CHECKOUT_ORG_UUID,
  demoTicketPageEventInfo,
} from "@/lib/demo/fixtures";
import { cacheBrandingFromEventInfo } from "@/lib/cacheBrandingFromEventInfo";
import { cachedBrandingForCheckout } from "@/lib/orgBrandingCache";

function mockSessionStorage() {
  const store = new Map<string, string>();
  const sessionStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
  vi.stubGlobal("sessionStorage", sessionStorage);
  vi.stubGlobal("window", { sessionStorage } as Window & typeof globalThis);
}

describe("cacheBrandingFromEventInfo", () => {
  beforeEach(() => {
    mockSessionStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("seeds org branding from the ticket page so checkout can resolve team colours", () => {
    const info = demoTicketPageEventInfo();
    cacheBrandingFromEventInfo(info);

    const branding = cachedBrandingForCheckout({
      organizationUUID: DEMO_CHECKOUT_ORG_UUID,
      event: {},
    });
    expect(branding?.primaryColor).toBe(info.org.color);
    expect(branding?.name).toBe(info.org.name);
  });
});