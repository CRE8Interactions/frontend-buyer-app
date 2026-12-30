import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_FLEX_PACK, demoFlexPackApi } from "@/lib/demo/fixtures";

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

vi.mock("framer-motion", () => ({
  motion: {
    div: "div",
    i: "i",
  },
  useReducedMotion: () => true,
}));

vi.mock("@/components/templates/AppShell", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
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
import FlexPackDetailClient from "./FlexPackDetailClient";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function addButton() {
  return screen.getByRole("button", { name: /Add to cart/i });
}

describe("FlexPackDetailClient add to cart", () => {
  beforeEach(() => {
    vi.mocked(getFlexPack).mockReset();
    vi.mocked(placeFlexPackIntoCart).mockReset();
    vi.mocked(getFlexPack).mockResolvedValue({ data: demoFlexPackApi() } as never);
  });

  afterEach(() => {
    cleanup();
  });

  it("switches to Adding… with a loader while adding", async () => {
    vi.mocked(placeFlexPackIntoCart).mockReturnValue(deferred().promise as never);
    render(<FlexPackDetailClient uuid={DEMO_FLEX_PACK.uuid} backHref="/browse/" />);

    await waitFor(() => {
      expect(addButton()).toBeInTheDocument();
    });
    fireEvent.click(addButton());

    const button = screen.getByRole("button", { name: /Adding/i });
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveTextContent("Adding…");
    expect(within(button).getByRole("status", { name: /loading/i })).toBeInTheDocument();
  });

  it("restores Add to cart after add to cart fails", async () => {
    vi.mocked(placeFlexPackIntoCart).mockRejectedValue(new Error("offline"));
    render(<FlexPackDetailClient uuid={DEMO_FLEX_PACK.uuid} backHref="/browse/" />);

    await waitFor(() => {
      expect(addButton()).toBeInTheDocument();
    });
    fireEvent.click(addButton());

    await waitFor(() => {
      expect(screen.getByText(/Unable to add flex pack to cart/i)).toBeInTheDocument();
    });
    const button = addButton();
    expect(button).toHaveTextContent("Add to cart");
    expect(button).not.toHaveAttribute("aria-busy");
    expect(within(button).queryByRole("status", { name: /loading/i })).not.toBeInTheDocument();
  });
});
