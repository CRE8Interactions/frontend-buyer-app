import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import CheckoutSuccessPhoneWallet from "./CheckoutSuccessPhoneWallet";
import { onColor } from "@/app/[slug]/teams";
import { DEMO_EVENTS } from "@/lib/demo/fixtures";

const event = DEMO_EVENTS[0]!;
const accentColor = "#c8102e";
const storyAccent = {
  accentColor,
  onAccentColor: onColor(accentColor),
};

const baseTicket = {
  id: 1,
  checkInCode: "DEMO-1",
  sectionNumber: "112",
  rowNumber: 8,
  seatNumber: 14,
  eventUUID: event.uuid,
};

const meta = {
  title: "Tickets/Checkout success wallet",
  id: "organisms-checkout-success-phone-wallet",
  component: CheckoutSuccessPhoneWallet,
  tags: ["autodocs"],
  parameters: {
    viewport: { defaultViewport: "iphone14" },
    docs: {
      description: {
        component:
          "Phone-only full-bleed footer on checkout success (opaque surface, primary `Button`, org accent). Tapping opens a library `Drawer` with card `RadioGroup` rows (`Choose a seat` / `Tickets are added one at a time.`).",
      },
    },
  },
  decorators: [
    (Story) => {
      Object.defineProperty(navigator, "userAgent", {
        configurable: true,
        value:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
      });
      return (
        <div className="min-h-[100vh] bg-h-background p-4">
          <p className="mb-4 text-sm text-h-muted">
            DoneView content sits above; footer is portaled to the document body.
          </p>
          <Story />
        </div>
      );
    },
  ],
} satisfies Meta<typeof CheckoutSuccessPhoneWallet>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneTicket: Story = {
  name: "One ticket",
  args: {
    event,
    order: { tickets: [baseTicket] },
    ...storyAccent,
  },
};

export const TwoTickets: Story = {
  name: "Two tickets",
  args: {
    event,
    order: {
      tickets: [
        baseTicket,
        { ...baseTicket, id: 2, checkInCode: "DEMO-2", seatNumber: 15 },
      ],
    },
    ...storyAccent,
  },
};