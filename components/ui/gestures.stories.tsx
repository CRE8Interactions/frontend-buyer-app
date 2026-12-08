import * as React from "react"
import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { Reorder, useDragControls } from "framer-motion"
import { DotsSixVertical, Ticket, Trash } from "@phosphor-icons/react"
import { SwipeRow } from "./swipe-row"

const meta = {
  title: "Gestures/Swipe and reorder",
  id: "molecules-gestures",
  parameters: {
    layout: "centered",
    docs: { description: { component: "Two gesture pieces built to the gesture rules: the element is the finger while it is down (a motion value, no spring, no state per move), it stiffens like a rubber band at the edge, and on release a spring seeded with the finger's speed decides (far enough or fast enough goes through, otherwise back, fast). Everything linked to the drag (the action behind a row, the neighbours) follows the same value. Use a phone or the browser's touch emulation to feel it; a mouse drag works too." } },
  },
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const ROWS = [
  { id: 1, t: "Raptors vs Celtics", s: "Sat, Nov 28 · Sec 104 · Row F" },
  { id: 2, t: "Niagara IceDogs vs Saginaw", s: "Thu, Dec 3 · GA" },
  { id: 3, t: "NMSU Football vs Delaware", s: "Sat, Dec 5 · Sec B · Row 12" },
  { id: 4, t: "Des Moines Buccaneers", s: "Fri, Dec 11 · Sec 2 · Row C" },
]

export const SwipeToRemove: Story = {
  name: "Swipe to remove",
  parameters: { docs: { description: { story: "Swipe a row left. A short pull rests open on the action (tap it); pull most of the way across, or flick, and it goes through. Let go early and it springs back." } } },
  render: () => {
    const [rows, setRows] = React.useState(ROWS)
    return (
      <ul className="grid w-[360px] max-w-full gap-2 p-4">
        {rows.map((r) => (
          <li key={r.id}>
            <SwipeRow actionLabel="Remove" icon={<Trash weight="bold" className="size-4" />} onAction={() => setRows((p) => p.filter((x) => x.id !== r.id))}>
              <div className="flex items-center gap-3 px-4 py-3.5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-ink2"><Ticket weight="bold" className="size-5" /></span>
                <span className="min-w-0"><span className="block truncate text-[14px] font-semibold">{r.t}</span><span className="block truncate text-[12.5px] text-ink2">{r.s}</span></span>
              </div>
            </SwipeRow>
          </li>
        ))}
        {rows.length === 0 && <li className="p-6 text-center text-[13px] text-mute">All gone. Reload the story to reset.</li>}
      </ul>
    )
  },
}

function Item({ r }: { r: (typeof ROWS)[number] }) {
  const controls = useDragControls()
  return (
    <Reorder.Item value={r} dragListener={false} dragControls={controls} whileDrag={{ scale: 1.03, boxShadow: "0 18px 40px -12px rgba(0,0,0,.35)", zIndex: 2 }} transition={{ type: "spring", duration: 0.35, bounce: 0.15 }} className="relative flex items-center gap-3 rounded-2xl bg-card px-3 py-3 [&]:list-none">
      <button type="button" aria-label={`Reorder ${r.t}`} onPointerDown={(e) => controls.start(e)} className="flex size-10 shrink-0 cursor-grab touch-none items-center justify-center rounded-xl text-mute active:cursor-grabbing"><DotsSixVertical weight="bold" className="size-5" /></button>
      <span className="min-w-0"><span className="block truncate text-[14px] font-semibold">{r.t}</span><span className="block truncate text-[12.5px] text-ink2">{r.s}</span></span>
    </Reorder.Item>
  )
}
export const DragToReorder: Story = {
  name: "Drag to reorder",
  parameters: { docs: { description: { story: "Grab the handle and drag. The row lifts (scale and shadow), the others slide out of the way on springs, and it settles into the gap on release. The handle is 40px with touch-action none, so the list still scrolls everywhere else." } } },
  render: () => {
    const [rows, setRows] = React.useState(ROWS)
    return (
      <Reorder.Group axis="y" values={rows} onReorder={setRows} className="grid w-[360px] max-w-full gap-2 p-4">
        {rows.map((r) => <Item key={r.id} r={r} />)}
      </Reorder.Group>
    )
  },
}
