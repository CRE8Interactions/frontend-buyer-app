"use client";

import { ArrowCounterClockwise, Compass, Ticket } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";

/* The ways on from a dead end: always Browse events and My tickets; Try again too when the failure may pass (the buttons are the library's, so this is a client component). */
export default function DeadEndActions({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="flex flex-wrap gap-3">
      <Button asChild size="md" className="min-w-0 flex-1 basis-[140px]"><a href="/browse/"><Compass weight="bold" aria-hidden />Browse events</a></Button>
      {onRetry && <Button type="button" size="md" variant="secondary" className="min-w-0 flex-1 basis-[140px]" onClick={onRetry}><ArrowCounterClockwise weight="bold" aria-hidden />Try again</Button>}
      <Button asChild size="md" variant={onRetry ? "tertiary" : "secondary"} className="min-w-0 flex-1 basis-[140px]"><a href="/wallet/"><Ticket weight="bold" aria-hidden />My tickets</a></Button>
    </div>
  );
}
