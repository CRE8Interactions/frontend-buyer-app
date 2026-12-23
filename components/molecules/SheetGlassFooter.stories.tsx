import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "@/components/ui/button";
import SheetGlassFooter from "./SheetGlassFooter";

const sheet =
  "[--sheet:color-mix(in_oklab,var(--h-surface-secondary)_50%,var(--h-surface))] [:root[data-nt=light]_&]:[--sheet:color-mix(in_oklab,#000_5%,var(--h-surface))]";

const meta = {
  title: "Tickets/Sheet glass footer",
  id: "molecules-sheet-glass-footer",
  component: SheetGlassFooter,
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <div
        className={`fixed inset-x-0 bottom-0 bg-[var(--sheet)] pb-[env(safe-area-inset-bottom)] text-h-foreground ${sheet}`}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SheetGlassFooter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ContinueBar: Story = {
  name: "Listing continue",
  args: { children: null },
  render: () => (
    <SheetGlassFooter>
      <Button size="lg" className="w-full">
        Continue
      </Button>
    </SheetGlassFooter>
  ),
};

export const CheckoutWalletCta: Story = {
  name: "Checkout wallet button",
  args: { children: null },
  render: () => (
    <SheetGlassFooter glassFade="none">
      <Button size="lg" className="w-full" onClick={() => undefined}>
        Add to Apple Wallet
      </Button>
    </SheetGlassFooter>
  ),
};