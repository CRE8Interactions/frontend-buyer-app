import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALL, VENUES } from "./data";
import { loadBrowse, type BrowseData } from "./live";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    className,
  }: {
    children: React.ReactNode;
    href: string;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

vi.mock("@number-flow/react", () => ({
  default: ({ value }: { value: number }) => <span>{value}</span>,
}));

vi.mock("./live", () => ({
  loadBrowse: vi.fn(),
}));

import BrowseStudio from "./BrowseStudio";

const browseReady: BrowseData = {
  events: ALL,
  orgs: VENUES,
  featured: [],
};

describe("BrowseStudio", () => {
  beforeEach(() => {
    vi.mocked(loadBrowse).mockResolvedValue(browseReady);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("lists event titles after browse data loads", async () => {
    render(<BrowseStudio />);
    await waitFor(() => {
      expect(screen.getByText(/Niagara IceDogs vs. Barrie Colts/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Desert Sessions/i)).toBeInTheDocument();
  });

  it("shows a failure message when browse data cannot be loaded", async () => {
    vi.mocked(loadBrowse).mockRejectedValueOnce(new Error("offline"));
    render(<BrowseStudio />);
    await waitFor(() => {
      expect(screen.getByText(/Couldn’t load events/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Check your connection/i)).toBeInTheDocument();
  });

  it("shows no-match copy when the finder query excludes every event", async () => {
    render(<BrowseStudio />);
    await waitFor(() => {
      expect(screen.getByText(/Niagara IceDogs vs. Barrie Colts/i)).toBeInTheDocument();
    });
    const eventsSection = document.getElementById("events");
    expect(eventsSection).toBeTruthy();
    fireEvent.change(
      within(eventsSection!).getByLabelText(/search events, teams and venues/i),
      { target: { value: "zzzz-no-events" } },
    );
    expect(screen.getByText(/No events match/i)).toBeInTheDocument();
  });
});