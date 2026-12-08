"use client";

import Button from "@/components/atoms/Button";
import { Button as LibButton } from "@/components/ui/button";
import { Loader } from "@/components/ui/loader";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import ThemeFrame from "../[slug]/ThemeFrame";
import { onColor } from "../[slug]/teams";

/* What surrounds the real checkout's scene: the frame in the team's colour (read from the cart), the loading and the failure screens, and the two questions the page can ask
   (the cart ran out, or you tried to leave). The checkout itself is the shared scene (app/[slug]/CheckoutScene.tsx), which the demo uses too; this file only holds what a real
   order needs around it. */

/** a hex colour from the team's branding, or the Blocktickets blue when it has none */
export const brandColor = (hex?: string) => (hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex : "#1f419c");

export default function CheckoutStates({ state, dark, color, errorText, cancelling, onCancel, expiredOpen, onStartOver, leaveOpen, onLeaveOpenChange, children }: {
  state: "loading" | "error" | "ready";
  dark: boolean;
  color?: string;
  errorText?: string;
  cancelling: boolean;
  onCancel: () => void;
  expiredOpen: boolean;
  onStartOver: () => void;
  leaveOpen: boolean;
  onLeaveOpenChange: (open: boolean) => void;
  /** the scene, once the cart and the payment are ready */
  children?: React.ReactNode;
}) {
  const c = brandColor(color);
  return (
    <ThemeFrame color={c} onColor={onColor(c)} gate="none">
      {state === "loading" ? (
        <div className="grid min-h-[70svh] place-items-center"><Loader state="connecting" label="Securing your tickets" /></div>
      ) : expiredOpen ? null : state === "error" ? (
        <div className="n-wrap pg-page">
          <Card variant="secondary" className="mx-auto max-w-lg p-6">
            <Empty>
              <EmptyHeader><EmptyTitle>Checkout unavailable</EmptyTitle><EmptyDescription>{errorText}</EmptyDescription></EmptyHeader>
              <div className="flex flex-wrap justify-center gap-2">
                <LibButton variant="secondary" disabled={cancelling} pending={cancelling} onClick={onCancel}>Cancel order</LibButton>
                <Button href="/">Back home</Button>
              </div>
            </Empty>
          </Card>
        </div>
      ) : children}

      <AlertDialog open={expiredOpen} onOpenChange={(o) => { if (!o) onStartOver(); }}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader><AlertDialogTitle>Cart expired</AlertDialogTitle><AlertDialogDescription>Your reserved tickets were released. Please select tickets again.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><Button onClick={onStartOver}>Start over</Button></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={leaveOpen} onOpenChange={onLeaveOpenChange}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>If you leave this page, you&apos;ll lose your chance to purchase these tickets.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <LibButton variant="secondary" disabled={cancelling} pending={cancelling} onClick={onCancel}>Cancel order</LibButton>
            <Button disabled={cancelling} onClick={() => onLeaveOpenChange(false)}>Continue with checkout</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ThemeFrame>
  );
}
