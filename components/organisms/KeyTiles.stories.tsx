import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { Bell, Lightning, MapPin, Ticket } from "@phosphor-icons/react"
import { EndedCard, KeyTile, KeyTileField, PhoneHandoff, TileMessage } from "./KeyTiles"

const meta = {
  title: "Tickets/Key tiles",
  id: "organisms-key-tiles",
  component: PhoneHandoff,
  tags: ["autodocs"],
  decorators: [(Story) => <div className="mx-auto flex max-w-md justify-center rounded-[32px] bg-card p-8 text-foreground"><Story /></div>],
  parameters: {
    docs: {
      description: {
        component:
          "A quiet dark product-tour style for messages that are not the main action: a field of soft dark tiles with hairline borders, each holding one faint icon, fading toward the edges, with one tile lit a little brighter in the middle, then a 16px headline and a 14px muted body, centred. Used where a ticket's QR code is not shown. Rules: resting tiles follow the theme (text colour at low opacity), the lit tile is dark with a white icon in both, one lit tile only, icons that belong to the subject (tickets: seats, wallet, transfer, doors), no brand colour, no glow, no uppercase labels, motion only a slow 3s lift on the lit tile (off under reduced motion).",
      },
    },
  },
} satisfies Meta<typeof PhoneHandoff>
export default meta
type Story = StoryObj<typeof meta>

export const DesktopHandoff: Story = {
  name: "Desktop hand-off",
  parameters: { docs: { description: { story: "Shown on a desktop where the phone's entry QR would be. Tickets are scanned from a phone, so it says the code lives there." } } },
}
export const Transferred: Story = { render: () => <EndedCard ended="transferred" /> }
export const PastEvent: Story = { name: "Past event", render: () => <EndedCard ended="past" /> }
export const SingleTile: Story = {
  name: "Single tile",
  parameters: { docs: { description: { story: "The tile alone, resting and lit. Use it for one-off status messages." } } },
  render: () => (
    <div className="flex gap-3"><KeyTile icon={Ticket} /><KeyTile icon={Bell} /><KeyTile icon={MapPin} lit /></div>
  ),
}
export const OwnSubject: Story = {
  name: "With your own lit icon",
  parameters: { docs: { description: { story: "The field takes any Phosphor icon for the middle tile; the surrounding tiles stay ticket-themed." } } },
  render: () => (
    <div className="flex flex-col items-center gap-5"><KeyTileField lit={Lightning} /><TileMessage title="Doors open at 6:00 PM">Lines are shortest in the first half hour.</TileMessage></div>
  ),
}
