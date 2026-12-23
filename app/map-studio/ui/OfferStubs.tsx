"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { LockSimple, LockSimpleOpen } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogIcon, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/atoms/form";
import { FieldError } from "@/components/ui/field-error";
import { FIELD_COPY } from "@/lib/fieldValidation";
import { offerTitle, type OfferInfo } from "./SeasonSeatmap";

type CodeIssue = null | "required" | "rejected";
const ACCESS_CODE_REJECTED =
  "That code didn't open anything. Check it and try again.";
const ACCESS_CODE_REQUIRED = FIELD_COPY.accessCodeRequired;

/* What the seats are sold as, as one quiet row of chips along the top of the map (it costs the drawer no room): each open offer with its colour dot. The picked one is
   filled with the team colour. A "Have a code?" chip leads the row and opens a small prompt with one field; the offers behind a code are listed too, with a lock
   (2026-11-29), so their seats can be found on the map; a right code opens that offer and picks it. The row scrolls sideways and fades at its edges. */

const buzz = (ms = 8) => { try { navigator.vibrate?.(ms); } catch {} };

/* the site's own frosted glass (the recipe the filter chips use: .glass .glass-float paints its fill, edge and soft shadow), so the map reads through it in light and dark;
   a state is set through the glass's own fill variable and a ring on a pseudo-element, never by overriding its background */
/* 2026-11-29 pressed like the library's small button (components/ui/button.tsx, size sm): the same 250ms ease to 98%, a wash of the text colour over the fill while held,
   gated hover wash, no tap highlight or text selection; the wash rides on ::after because ::before is the ring */
const CHIP = "glass glass-float relative flex h-8 shrink-0 snap-start cursor-pointer touch-manipulation select-none h-no-highlight items-center gap-1.5 rounded-full px-3 text-[13px] font-medium leading-none text-h-foreground outline-none [transition:transform_250ms_ease] motion-reduce:[transition:none] active:will-change-transform active:[transform:scale(0.98)] after:pointer-events-none after:absolute after:inset-0 after:rounded-full after:bg-h-foreground/0 after:content-[''] after:[transition:background-color_100ms_var(--e-out)] [@media(hover:hover)]:hover:after:bg-h-foreground/[0.06] active:after:bg-h-foreground/[0.1] focus-visible:shadow-[0_0_0_2px_var(--h-focus)] before:pointer-events-none before:absolute before:inset-0 before:rounded-full before:border-[1.5px] before:border-transparent before:transition-[border-color] before:duration-150";
/* dark: the glass's own fill is a dark grey that vanishes over the dark map floor, so the frost is milky white (a light tint, blurred) to read as glass, not as an outline */
/* neutral: not picked, the plain frosted grey; picked, a lighter grey with a neutral outline (no colour; the team colour is for the map, not the controls) */
const IDLE = "[--glass-fill-float:rgb(28_28_32/0.58)] [:root[data-nt=light]_&]:[--glass-fill-float:rgb(255_255_255/0.62)]"; /* dark: a dark frost, so white words read over the white ice as well as the dark floor */
const ON = "[--glass-fill-float:rgb(72_72_80/0.72)] [:root[data-nt=light]_&]:[--glass-fill-float:color-mix(in_oklab,var(--h-foreground)_12%,rgb(255_255_255/0.6))] before:border-[color-mix(in_oklab,var(--h-foreground)_45%,transparent)]";

export function OfferStubs({ offers, selected, onToggle, onAskCode }: { offers: OfferInfo[]; total?: number; /** ticket types picked in the row (several at once; none is all) */ selected: string[]; onToggle: (name: string) => void; /** open the page's unlock dialog (chip or locked seat on the map) */ onAskCode?: () => void }) {
  const anyLocked = offers.some((o) => o.locked);
  /* 2026-11-29 the edge fade is put on each chip that reaches into the last 28px of the row, not on the row: a mask on the row makes it the chips' backdrop,
     and their frosted glass then has nothing behind it to blur (they went flat). A chip's own mask leaves its blur of the map intact. */
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = row.current; if (!el) return;
    const FADE = 28;
    const fade = () => {
      const r = el.getBoundingClientRect(), start = el.scrollLeft > 1, end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      for (const chip of el.querySelectorAll<HTMLElement>("button")) {
        const b = chip.getBoundingClientRect(), stops: string[] = [];
        if (start && b.left < r.left + FADE) stops.push(`transparent ${r.left - b.left}px`, `#000 ${r.left + FADE - b.left}px`);
        if (end && b.right > r.right - FADE) stops.push(`#000 ${r.right - FADE - b.left}px`, `transparent ${r.right - b.left}px`);
        const mask = stops.length ? `linear-gradient(to right, ${stops.join(", ")})` : ""; // a gradient carries its first and last colour out to the chip's ends
        if (chip.style.maskImage !== mask) { chip.style.maskImage = mask; chip.style.setProperty("-webkit-mask-image", mask); }
      }
    };
    fade();
    el.addEventListener("scroll", fade, { passive: true });
    const ro = new ResizeObserver(fade); ro.observe(el);
    return () => { el.removeEventListener("scroll", fade); ro.disconnect(); };
  }, [offers, selected]);

  return (
    <div className="pointer-events-auto relative">
      {/* an overlong row fades at the edge it continues past, chip by chip (see the effect above), and keeps the chips' frosted glass */}
      <div ref={row} className="snap-x overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <ul aria-label="Ticket types" className="m-0 flex w-max min-w-full list-none gap-1.5 p-0">
        {/* 2026-11-29 the code chip leads the row and stands out without a fill: the same frost, ringed in the team colour, the lock in the team colour and the words in
           full ink (it was muted at the end of the row and went unseen) */}
        {anyLocked ? (
          <li className="contents">
            <button type="button" onClick={() => onAskCode?.()} className={`${CHIP} ${IDLE} before:!border-[color-mix(in_oklab,var(--t,var(--green))_85%,transparent)]`}>
              <LockSimple weight="bold" className="size-3.5 text-[var(--t-ui,var(--t,var(--green)))]" aria-hidden />Have a code?
            </button>
          </li>
        ) : null}

        {/* 2026-11-29 every ticket type has its chip: the open ones, then the ones behind a code with a lock in place of the colour dot. Picking one (either kind) shows
           only its seats on the map; sections without it go grey and take no tap. A locked one's seats keep their lock, and tapping one asks for the code. */}
        {offers.map((o) => { /* offersOf already puts the locked ones last */
          const on = selected.includes(o.name);
          return (
            <li key={o.name} className="contents">
              <button type="button" aria-pressed={on} onClick={() => { buzz(); onToggle(o.name); }} title={o.description}
                aria-label={`${offerTitle(o.name)}${o.locked ? ", needs a code" : ""}${o.description ? `. ${o.description}` : ""}`} className={`${CHIP} ${on ? ON : IDLE}`}>
                {o.locked ? <LockSimple weight="bold" className="size-3 shrink-0 opacity-70" aria-hidden /> : <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: o.color ?? "var(--t)" }} />}
                <span className="max-w-[22ch] truncate">{offerTitle(o.name)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      </div>
    </div>
  );
}

/* the code prompt (library parts: Dialog with its icon tile, Label over the large Input, FieldError, Button). The lock tile says where you are: a closed lock while you
   type, red when a code is wrong, and the lock opening in green when it works, with the offer it opened named. The prompt then closes on its own in a beat, or right
   away when the buyer taps Unlocked or the close control. A wrong code shakes the form. The button is never greyed out: an empty submit shows required copy. */
/* the seat page lends the team colour to the library's success tokens (for its deal badges); in this prompt "it worked" must read as good news, and a red team's
   colour would read as an error, so the library's own green comes back here */
const LIBRARY_GREEN = {
  "--h-success": "#97DD62", "--h-success-foreground": "var(--navy, #051b35)",
  "--h-success-soft": "color-mix(in oklab, #97DD62 14%, transparent)", "--h-success-soft-foreground": "color-mix(in oklab, #97DD62 80%, var(--h-foreground) 30%)",
} as React.CSSProperties;

export function UnlockCodeDialog({ open, onOpenChange, portal, onUnlock, onOpened, fromSeat }: { fromSeat?: boolean; open: boolean; onOpenChange: (v: boolean) => void; portal?: HTMLElement | null; onUnlock: (code: string) => Promise<string[]>; onOpened: (names: string[]) => void }) {
  const still = useReducedMotion() ?? false;
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<CodeIssue>(null);
  const [opened, setOpened] = useState<string[] | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const focusCode = () => window.setTimeout(() => input.current?.focus({ preventScroll: true }), 0);
  useEffect(() => {
    if (!open || opened) return;
    focusCode();
  }, [open, opened, fromSeat]);
  const shake = useAnimationControls();
  const pendingOpened = useRef<string[] | null>(null);
  const closeTimer = useRef<number | null>(null);
  const clearCloseTimer = () => { if (closeTimer.current != null) { window.clearTimeout(closeTimer.current); closeTimer.current = null; } };
  useEffect(() => () => clearCloseTimer(), []);
  const reset = () => { clearCloseTimer(); pendingOpened.current = null; setCode(""); setIssue(null); setOpened(null); setBusy(false); };
  const finishUnlock = () => {
    const names = pendingOpened.current;
    if (!names) return;
    clearCloseTimer();
    pendingOpened.current = null;
    onOpened(names);
    reset();
  };
  const closePrompt = () => { finishUnlock(); onOpenChange(false); };
  const submit = async () => {
    if (busy) return;
    if (opened && pendingOpened.current) { closePrompt(); return; }
    if (!code.trim()) {
      setIssue("required");
      input.current?.focus();
      return;
    }
    setBusy(true);
    const names = await onUnlock(code.trim()).catch(() => [] as string[]);
    setBusy(false);
    if (names.length) {
      buzz(14); setIssue(null); setOpened(names); pendingOpened.current = names;
      clearCloseTimer();
      closeTimer.current = window.setTimeout(closePrompt, still ? 0 : 280);
    } else {
      buzz(30); setIssue("rejected"); input.current?.select();
      if (!still) void shake.start({ x: [0, -8, 8, -5, 5, 0], transition: { duration: 0.32 } });
    }
  };
  const tone = opened ? "success" : issue === "rejected" ? "danger" : "default";
  const state = opened ? "open" : issue === "rejected" ? "wrong" : "shut";
  const pop = still ? { duration: 0 } : { type: "spring" as const, stiffness: 520, damping: 26 };
  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) { if (pendingOpened.current) finishUnlock(); else reset(); } }}>
      <DialogContent size="sm" backdrop="blur" portalContainer={portal ?? undefined} className="gap-0 pb-5" style={LIBRARY_GREEN} onOpenAutoFocus={(e) => { e.preventDefault(); focusCode(); }}>
        <DialogHeader align="center">
          <DialogIcon tone={tone} className="transition-colors duration-200">
            {/* a new glyph pops in for each state (no exit: the tile only ever holds one) */}
            <motion.span key={state} className="grid place-items-center"
              initial={still ? false : { scale: 0.6, rotate: state === "open" ? -14 : 0 }} animate={{ scale: 1, rotate: 0 }} transition={pop}>
              {state === "open" ? <LockSimpleOpen weight="bold" /> : <LockSimple weight="bold" />}
            </motion.span>
          </DialogIcon>
          <DialogTitle className="text-[20px] leading-tight tracking-[-0.02em]">{opened ? "Unlocked" : fromSeat ? "These tickets need a code" : "Have a code?"}</DialogTitle>
          <DialogDescription className="max-w-[30ch] text-balance">
            {opened ? `${offerTitle(opened[0])} is open now.` : fromSeat ? "They're held for a presale or a partner. Enter the code you were given." : "Presale and partner tickets open with the code you were given."}
          </DialogDescription>
        </DialogHeader>
        <motion.form animate={shake} className="mt-6 grid gap-1.5" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <Label htmlFor="offer-code">Code</Label>
          <Input ref={input} id="offer-code" size="lg" fullWidth value={code} disabled={!!opened}
            onChange={(e) => { setCode(e.target.value.toUpperCase()); if (issue) setIssue(null); }}
            isInvalid={issue !== null} isLoading={busy} isValid={!!opened} clearable={!busy && !opened} onClear={() => { setIssue(null); input.current?.focus(); }}
            aria-describedby="offer-code-error" placeholder="Enter code" autoCapitalize="characters" autoComplete="one-time-code" autoCorrect="off" spellCheck={false} enterKeyHint="go"
            className="font-medium tracking-[0.06em] placeholder:tracking-normal" />
          <FieldError id="offer-code-error" isVisible={issue !== null}>
            {issue === "required" ? ACCESS_CODE_REQUIRED : ACCESS_CODE_REJECTED}
          </FieldError>
          <Button type="submit" size="lg" className="mt-3 w-full" disabled={busy}>{/* Unlocked: tap or X closes right away; a short timer does it too */}
            {busy ? "Checking…" : opened ? <><LockSimpleOpen weight="bold" aria-hidden />Unlocked</> : "Unlock"}
          </Button>
        </motion.form>
      </DialogContent>
    </Dialog>
  );
}
