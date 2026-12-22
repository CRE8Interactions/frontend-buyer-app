"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  checkoutSuccessWalletEligible,
  walletableOrderTickets,
  walletTicketKey,
} from "@/lib/checkoutSuccessWallet";
import {
  addTicketToPhoneWallet,
  phoneWalletKinds,
  phoneWalletLabel,
  type PhoneWalletKind,
} from "@/lib/phoneWallet";
import { checkoutDialogAccentStyle } from "@/lib/checkoutBranding";
import { seatLabel, type EventLike } from "@/lib/wallet";
import { cn } from "@/lib/utils";

type OrderLike = {
  package?: unknown;
  access_pass_template?: unknown;
  tickets?: Array<Record<string, unknown>>;
  organization?: Record<string, unknown>;
};

export function useCheckoutSuccessWalletCta(
  order: OrderLike | null | undefined,
  event: EventLike | null | undefined,
) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const sync = () =>
      setShow(checkoutSuccessWalletEligible(order, event));
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [order, event]);

  return show;
}

export default function CheckoutSuccessPhoneWallet({
  order,
  event,
  accentColor,
  onAccentColor,
}: {
  order: OrderLike;
  event: EventLike;
  /** Org primary (portaled drawer is outside DoneView / ThemeFrame). */
  accentColor: string;
  onAccentColor: string;
}) {
  const accentStyle = useMemo(
    () => checkoutDialogAccentStyle(accentColor, onAccentColor),
    [accentColor, onAccentColor],
  );
  const showWalletCta = useCheckoutSuccessWalletCta(order, event);
  const [passWallets, setPassWallets] = useState<PhoneWalletKind[]>([]);
  const [sheetWallet, setSheetWallet] = useState<PhoneWalletKind | null>(null);
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);
  const [selectedWalletTicket, setSelectedWalletTicket] = useState(0);
  const [walletSaving, setWalletSaving] = useState(false);
  const [walletError, setWalletError] = useState("");
  const [addedWalletKeys, setAddedWalletKeys] = useState<string[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const syncWallets = () => setPassWallets(phoneWalletKinds());
    syncWallets();
    window.addEventListener("resize", syncWallets);
    return () => window.removeEventListener("resize", syncWallets);
  }, []);

  const walletTickets = useMemo(
    () => walletableOrderTickets(order.tickets),
    [order.tickets],
  );
  const addedWalletKeySet = useMemo(
    () => new Set(addedWalletKeys),
    [addedWalletKeys],
  );
  const firstUnaddedWalletIndex = walletTickets.findIndex(
    (ticket) => !addedWalletKeySet.has(walletTicketKey(ticket)),
  );
  const allWalletTicketsAdded =
    walletTickets.length > 0 && firstUnaddedWalletIndex < 0;

  const selectedTicket =
    walletTickets[selectedWalletTicket] ||
    walletTickets[firstUnaddedWalletIndex] ||
    walletTickets[0];
  const selectedTicketAdded = selectedTicket
    ? addedWalletKeySet.has(walletTicketKey(selectedTicket))
    : true;

  const selectedKey = selectedTicket
    ? walletTicketKey(selectedTicket)
    : "";

  const openWalletSheet = useCallback(
    (kind: PhoneWalletKind) => {
      if (allWalletTicketsAdded) return;
      setSheetWallet(kind);
      setSelectedWalletTicket(
        firstUnaddedWalletIndex >= 0 ? firstUnaddedWalletIndex : 0,
      );
      setWalletError("");
      setWalletSheetOpen(true);
    },
    [allWalletTicketsAdded, firstUnaddedWalletIndex],
  );

  const addSelectedTicketToWallet = async () => {
    if (!sheetWallet || !selectedTicket || !event || selectedTicketAdded)
      return;
    const addedKey = walletTicketKey(selectedTicket);
    setWalletSaving(true);
    setWalletError("");
    const orderOrganization =
      order.organization && typeof order.organization === "object"
        ? order.organization
        : undefined;
    try {
      const error = await addTicketToPhoneWallet(
        {
          ...event,
          organization: {
            ...(event.organization ?? {}),
            ...(orderOrganization ?? {}),
          },
        },
        {
          ...selectedTicket,
          eventUUID:
            (typeof selectedTicket.eventUUID === "string" &&
              selectedTicket.eventUUID) ||
            event.uuid,
          organizationUUID:
            selectedTicket.organizationUUID ||
            (event as { organizationUUID?: string }).organizationUUID ||
            (orderOrganization?.uuid as string | undefined),
        },
        sheetWallet,
      );
      if (error) {
        setWalletError(error);
        return;
      }
      const nextAdded = [...addedWalletKeys, addedKey];
      setAddedWalletKeys(nextAdded);
      const nextIndex = walletTickets.findIndex(
        (ticket) => !nextAdded.includes(walletTicketKey(ticket)),
      );
      if (nextIndex < 0) {
        setWalletSheetOpen(false);
        return;
      }
      setSelectedWalletTicket(nextIndex);
    } catch {
      setWalletError(
        "Could not add this pass to your wallet. Please try again.",
      );
    } finally {
      setWalletSaving(false);
    }
  };

  if (!showWalletCta || !mounted) return null;

  const allAddedLabel =
    passWallets.length === 1
      ? passWallets[0] === "apple"
        ? "All tickets added to Apple Wallet"
        : "All tickets added to Google Wallet"
      : "All tickets added to your wallet";

  const footer = (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-50 w-full max-w-none",
        "bg-h-surface text-h-foreground shadow-none",
        "border-t border-h-border",
        "px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]",
      )}
      style={accentStyle}
    >
      {allWalletTicketsAdded ? (
        <p className="text-center text-sm font-medium text-h-muted">
          {allAddedLabel}
        </p>
      ) : passWallets[0] ? (
        <Button
          size="lg"
          className="w-full"
          onClick={() => openWalletSheet(passWallets[0])}
        >
          {phoneWalletLabel(passWallets[0])}
        </Button>
      ) : null}
    </div>
  );

  return (
    <>
      {createPortal(footer, document.body)}
      <Drawer
        open={walletSheetOpen}
        onOpenChange={(open) => {
          if (!open && walletSaving) return;
          setWalletSheetOpen(open);
          if (!open) setWalletError("");
        }}
      >
        <DrawerContent
          className="pb-[calc(16px+env(safe-area-inset-bottom,0px))]"
          style={accentStyle}
        >
          <DrawerHeader>
            <DrawerTitle>Choose a seat</DrawerTitle>
            <DrawerDescription>
              Tickets are added one at a time.
            </DrawerDescription>
          </DrawerHeader>
          <DrawerBody className="mt-0 max-h-[50vh] overflow-y-auto">
            <RadioGroup
              layout="card"
              aria-label="Tickets"
              value={selectedKey}
              onValueChange={(value) => {
                const index = walletTickets.findIndex(
                  (t) => walletTicketKey(t) === value,
                );
                if (index >= 0) setSelectedWalletTicket(index);
              }}
            >
              {walletTickets.map((ticket, index) => {
                const key = walletTicketKey(ticket) || String(index);
                const added = addedWalletKeySet.has(key);
                return (
                  <RadioGroupItem
                    key={key}
                    value={key}
                    label={seatLabel(ticket)}
                    disabled={added || walletSaving}
                    meta={
                      added ? (
                        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-h-muted">
                          ADDED
                        </span>
                      ) : undefined
                    }
                  />
                );
              })}
            </RadioGroup>
            {walletError ? (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {walletError}
              </p>
            ) : null}
          </DrawerBody>
          <DrawerFooter>
            <Button
              size="lg"
              className="w-full"
              disabled={
                walletSaving || !selectedTicket || selectedTicketAdded
              }
              onClick={() => void addSelectedTicketToWallet()}
            >
              {walletSaving
                ? "Adding…"
                : sheetWallet
                  ? phoneWalletLabel(sheetWallet)
                  : "Add to wallet"}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}