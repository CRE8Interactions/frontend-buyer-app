"use client";

import Button from "@/components/atoms/Button";
import { Button as LibButton } from "@/components/ui/button";
import { Loader } from "@/components/ui/loader";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { checkoutDialogAccentStyle } from "@/lib/checkoutBranding";
import ThemeFrame from "../[slug]/ThemeFrame";
import { onColor } from "../[slug]/teams";

/* What surrounds the real checkout's scene: the frame in the team's colour (read from the cart), the loading and the failure screens, and the two questions the page can ask
   (the cart ran out, or you tried to leave). The checkout itself is the shared scene (app/[slug]/CheckoutScene.tsx), which the demo uses too; this file only holds what a real
   order needs around it. */

/** a hex colour from the team's branding, or the Blocktickets blue when it has none */
export const brandColor = (hex?: string) => (hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex : "#1f419c");

export default function CheckoutStates({ state, dark, color, errorText, dropCartPending, leavingCheckout, onCancel, expiredOpen, expiredActionLabel = "Start over", expiredDescription = "Your reserved tickets were released. Please select tickets again.", leaveDescription = "If you leave this page, you'll lose your chance to purchase these tickets.", loadingLabel = "Loading tickets", securingLabel = "Securing your tickets", onStartOver, leaveOpen, onLeaveOpenChange, children }: {
  state: "loading" | "error" | "ready";
  dark: boolean;
  color?: string;
  errorText?: string;
  /** drop-user-cart in flight: stay on checkout with the leave dialog open */
  dropCartPending: boolean;
  /** cart dropped: full-page loader before route change finishes */
  leavingCheckout: boolean;
  onCancel: () => void;
  expiredOpen: boolean;
  expiredActionLabel?: string;
  expiredDescription?: string;
  leaveDescription?: string;
  loadingLabel?: string;
  securingLabel?: string;
  onStartOver: () => void | Promise<void>;
  leaveOpen: boolean;
  onLeaveOpenChange: (open: boolean) => void;
  /** the scene, once the cart and the payment are ready */
  children?: React.ReactNode;
}) {
  const c = brandColor(color);
  const onT = onColor(c);
  const dialogAccent = checkoutDialogAccentStyle(c, onT);
  const fullPageLoader = leavingCheckout || state === "loading";
  return (
    <ThemeFrame color={c} onColor={onColor(c)} gate="none" nav={!fullPageLoader} footer={!fullPageLoader}>
      {leavingCheckout ? (
        <div className="grid min-h-[100svh] place-items-center bg-white [:root[data-nt=dark]_&]:bg-h-surface">
          <Loader state="working" label={loadingLabel} />
        </div>
      ) : state === "loading" ? (
        <div className="grid min-h-[100svh] place-items-center bg-white [:root[data-nt=dark]_&]:bg-h-surface">
          <Loader state="connecting" label={securingLabel} />
        </div>
      ) : state === "error" ? (
        <div className="n-wrap pg-page">
          <Card variant="secondary" className="mx-auto max-w-lg p-6">
            <Empty>
              <EmptyHeader><EmptyTitle>Checkout unavailable</EmptyTitle><EmptyDescription>{errorText}</EmptyDescription></EmptyHeader>
              <div className="flex flex-wrap justify-center gap-2">
                <LibButton variant="secondary" disabled={dropCartPending || leavingCheckout} pending={dropCartPending} onClick={onCancel}>Cancel order</LibButton>
                <Button href="/">Back home</Button>
              </div>
            </Empty>
          </Card>
        </div>
      ) : (
        <>
          {children}
          {expiredOpen ? (
            <div
              className="fixed inset-0 z-40 bg-black/35"
              aria-hidden
            />
          ) : null}
        </>
      )}

      <AlertDialog open={expiredOpen && !leavingCheckout}>
        <AlertDialogContent size="sm" style={dialogAccent}>
          <AlertDialogHeader><AlertDialogTitle>Cart expired</AlertDialogTitle><AlertDialogDescription>{expiredDescription}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <Button
              pending={dropCartPending}
              disabled={dropCartPending || leavingCheckout}
              onClick={() => void onStartOver()}
            >
              {expiredActionLabel}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={leaveOpen}
        onOpenChange={(open) => {
          if ((dropCartPending || leavingCheckout) && !open) return;
          onLeaveOpenChange(open);
        }}
      >
        <AlertDialogContent size="sm" style={dialogAccent}>
          <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>{leaveDescription}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <LibButton variant="secondary" disabled={dropCartPending || leavingCheckout} pending={dropCartPending} onClick={onCancel}>Cancel order</LibButton>
            <Button disabled={dropCartPending || leavingCheckout} onClick={() => onLeaveOpenChange(false)}>Continue with checkout</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ThemeFrame>
  );
}
