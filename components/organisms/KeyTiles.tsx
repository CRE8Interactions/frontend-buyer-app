"use client";

/**
 * Dark key tiles: a quiet product-tour style for messages that are not the main action. A field of soft dark tiles
 * with hairline borders, each holding one faint icon, fading toward the edges, with one tile lit a little brighter
 * in the middle. Used where a ticket's QR code is not shown (a desktop, an ended ticket). The resting tiles take the page's
 * text colour at low opacity, so they show on the dark and the light sheet alike; the lit tile stays dark with a white icon in both.
 */

import { motion, useReducedMotion } from "framer-motion";
import { Armchair, Bell, CalendarBlank, Clock, DeviceMobile, MapPin, PaperPlaneTilt, Printer, QrCode, Receipt, ShieldCheck, Tag, Ticket, Users, Wallet } from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

/** One key tile. `lit` is the one tile that is brighter and gets a soft lift. */
export function KeyTile({ icon: I, lit, className, style }: { icon?: Icon; lit?: boolean; className?: string; style?: React.CSSProperties }) {
  return (
    <span
      style={style}
      className={cn(
        "grid size-[52px] place-items-center rounded-[15px] border",
        lit
          ? "border-white/25 bg-[linear-gradient(180deg,#2a2c33,#15161a)] shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_14px_28px_-10px_rgba(0,0,0,.9)]"
          : "border-foreground/[.11] bg-[linear-gradient(180deg,color-mix(in_oklab,var(--foreground)_9%,transparent),color-mix(in_oklab,var(--foreground)_3%,transparent))] shadow-[inset_0_1px_0_color-mix(in_oklab,var(--foreground)_6%,transparent)]",
        className,
      )}
    >
      {I && <I weight={lit ? "bold" : "fill"} className={cn("size-[22px]", lit ? "size-7 text-white" : "text-foreground/[.26]")} aria-hidden />}
    </span>
  );
}

/** 5 x 3 grid of faint tiles, the middle one empty (the lit tile goes there). */
const FIELD: (Icon | null)[] = [
  CalendarBlank, Wallet, Bell, MapPin, Tag,
  Ticket, PaperPlaneTilt, null, Printer, Receipt,
  Clock, Users, ShieldCheck, DeviceMobile, Armchair,
];

/** The tile field with the lit tile centred over the empty middle. Fades by distance from the centre and by a soft mask. */
export function KeyTileField({ lit = QrCode, className }: { lit?: Icon; className?: string }) {
  const still = useReducedMotion();
  return (
    <div aria-hidden className={cn("relative -my-1 grid h-[184px] w-full place-items-center [mask-image:radial-gradient(62%_72%_at_50%_50%,#000_18%,transparent)]", className)}>
      <div className="grid grid-cols-5 gap-2">
        {FIELD.map((I, i) => (
          <KeyTile
            key={i}
            icon={I ?? undefined}
            className={cn(!I && "opacity-0")}
            // fade by distance from the middle tile (column 2, row 1)
            style={{ opacity: Math.max(0.15, 1 - 0.3 * Math.abs((i % 5) - 2) - 0.32 * Math.abs(Math.floor(i / 5) - 1)) }}
          />
        ))}
      </div>
      <motion.span className="absolute" animate={still ? undefined : { scale: [1, 1.06, 1] }} transition={still ? undefined : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }}>
        <KeyTile icon={lit} lit />
      </motion.span>
    </div>
  );
}

/** Headline and body under a tile illustration: a 16px semibold line and a 14px muted one, centred. */
export function TileMessage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1 px-1 text-center">
      <p className="text-balance text-[16px] font-semibold leading-tight tracking-[-0.01em] text-foreground">{title}</p>
      <p className="max-w-[34ch] text-pretty text-[14px] leading-snug text-ink2">{children}</p>
    </div>
  );
}

const BOX = "aspect-auto h-auto w-[min(100%,380px)] min-w-[240px] max-w-none";

/** What a desktop shows where the entry code would be: tickets are scanned from a phone, so the field of tiles says so. */
export function PhoneHandoff({ className }: { className?: string }) {
  return (
    <div className={cn("relative isolate flex flex-col items-center gap-5 px-1 text-center", className, BOX)}>
      <KeyTileField />
      <TileMessage title="Your QR code lives on your phone">Open Blocktickets on yours at the gate, or add your tickets to Apple or Google Wallet.</TileMessage>
    </div>
  );
}

/** What a desktop shows when a ticket is no longer valid: one lit tile and a plain status (no code underneath to dim). */
export function EndedCard({ ended, className }: { ended: "transferred" | "past"; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-4 px-1 py-4 text-center", className, BOX)}>
      <KeyTile icon={ended === "transferred" ? PaperPlaneTilt : Clock} lit className="[&>svg]:size-6 [&>svg]:text-white/80" />
      <TileMessage title={ended === "transferred" ? "These seats were transferred" : "This event has passed"}>
        {ended === "transferred" ? "The code now lives with the person you sent it to, so it can’t be used here." : "The entry code is no longer active."}
      </TileMessage>
    </div>
  );
}
