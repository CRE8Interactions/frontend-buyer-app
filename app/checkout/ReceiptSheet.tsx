"use client";

import { useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { DownloadSimple, Printer } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import { Button as LibButton } from "@/components/ui/button";
import { Drawer, DrawerBody, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { SAMPLE_NOTE, downloadReceipt, type ReceiptData } from "./receipt";
import { ReceiptPrinter, type PrinterHandle } from "./ReceiptPrinter";

/* The receipt, on the confirmation page. It is drawn as the paper it will be: a white sheet, set in ink, on the dark one, the amount first and large, then who, when and how, then what,
   then what it is made of, with a torn edge above and below the list and the team's colour as the one accent. The sheet and the PDF say the same things in the same order. Under it:
   the ways to keep it (a PDF, a printout, the text). */
const INK = "#111114";

export default function ReceiptSheet({ receipt, open, onOpenChange, narrow, color, onColor }: { receipt: ReceiptData; open: boolean; onOpenChange: (open: boolean) => void; narrow: boolean; color?: string; onColor?: string }) {
  const [busy, setBusy] = useState(false);
  const [printKey, setPrintKey] = useState(0);
  const [slip, setSlip] = useState<"printing" | "ready" | "torn">("printing");
  const printer = useRef<PrinterHandle>(null);
  const still = !!useReducedMotion();
  const [note, setNote] = useState("");
  const say = (t: string) => { setNote(t); window.setTimeout(() => setNote(""), 2600); };
  /* Download is the tear: the slip comes away at the cutter, the PDF starts at that moment, and once the slip has dropped out of the drawer the next copy prints */
  const save = async () => {
    if (busy || slip !== "ready") return;
    setBusy(true);
    let saved: Promise<void> = Promise.resolve();
    try {
      await printer.current?.tear(() => { saved = downloadReceipt(receipt).then(() => say("Receipt saved")).catch(() => say("Could not make the PDF. Try Print instead.")); });
      await saved;
      await new Promise((r) => window.setTimeout(r, still ? 0 : 450));
      setPrintKey((k) => k + 1);
    } finally { setBusy(false); }
  };
  const accent = color ?? receipt.color ?? "#1f419c";

  /* label over value, the way a bank or an airline prints a record */
  const meta: [string, string][] = [["Order number", receipt.number], ["Date", receipt.paidAt ?? "—"], ["Paid with", receipt.method], ...(receipt.reference ? [["Payment reference", receipt.reference] as [string, string]] : [])];

  /* the paper, and the two keys: the same on a phone and on a wide screen, set in a swipeable bottom drawer on the one and a side sheet on the other */
  const paper = (
    <>
          <style>{"@media print{body *{visibility:hidden}#bt-receipt,#bt-receipt *{visibility:visible}#bt-receipt{position:absolute;inset:0 auto auto 0;width:100%;box-shadow:none!important}}"}</style>

      {/* the receipt prints out of the slot at the top of the drawer */}
      <ReceiptPrinter ref={printer} printKey={printKey} reduced={still} onState={setSlip} className="-mx-5">
        {/* white paper on the dark drawer; on the light drawer (also white) the paper is a faint warm off-white, so its edge and the cutout still read */}
        <div id="bt-receipt" className="bg-white [:root[data-nt=light]_&]:bg-[#f2f2ee]" style={{ color: INK }}>
          {/* the head: who, the word, and the amount paid, large */}
          <div className="px-6 pb-6 pt-6">
            <div className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2.5">
                {receipt.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={receipt.logo} alt="" className="size-8 shrink-0 rounded-[9px] border border-black/10 bg-white object-contain p-1" />
                ) : null}
                <span className="truncate text-[15px] font-semibold tracking-[-0.01em]">{receipt.seller}</span>
              </span>
              <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: `color-mix(in srgb, ${accent} 12%, white)`, color: accent }}>Paid</span>
            </div>
            <p className="mt-7 text-sm" style={{ color: "#6f6f77" }}>Amount paid</p>
            <p className="mt-1 text-[clamp(44px,12vw,58px)] font-medium leading-none tracking-[-0.05em] tabular-nums">{receipt.total}</p>
            <span aria-hidden className="mt-5 block h-[3px] w-11 rounded-full" style={{ background: accent }} />
            <dl className="mt-5 grid grid-cols-2 gap-x-5 gap-y-4 text-sm">
              {meta.map(([k, v]) => (
                <div key={k} className={`min-w-0 ${k === "Payment reference" ? "col-span-2" : ""}`}><dt className="text-[13px]" style={{ color: "#6f6f77" }}>{k}</dt><dd className={`mt-0.5 font-semibold ${k === "Payment reference" ? "break-all tabular-nums text-[13px]" : "break-words"}`}>{v}</dd></div>
              ))}
            </dl>
          </div>

          <div aria-hidden className="mx-6 border-t border-black/10" />

          {/* what: the event once, then the lines, then what the total is made of */}
          <div className="px-6 pb-7 pt-4">
            <div className="grid gap-0.5">
              <b className="text-base font-semibold leading-snug tracking-[-0.01em] text-balance">{receipt.title}</b>
              {receipt.where ? <span className="text-sm" style={{ color: "#6f6f77" }}>{receipt.where}</span> : null}
            </div>

            <ul className="m-0 mt-3 grid list-none gap-0 p-0">
              {receipt.items.map((i, n) => (
                <li key={n} className={`flex items-start justify-between gap-4 py-3 ${n === 0 ? "border-t border-black/10" : "border-t border-black/[0.06]"}`}>
                  <span className="grid min-w-0 gap-0.5"><b className="text-[15px] font-semibold">{i.title}</b>{i.note ? <small className="text-[13px]" style={{ color: "#6f6f77" }}>{i.note}</small> : null}</span>
                  {i.amount ? <span className="shrink-0 text-[15px] tabular-nums">{i.amount}</span> : null}
                </li>
              ))}
            </ul>

            <dl className="mt-1 grid gap-2 border-t border-black/10 pt-4 text-sm">
              {receipt.rows.map((r) => <div key={r.label} className="flex justify-between gap-4"><dt style={{ color: "#6f6f77" }}>{r.label}</dt><dd className="tabular-nums">{r.value}</dd></div>)}
              <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-black/10 pt-3"><dt className="text-base font-semibold">Total</dt><dd className="text-2xl font-semibold tracking-tight tabular-nums">{receipt.total}</dd></div>
            </dl>

            <p className="mt-6 text-[13px] leading-relaxed" style={{ color: "#6f6f77" }}>
              {receipt.seller}{receipt.taxId ? ` · ${receipt.taxId.label} ${receipt.taxId.value}` : ""}
              <br />{receipt.sample ? SAMPLE_NOTE : "Thank you for your purchase. Keep this receipt for your records."}
            </p>
          </div>
        </div>
      </ReceiptPrinter>

    </>
  );
  /* the sheet and the drawer open outside the page's theme, so the team colour is handed to the primary button here; the library stacks a footer's buttons on a phone, but these two labels
     are short, so they stay side by side, half and half */
  const keys = (
    <>
      <p role="status" className="text-sm text-h-muted empty:hidden max-sm:basis-full sm:mr-auto">{note}</p>
      <Button size="lg" variant="secondary" onClick={() => window.print()}><Printer weight="bold" aria-hidden />Print</Button>
      <LibButton size="lg" disabled={busy || slip !== "ready"} pending={busy} onClick={save}>{busy ? null : <DownloadSimple weight="bold" aria-hidden />}Download</LibButton>
    </>
  );
  const tokens = { "--h-accent": accent, "--h-accent-foreground": onColor ?? "#fff", "--h-accent-hover": `color-mix(in oklab, ${accent} 84%, ${onColor ?? "#fff"} 16%)` } as React.CSSProperties;

  /* a phone: the library's drawer, which follows the finger down and goes on a flick, with its handle; it is as tall as the visible screen (dvh) and clears the home bar */
  if (narrow) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="h-[92dvh] max-h-none gap-0 rounded-t-[28px] p-0 pb-[env(safe-area-inset-bottom)] pt-5">
          <DrawerHeader className="shrink-0 px-5 pb-2"><DrawerTitle>Receipt</DrawerTitle><DrawerDescription>Everything about this payment, in one place.</DrawerDescription></DrawerHeader>
          <DrawerBody className="mt-0 min-h-0 flex-auto overflow-y-auto overscroll-contain px-5 py-2">{paper}</DrawerBody>
          <DrawerFooter className="shrink-0 select-none flex-row flex-wrap px-5 pb-3 pt-3 [-webkit-touch-callout:none] *:data-[slot=button]:flex-1 print:hidden" style={tokens}>{keys}</DrawerFooter>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[min(540px,100vw)] sm:max-w-none">
        <SheetHeader><SheetTitle>Receipt</SheetTitle><SheetDescription>Everything about this payment, in one place.</SheetDescription></SheetHeader>
        <SheetBody className="overscroll-contain" style={{ WebkitMaskImage: "none", maskImage: "none" }}>{paper}</SheetBody>
        <SheetFooter className="select-none [-webkit-touch-callout:none] print:hidden" style={tokens}>{keys}</SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
