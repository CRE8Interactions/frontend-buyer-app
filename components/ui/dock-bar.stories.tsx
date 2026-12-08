import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { ArrowRight } from "@phosphor-icons/react"
import { DockBar, DockButton } from "./dock-bar"

const meta = {
  title: "Layout & foundations/Dock bar",
  id: "molecules-dock-bar",
  component: DockBar,
  tags: ["autodocs"],
  parameters: {
    layout: "fullscreen",
    docs: { description: { component: "The one bottom action bar for phones: flush to the bottom edge, full width, frosted, hairline on top, padded for the home indicator, hidden from 960px up. Its action is always a `DockButton` (md, 120px minimum). The wallet's mobile nav dock is the only thing that floats clear of the edge." } },
  },
  args: { title: "$214", hint: "2 tickets · fees included", action: <DockButton>Choose seats<ArrowRight weight="bold" aria-hidden /></DockButton> },
} satisfies Meta<typeof DockBar>
export default meta
type Story = StoryObj<typeof meta>

export const Price: Story = {
  render: (args) => <div className="h-40"><DockBar {...args} /></div>,
}
export const Hidden: Story = {
  parameters: { docs: { description: { story: "`hidden` slides the bar away and out of the tab order, for a page whose own button is on screen." } } },
  render: (args) => <div className="h-40"><DockBar {...args} hidden /></div>,
}
