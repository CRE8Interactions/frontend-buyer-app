import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoCart, demoTicketGroups } from "@/lib/demo/fixtures";

vi.mock("@/lib/api", () => ({
  placeTicketsIntoCart: vi.fn(),
  placeGATicketsIntoCart: vi.fn(),
}));

vi.mock("@/lib/cart", () => ({
  setStoredCart: vi.fn(),
}));

import { placeGATicketsIntoCart, placeTicketsIntoCart } from "@/lib/api";
import { setStoredCart } from "@/lib/cart";
import {
  checkoutEventId,
  liveCheckoutEnabled,
  placeGaEventCart,
  placeSeatedEventCart,
} from "@/lib/eventCart";

const mockedPlaceSeated = vi.mocked(placeTicketsIntoCart);
const mockedPlaceGa = vi.mocked(placeGATicketsIntoCart);
const mockedSetStoredCart = vi.mocked(setStoredCart);

describe("checkoutEventId", () => {
  it("prefers the Strapi numeric id over uuid", () => {
    expect(checkoutEventId({ id: 1044, uuid: "evt-uuid" })).toBe(1044);
  });

  it("falls back to uuid when id is missing", () => {
    expect(checkoutEventId({ uuid: "evt-uuid" })).toBe("evt-uuid");
  });

  it("throws when the event is not ready for checkout", () => {
    expect(() => checkoutEventId({})).toThrow(
      "This event is not ready for checkout yet.",
    );
  });
});

describe("placeSeatedEventCart", () => {
  const seatedPick = {
    id: "grp-seated-1",
    GA: false,
    seatId: "seat-1",
    sectionId: "108",
    rowId: "m3",
    price: 37.34,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockedPlaceSeated.mockResolvedValue({ data: demoCart() } as never);
  });

  it("posts the numeric event id and a quantity on each ticket group", async () => {
    await placeSeatedEventCart({ id: 1044, uuid: "evt-1" }, [seatedPick]);

    expect(mockedPlaceSeated).toHaveBeenCalledWith({
      eventId: 1044,
      ticketGroups: [expect.objectContaining({ ...seatedPick, quantity: 1 })],
    });
    expect(mockedSetStoredCart).toHaveBeenCalledWith("demo-cart-0001", 1);
  });

  it("surfaces checkout hold errors when the cart cannot be created", async () => {
    mockedPlaceSeated.mockResolvedValue({ data: {} } as never);

    await expect(
      placeSeatedEventCart({ id: 1044 }, [seatedPick]),
    ).rejects.toMatchObject({
      title: "Selected tickets not available",
      message: "Tickets are no longer available. Please change your selection.",
    });
  });

  it("rethrows axios cancel errors without mapping them to hold errors", async () => {
    const cancelErr = new axios.CanceledError("aborted");
    mockedPlaceSeated.mockRejectedValue(cancelErr);

    await expect(
      placeSeatedEventCart({ id: 1044 }, [seatedPick]),
    ).rejects.toBe(cancelErr);
  });
});

describe("liveCheckoutEnabled", () => {
  const savedApi = process.env.NEXT_PUBLIC_API;
  const savedDemo = process.env.NEXT_PUBLIC_DEMO;

  afterEach(() => {
    process.env.NEXT_PUBLIC_API = savedApi;
    process.env.NEXT_PUBLIC_DEMO = savedDemo;
  });

  it("is false in demo mode even when an API base URL is set", () => {
    process.env.NEXT_PUBLIC_API = "https://api.example";
    process.env.NEXT_PUBLIC_DEMO = "true";
    expect(liveCheckoutEnabled()).toBe(false);
  });

  it("is true when an API base URL is set and demo mode is off", () => {
    process.env.NEXT_PUBLIC_API = "https://api.example";
    process.env.NEXT_PUBLIC_DEMO = "false";
    expect(liveCheckoutEnabled()).toBe(true);
  });

  it("is false when the API base URL is missing", () => {
    process.env.NEXT_PUBLIC_API = "";
    process.env.NEXT_PUBLIC_DEMO = "false";
    expect(liveCheckoutEnabled()).toBe(false);
  });
});

describe("placeGaEventCart", () => {
  const gaGroup = {
    ...demoTicketGroups().ticketGroups[0],
    quantity: 3,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockedPlaceGa.mockResolvedValue({ data: demoCart() } as never);
  });

  it("posts the numeric event id and normalizes GA quantity", async () => {
    await placeGaEventCart({ id: 101, uuid: "evt-icedogs-vs-otters" }, gaGroup);

    expect(mockedPlaceGa).toHaveBeenCalledWith({
      eventId: 101,
      ticketGroup: expect.objectContaining({ quantity: 3 }),
    });
    expect(mockedSetStoredCart).toHaveBeenCalledWith("demo-cart-0001", 3);
  });

  it("surfaces checkout hold errors when the cart cannot be created", async () => {
    mockedPlaceGa.mockResolvedValue({ data: {} } as never);

    await expect(placeGaEventCart({ id: 101 }, gaGroup)).rejects.toMatchObject({
      title: "Selected tickets not available",
      message: "Tickets are no longer available. Please change your selection.",
    });
  });
});