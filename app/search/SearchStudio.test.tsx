import { render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

vi.mock("thinking-orbs", () => ({
  ThinkingOrb: () => <div aria-hidden />,
}));

vi.mock("../concept/search-index", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../concept/search-index")>();
  return {
    ...actual,
    loadLiveIndex: vi.fn().mockResolvedValue(true),
  };
});

import SearchStudio from "./SearchStudio";

describe("SearchStudio", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows on-sale events that match a multi-word opponent search", async () => {
    render(<SearchStudio initial="colts icedogs" />);
    await waitFor(() => {
      expect(screen.getByText(/Niagara IceDogs vs. Barrie Colts/i)).toBeInTheDocument();
    });
  });

  it("shows an empty state when nothing matches the query", async () => {
    render(<SearchStudio initial="xyzzy-not-a-real-query" />);
    await waitFor(() => {
      expect(screen.getByText(/Nothing matched that search/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/No results for/i)).toBeInTheDocument();
  });

  it("lists sold-out events without a get-tickets action", async () => {
    render(<SearchStudio initial="desert sessions" />);
    await waitFor(() => {
      expect(screen.getByText(/Desert Sessions/i)).toBeInTheDocument();
    });
    const row = screen.getByText(/Desert Sessions/i).closest("li");
    expect(row).toBeTruthy();
    expect(within(row!).queryByRole("link", { name: /get tickets/i })).toBeNull();
  });
});