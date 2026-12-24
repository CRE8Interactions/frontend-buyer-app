import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SmsOptIn from "./SmsOptIn";

describe("SmsOptIn", () => {
  it("renders consent copy with policy links", () => {
    render(<SmsOptIn checked={false} onChange={() => {}} />);

    expect(
      screen.getByText(/recurring automated text messages from Blocktickets/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute(
      "href",
      "/privacy-policy/",
    );
    expect(screen.getByRole("link", { name: "Terms & Conditions" })).toHaveAttribute(
      "href",
      "/terms-conditions/",
    );
    expect(screen.getByRole("checkbox")).toHaveAttribute("id", "sms-opt-in");
  });
});