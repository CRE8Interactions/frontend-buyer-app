import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { Spinner } from "./spinner"
import { Button } from "./button"

const meta = {
  title: "Feedback/Spinner",
  id: "atoms-spinner",
  component: Spinner,
  tags: ["autodocs"],
  parameters: { docs: { description: { component: "the small loader, a thinking-orbs orb inked in the text colour: sm 16, md 24, lg 32, xl 40. Colours current, accent, danger, success, warning. `state` picks the orb (working by default). Default here is sm so old usages keep 16px. Inside a Button use its pending state." } } },
} satisfies Meta<typeof Spinner>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}
export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-6">
      {(["sm", "md", "lg", "xl"] as const).map((s) => <Spinner key={s} size={s} />)}
    </div>
  ),
}
export const Colors: Story = {
  render: () => (
    <div className="flex items-center gap-6">
      {(["current", "accent", "danger", "success", "warning"] as const).map((c) => <Spinner key={c} size="lg" color={c} />)}
    </div>
  ),
}
export const States: Story = {
  render: () => (
    <div className="flex items-center gap-6">
      {(["working", "searching", "connecting", "composing", "solving", "breathing"] as const).map((s) => <Spinner key={s} size="xl" state={s} aria-label={s} />)}
    </div>
  ),
}
export const InButton: Story = {
  render: () => (
    <div className="flex gap-3">
      <Button pending>Holding your seats</Button>
      <Button variant="secondary" disabled><Spinner /> Processing payment</Button>
    </div>
  ),
}
