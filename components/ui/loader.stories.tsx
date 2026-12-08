import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { Loader } from "./loader"

const meta = {
  title: "Feedback/Loader",
  id: "feedback-loader",
  component: Loader,
  tags: ["autodocs"],
  args: { label: "Loading your tickets" },
  argTypes: {
    state: { control: "select", options: ["working", "searching", "solving", "listening", "connecting", "composing", "breathing"] },
    size: { control: "inline-radio", options: ["sm", "md", "lg"] },
  },
  parameters: { docs: { description: { component: "the one loader on the site, a thinking-orbs orb. lg (160px, caption below) for pages and big steps, md (64px) for a block inside a page, sm (the 24px Spinner, caption beside) inline. States by context: working for pages and routes, searching for search, connecting for checkout, payment and sign-in, composing while an order or receipt is put together, solving while seats and seat maps load, breathing for a quiet wait like load more. Small elements show the orb alone; the label is still spoken. Follows the site's light and dark; reduced motion holds it still." } } },
} satisfies Meta<typeof Loader>
export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}
export const Contexts: Story = {
  render: () => (
    <div className="flex flex-wrap items-start gap-10">
      <Loader label="Loading your tickets" />
      <Loader state="connecting" label="Securing your tickets" />
      <Loader state="composing" label="Confirming your order" />
      <Loader state="solving" label="Loading seat map" />
      <Loader state="connecting" size="md" label="Loading payment" />
    </div>
  ),
}
export const Inline: Story = {
  render: () => (
    <div className="grid gap-4">
      <Loader state="searching" size="sm" caption label="Searching…" />
      <Loader state="connecting" size="sm" caption label="Taking you to your seat" />
      <Loader state="breathing" size="sm" label="Loading more" />
    </div>
  ),
}
export const States: Story = {
  render: () => (
    <div className="flex flex-wrap gap-6">
      {(["working", "searching", "solving", "listening", "connecting", "composing", "breathing"] as const).map((s) => <Loader key={s} state={s} size="md" caption label={s} />)}
    </div>
  ),
}
