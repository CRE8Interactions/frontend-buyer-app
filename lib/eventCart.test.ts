import { beforeEach, describe, expect, it, vi } from "vitest";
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