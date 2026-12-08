"use client";

import { useEffect, useState } from "react";
import { Receipt } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import ReceiptSheet from "../checkout/ReceiptSheet";
import type { ReceiptData } from "../checkout/receipt";
import { DoneView, money } from "./Checkout";
import { onColor } from "./teams";

/* The confirmation of the demo checkouts (the event page, the season seats), set out like the real one at /checkout/checkout-success: the breakdown of what was paid and how, the
   total last, and a Receipt button that opens the same receipt sheet (page, print, PDF). The order behind it is made up, because the demo never places one: the number is random,
   the prices are the ones the buyer saw (taxes and fees included), the card is the test card they typed, and the receipt says "Sample receipt" at its foot so nobody mistakes it
   for a real one. The "again" button of a demo moves under the two main buttons, since the second place is now the receipt. */
type Props = React.ComponentProps<typeof DoneView> & {
  team: { name: string; logo: string; color: string; onColor?: string };
  /** what was bought, one line each, with its amount in dollars: the receipt's lines and the sum the total is made of */
  lines: { title: string; note?: string; amount: number }[];
  /** how it was paid ("Visa ending 4242", "Apple Pay"), as the checkout reported it */
  method?: string;
};

export default function DemoDone({ team, lines, method, againLabel, onAgain, subject, ...rest }: Props) {
  const [open, setOpen] = useState(false);
  const [narrow, setNarrow] = useState(false);
  /* made once, when the confirmation appears (it only ever renders after a press, never on the server) */
  const [order] = useState(() => ({ number: String(100000 + Math.floor(Math.random() * 900000)), at: new Date() }));
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const read = () => setNarrow(mq.matches);
    read();
    mq.addEventListener("change", read);
    return () => mq.removeEventListener("change", read);
  }, []);

  const total = lines.reduce((sum, l) => sum + l.amount, 0);
  const how = method || "Card";
  const rows = [{ label: "Subtotal", value: money(total) }, { label: "Taxes & fees", value: "Included" }];
  const receipt: ReceiptData = {
    number: order.number,
    paidAt: new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(order.at),
    seller: team.name,
    logo: team.logo,
    color: team.color,
    title: subject?.title ?? team.name,
    where: subject?.line,
    items: lines.map((l) => ({ title: l.title, note: l.note, amount: money(l.amount) })),
    rows,
    total: money(total),
    method: how,
    sample: true,
  };
  const ink = team.onColor ?? onColor(team.color);

  return (
    <>
      <DoneView
        {...rest}
        subject={subject}
        summary={[{ label: "Paid with", value: how }, ...rows, { label: "Total", value: money(total), strong: true }]}
        actions={<Button variant="glass" size="lg" className="w-full" onClick={() => setOpen(true)}><Receipt weight="bold" aria-hidden />Receipt</Button>}
        extra={onAgain ? (
          <div className="grid justify-items-center gap-1">
            <Button variant="ghost" size="sm" className="max-md:h-11 [--button-bg-hover:rgb(255_255_255/0.14)]" onClick={onAgain}>{againLabel}</Button>
          </div>
        ) : undefined}
      />
      <ReceiptSheet receipt={receipt} open={open} onOpenChange={setOpen} narrow={narrow} color={team.color} onColor={ink} />
    </>
  );
}
