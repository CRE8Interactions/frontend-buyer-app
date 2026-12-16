import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import Drawer from "./hairline-drawer"

const meta = {
  title: "Display & content/Hairline drawer",
  id: "molecules-hairline-drawer",
  component: Drawer,
  parameters: {
    layout: "centered",
    docs: {
      description: {
        component:
          "Three-drawer figure from Hairline, themed with site tokens. Hover a drawer to open it; optional auto cycles drawers when no pointer is down.",
      },
    },
  },
} satisfies Meta<typeof Drawer>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: () => (
    <div className="p-8">
      <Drawer width={400} height={320} />
    </div>
  ),
}