import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { Trash } from "@phosphor-icons/react"
import { SwipeRow } from "./swipe-row"

const meta = {
  title: "Gestures/Swipe row",
  id: "molecules-swipe-row",
  component: SwipeRow,
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component:
          "A row you swipe left to reveal an action. See also Gestures/Swipe and reorder for a fuller wallet demo.",
      },
    },
  },
} satisfies Meta<typeof SwipeRow>

export default meta
type Story = StoryObj<typeof meta>

export const Remove: Story = {
  render: () => (
    <div className="w-[360px] max-w-full p-4">
      <SwipeRow actionLabel="Remove" icon={<Trash weight="bold" className="size-4" />} onAction={() => {}}>
        <div className="px-4 py-3.5">
          <span className="block truncate text-[14px] font-semibold">Raptors vs Celtics</span>
          <span className="block truncate text-[12.5px] text-ink2">Sat, Nov 28 · Sec 104</span>
        </div>
      </SwipeRow>
    </div>
  ),
}