/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api", () => ({
  downloadApplePass: vi.fn(),
  downloadGooglePass: vi.fn(),
}));

import { downloadApplePass, downloadGooglePass } from "@/lib/api";
import { DEMO_EVENTS } from "@/lib/demo/fixtures";
import { ACCESSIBLE_LABEL_DA } from "@/lib/ticketAccessibility";
import {
  addTicketToPhoneWallet,
  phoneWalletKind,
  phoneWalletKinds,
  walletPassEvent,
} from "@/lib/phoneWallet";

const mockedApplePass = vi.mocked(downloadApplePass);
const mockedGooglePass = vi.mocked(downloadGooglePass);
const open = vi.fn();

const event = DEMO_EVENTS[0]!;
const ticket = {
  id: 1,
  checkInCode: "TCK-1",
  eventUUID: event.uuid,
  offerName: "Field Club",
  sectionNumber: "A",
  rowNumber: 10,
  seatNumber: 5,
};

function setUserAgent(userAgent: string) {
  Object.defineProperty(navigator, "userAgent", {
    configurable: true,
    writable: true,
    value: userAgent,
  });
}

beforeEach(() => {
  mockedApplePass.mockReset();
  mockedGooglePass.mockReset();
  open.mockReset();
  Object.defineProperty(window, "open", {
    configurable: true,
    writable: true,
    value: open,
  });
  Object.defineProperty(window.URL, "createObjectURL", {
    configurable: true,
    writable: true,
    value: vi.fn(() => "blob:pass"),
  });
  Object.defineProperty(window.URL, "revokeObjectURL", {
    configurable: true,
    writable: true,
    value: vi.fn(),
  });
});

afterEach(() => {
  Reflect.deleteProperty(navigator, "userAgent");
});

describe("phoneWalletKind", () => {
  it("offers a wallet only on the phone that gets scanned", () => {
    setUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)");
    expect(phoneWalletKind()).toBe("apple");

    setUserAgent(
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36",
    );
    expect(phoneWalletKind()).toBe("google");

    setUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
    expect(phoneWalletKind()).toBeNull();
  });

  it("offers at most one wallet kind (never both badges)", () => {
    setUserAgent(
      "Mozilla/5.0 (Linux; X11) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36",
    );
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        matches: query.includes("max-width: 900px") || query.includes("coarse"),
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    });
    Object.defineProperty(navigator, "maxTouchPoints", {
      configurable: true,
      value: 1,
    });
    const kinds = phoneWalletKinds();
    expect(kinds.length).toBeLessThanOrEqual(1);
    if (kinds.length === 1) expect(kinds[0]).toBe("apple");
  });
});

describe("addTicketToPhoneWallet", () => {
  it("sends the event ticket to Apple Wallet", async () => {
    mockedApplePass.mockResolvedValue({
      data: new Blob(["pkpass"], { type: "application/vnd.apple.pkpass" }),
    } as never);

    expect(await addTicketToPhoneWallet(event, ticket, "apple")).toBeNull();
    expect(mockedApplePass).toHaveBeenCalledWith({
      event: expect.objectContaining({ uuid: event.uuid }),
      obj: expect.objectContaining({
        name: ticket.offerName,
        accessibilityLabel: "",
      }),
    });
  });

  it("sends accessible type and label", async () => {
    mockedApplePass.mockResolvedValue({
      data: new Blob(["pkpass"], { type: "application/vnd.apple.pkpass" }),
    } as never);

    await addTicketToPhoneWallet(
      event,
      { ...ticket, accessible: true, accessibleType: "DA" },
      "apple",
    );
    expect(mockedApplePass).toHaveBeenCalledWith({
      event: expect.objectContaining({ uuid: event.uuid }),
      obj: expect.objectContaining({
        accessibleType: "DA",
        accessibilityLabel: ACCESSIBLE_LABEL_DA,
      }),
    });
  });
});

describe("walletPassEvent", () => {
  it("does not treat a numeric event id as the Google Wallet event uuid", () => {
    expect(
      walletPassEvent({ name: "NM State" }, { eventId: 1219, checkInCode: "NMS-1" })
        ?.uuid,
    ).toBeUndefined();
  });
});