import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_FLEX_PACK, demoFlexPackApi } from "@/lib/demo/fixtures";
import { getTeam } from "./teams";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("@/lib/checkoutNavigation", () => ({
  navigateToCheckoutCart: vi.fn(),
}));

vi.mock("@number-flow/react", () => ({
  default: ({ value }: { value: number }) => <span>{value}</span>,
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ isAuthenticated: true, ready: true }),
  setLastKnown: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  getFlexPack: vi.fn(),
  placeFlexPackIntoCart: vi.fn(),
}));

vi.mock("@/lib/cart", () => ({
  setStoredCart: vi.fn(),
}));


import { getFlexPack, placeFlexPackIntoCart } from "@/lib/api";
import FlexStudio from "./FlexStudio";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function liveTeam() {
  return { ...getTeam("nm-state"), flex: [DEMO_FLEX_PACK] };
}

function buyButtons() {
  return screen.getAllByRole("button", { name: /Get 4 vouchers/i });
}

describe("FlexStudio add to cart", () => {
  beforeEach(() => {
    vi.mocked(getFlexPack).mockReset();
    vi.mocked(placeFlexPackIntoCart).mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("switches to Adding… with a loader while adding to cart", () => {
    vi.mocked(getFlexPack).mockReturnValue(deferred().promise as never);
    render(<FlexStudio team={liveTeam()} selected={DEMO_FLEX_PACK.uuid} />);

    fireEvent.click(buyButtons()[0]);

    const pending = screen.getAllByRole("button", { name: /Adding/i });
    for (const button of pending) {
      expect(button).toHaveAttribute("aria-busy", "true");
      expect(button).toHaveTextContent("Adding…");
      expect(within(button).getByRole("status", { name: /loading/i })).toBeInTheDocument();
    }
  });

  it("restores the buy label after add to cart fails", async () => {
    vi.mocked(getFlexPack).mockResolvedValue({ data: demoFlexPackApi() } as never);
    vi.mocked(placeFlexPackIntoCart).mockRejectedValue(new Error("offline"));
    render(<FlexStudio team={liveTeam()} selected={DEMO_FLEX_PACK.uuid} />);

    fireEvent.click(buyButtons()[0]);

    await waitFor(() => {
      expect(screen.getByText(/Unable to add flex pack to cart/i)).toBeInTheDocument();
    });
    for (const button of buyButtons()) {
      expect(button).toHaveTextContent("Get 4 vouchers");
      expect(button).not.toHaveAttribute("aria-busy");
      expect(within(button).queryByRole("status", { name: /loading/i })).not.toBeInTheDocument();
    }
  });
});
