"use client";

import { useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, PaperPlaneTilt, PencilSimple, Ticket } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import { TextField } from "@/components/ui/text-field";
import { Checkbox } from "@/components/ui/checkbox";
import { EASE } from "./SeasonMotion";
import { cn } from "@/lib/utils";
import { iconTile } from "@/lib/icon-tile";

/* Guest checkout, step one of the Payment card: who the tickets go to. No account is made; the card form follows once these are filled in. */

export type GuestDetails = { email: string; firstName: string; lastName: string; marketing: boolean };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const INK = "var(--t, var(--h-accent))";
const WASH = "color-mix(in oklab, var(--h-foreground) 5%, transparent)";
const EDGE = "inset 0 0 0 1px color-mix(in oklab, var(--h-foreground) 12%, transparent)";

/** Two segments. Step one fills as the form does and turns to the accent when it is complete; step two's segment fills in when payment opens. */
export function Stepper({ step, progress = 0 }: { step: 1 | 2; progress?: number }) {
  const still = !!useReducedMotion();
  const track = { flex: 1, height: 4, borderRadius: 2, overflow: "hidden", background: "color-mix(in oklab, var(--h-foreground) 16%, transparent)" } as const;
  const fill = (v: number, color: string) => ({
    initial: false as const, animate: { scaleX: v, backgroundColor: color },
    transition: still ? { duration: 0 } : { type: "spring" as const, duration: 0.5, bounce: 0.12 },
    style: { height: "100%", transformOrigin: "left", display: "block" } as const,
  });
  const base = "var(--h-foreground)";
  return (
    <div role="img" aria-label={`Step ${step} of 2`} className="mb-6 flex gap-1.5">
      <span style={track}><motion.span {...fill(step === 2 ? 1 : 0.12 + 0.88 * progress, step === 1 && progress === 1 ? INK : base)} /></span>
      <span style={track}><motion.span {...(step === 2 ? { ...fill(1, base), initial: { scaleX: 0 } } : fill(0, base))} /></span>
    </div>
  );
}

type Props = {
  /** the team that sends the offers the checkbox asks about */
  team?: string;
  initial?: GuestDetails | null;
  signInHref: string;
  onSubmit: (d: GuestDetails) => void;
};

export default function GuestStep({ team, initial, signInHref, onSubmit }: Props) {
  const still = !!useReducedMotion();
  const [email, setEmail] = useState(initial?.email ?? "");
  const [first, setFirst] = useState(initial?.firstName ?? "");
  const [last, setLast] = useState(initial?.lastName ?? "");
  const [marketing, setMarketing] = useState(initial?.marketing ?? false);
  const [seen, setSeen] = useState({ email: !!initial, first: !!initial, last: !!initial });
  const refs = { email: useRef<HTMLInputElement>(null), first: useRef<HTMLInputElement>(null), last: useRef<HTMLInputElement>(null) };

  const ok = { email: EMAIL.test(email.trim()), first: first.trim().length > 0, last: last.trim().length > 0 };
  const done = (ok.email ? 1 : 0) + (ok.first ? 1 : 0) + (ok.last ? 1 : 0);
  const touch = (k: keyof typeof seen) => setSeen((s) => ({ ...s, [k]: true }));
  /* a verdict (error or tick) is given when you leave a field, and withdrawn while you type in it again */
  const hush = (k: keyof typeof seen) => setSeen((s) => (s[k] ? { ...s, [k]: false } : s));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (done < 3) {
      setSeen({ email: true, first: true, last: true });
      const bad = (["email", "first", "last"] as const).find((k) => !ok[k]);
      if (bad) refs[bad].current?.focus();
      return;
    }
    onSubmit({ email: email.trim(), firstName: first.trim(), lastName: last.trim(), marketing });
  };

  /* each part arrives a beat after the one before it: the ticket, then the fields, then the way on */
  const rise = (i: number) => ({ initial: still ? false : { opacity: 0, y: 10 } as const, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, delay: 0.05 + i * 0.07, ease: EASE } });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col">
      <motion.div {...rise(0)}>
        <Stepper step={1} progress={done / 3} />
        <h1 className="pg-h1 flex items-center gap-2" style={{ fontSize: "clamp(18px, 1.5vw, 20px)", fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.2, margin: "0 0 4px" }}>
          <span aria-hidden className={cn("grid shrink-0 place-items-center", iconTile("default"))} style={{ width: 32, height: 32, borderRadius: 10, ["--tile-halo" as string]: "3px" }}>
            <PaperPlaneTilt className="size-5" />
          </span>
          Where should we send your tickets?
        </h1>
        <p className="text-[15px] leading-snug text-h-muted" style={{ paddingLeft: 40, textWrap: "pretty" }}>No account needed. We’ll email your tickets right after payment.</p>
      </motion.div>

      <motion.div {...rise(1)} className="mt-5 grid gap-4">
        <TextField
          ref={refs.email} label="Email" type="email" inputMode="email" autoComplete="email" size="lg" placeholder="you@example.com" fullWidth
          value={email} onChange={(e) => { setEmail(e.target.value); hush("email"); }} onBlur={() => touch("email")}
          isInvalid={seen.email && !ok.email}
          errorMessage={email.trim() ? "That email doesn’t look right." : "We need an email to send your tickets to."}
        />
        <TextField
                  ref={refs.first} label="First name" autoComplete="given-name" size="lg" placeholder="Jordan" fullWidth
                  value={first} onChange={(e) => { setFirst(e.target.value); hush("first"); }} onBlur={() => touch("first")}
                  isInvalid={seen.first && !ok.first} errorMessage="Add a first name."
                />
                <TextField
                  ref={refs.last} label="Last name" autoComplete="family-name" size="lg" placeholder="Reyes" fullWidth
                  value={last} onChange={(e) => { setLast(e.target.value); hush("last"); }} onBlur={() => touch("last")}
                  isInvalid={seen.last && !ok.last} errorMessage="Add a last name."
                />
                <Checkbox checked={marketing} onCheckedChange={(v) => setMarketing(v === true)} label={`Email me offers from ${team?.trim() || "the team"}`} />
      </motion.div>

      <motion.div {...rise(2)} className="mt-5 grid gap-3">
        <Button type="submit" size="lg" className="w-full">
          Continue to payment <ArrowRight weight="bold" aria-hidden />
        </Button>
        <div className="flex items-center justify-center gap-2 text-sm text-h-muted">
          Already have an account?
          <Button href={signInHref} variant="tertiary" size="sm">Sign in</Button>
        </div>
      </motion.div>
    </form>
  );
}

/** step two's reminder of step one: who the tickets are for, and a way back */
export function GuestSummary({ details, onEdit }: { details: GuestDetails; onEdit: () => void }) {
  return (
    <div className="mb-4 flex items-center gap-3 rounded-2xl px-3.5 py-2.5" style={{ background: WASH, boxShadow: EDGE }}>
      <span aria-hidden className="grid shrink-0 place-items-center" style={{ width: 32, height: 32, borderRadius: 999, background: "color-mix(in oklab, var(--h-foreground) 12%, transparent)" }}>
        <Ticket className="size-4" />
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-sm font-medium">Tickets for {details.firstName} {details.lastName}</p>
        <p className="truncate text-[13px] text-h-muted">{details.email}</p>
      </div>
      <Button type="button" variant="ghost" size="sm" onClick={onEdit}>
        <PencilSimple weight="bold" aria-hidden /> Edit
      </Button>
    </div>
  );
}
