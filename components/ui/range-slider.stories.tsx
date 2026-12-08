import * as React from "react"
import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { RangeSlider } from "./range-slider"

const meta = {
  title: "Forms & inputs/Range slider",
  id: "atoms-range-slider",
  component: RangeSlider,
  tags: ["autodocs"],
  decorators: [(S) => <div className="w-80 rounded-3xl bg-h-surface-secondary p-5"><S /></div>],
  parameters: { docs: { description: { component: "two round thumbs on springs (260 stiffness, 24 damping) with a value bubble over each that leans with the thumb's speed; closer than a bubble's width, the two melt into one that shows the range (300 / 26). Controlled: pass value and onValueChange. Arrows step, PageUp/PageDown by ten, Home/End jump. Reduced motion keeps the movement but removes the overshoot." } } },
} satisfies Meta<typeof RangeSlider>
export default meta
type Story = StoryObj<typeof meta>

const Demo = ({ start, ...p }: { start: [number, number]; disabled?: boolean }) => {
  const [v, set] = React.useState<[number, number]>(start)
  return <RangeSlider min={0} max={100} value={v} onValueChange={set} format={(n) => `$${n}`} {...p} />
}
export const Price: Story = { args: { min: 0, max: 100, value: [20, 80] }, render: () => <Demo start={[20, 80]} /> }
export const Narrow: Story = { args: { min: 0, max: 100, value: [45, 55] }, render: () => <Demo start={[45, 55]} /> }
export const Disabled: Story = { args: { min: 0, max: 100, value: [30, 70] }, render: () => <Demo start={[30, 70]} disabled /> }
