"use client";

import { ArrowRight } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import { Card } from "@/components/ui/card";
import { DockBar, DockButton } from "@/components/ui/dock-bar";
import { Description } from "@/components/ui/description";

/* The buy card of a package or an access pass, the same card the flex packs use: the price first and large, what it covers in a dashed ledger, one action.
   Under 960px the action moves to the floating bar, so it is never below the fold. Nothing here is team-specific; the team colour arrives through the page's tokens. */
export default function BuyCard({ kicker, price, rows = [], cta, onClick, disabled, pending, error, priceNotes, note }: {
  kicker: string; price: string; rows?: [string, string][]; cta: string; onClick: () => void; disabled?: boolean; pending?: boolean; error?: string; /** Lines under the price (fee add-ons or “included”) */ priceNotes?: string[]; note?: string;
}) {
  const busy = Boolean(disabled || pending);
  return (
    <>
      <Card variant="secondary" className="gap-4 p-4">
        <div className="grid gap-1.5 px-1">
          <span className="text-sm text-h-muted">{kicker}</span>
          <b className="text-5xl font-medium leading-none tracking-tight tabular-nums">{price}</b>
          {priceNotes && priceNotes.length > 0 && (
            <div className="grid gap-0.5">
              {priceNotes.map((line) => (
                <span key={line} className="text-sm text-h-muted">{line}</span>
              ))}
            </div>
          )}
        </div>
        {rows.length > 0 && (
          <dl className="grid gap-3 border-t border-dashed border-h-separator px-1 pt-4 text-sm">
            {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-h-muted">{k}</dt><dd className="text-right font-semibold tabular-nums">{v}</dd></div>)}
          </dl>
        )}
        <Button size="lg" className="hidden w-full min-[960px]:flex" onClick={onClick} disabled={busy} pending={pending}>{cta}{!pending ? <ArrowRight weight="bold" aria-hidden /> : null}</Button>
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        {note && <Description>{note}</Description>}
      </Card>
      <DockBar title={price} hint={kicker} action={<DockButton onClick={onClick} disabled={busy} pending={pending}>{cta}{!pending ? <ArrowRight weight="bold" aria-hidden /> : null}</DockButton>} />
    </>
  );
}

/* The picture of the thing on sale: a tilted print on the scene, turning a little when the scene is hovered. */
export function Pic({ src, alt = "" }: { src: string; alt?: string }) {
  return (
    <div className="pg-pic">
      <div className="pg-pic-frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} />
      </div>
    </div>
  );
}
