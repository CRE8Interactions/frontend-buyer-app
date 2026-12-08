"use client";

import { useEffect, useState } from "react";
import { Copy, NavigationArrow } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/organisms/WalletParts";

/**
 * Directions to an address, opened the way each phone does it best. A web page cannot ask which map apps are installed, so:
 * - Android: a `geo:` link. The system opens the user's default map app, or shows its own chooser of the installed ones when there is no default.
 * - iPhone and iPad: there is no such link, so a small sheet lists Apple Maps, Google Maps and Waze (and copying the address). Each opens its app if it is
 *   installed and its website if not.
 * - A computer: Google Maps in a new tab.
 * The system is read once on the client (it is the one thing here that depends on it), so the server and the first paint always render the plain web link.
 */
type Os = "ios" | "android" | "other";
const osOf = (): Os => {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  return "other";
};

const ROW = "flex min-h-14 w-full touch-manipulation select-none items-center gap-4 rounded-[18px] px-4 text-left text-[17px] font-medium outline-none transition-colors active:bg-secondary [@media(hover:hover)]:hover:bg-secondary [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-ink2";

export default function DirectionsButton({ address }: { address: string }) {
  const [os, setOs] = useState<Os>("other");
  const [open, setOpen] = useState(false);
  useEffect(() => setOs(osOf()), []);
  const q = encodeURIComponent(address);
  const google = `https://www.google.com/maps/search/?api=1&query=${q}`;
  const href = os === "android" ? `geo:0,0?q=${q}` : os === "ios" ? "#" : google;

  return (
    <>
      <Button variant="tertiary" fullWidth asChild>
        <a href={href} {...(os === "other" ? { target: "_blank", rel: "noreferrer" } : {})} onClick={os === "ios" ? (e) => { e.preventDefault(); setOpen(true); } : undefined}>
          <NavigationArrow weight="bold" /> Directions
        </a>
      </Button>
      {os === "ios" && (
        <ResponsiveDialog open={open} onOpenChange={setOpen} title="Get directions" description={address}>
          <ul className="-mx-3 mt-1 flex w-full flex-col gap-1">
            <li><a className={ROW} href={`https://maps.apple.com/?q=${q}`} onClick={() => setOpen(false)}><NavigationArrow weight="bold" />Apple Maps</a></li>
            <li><a className={ROW} href={google} onClick={() => setOpen(false)}><NavigationArrow weight="bold" />Google Maps</a></li>
            <li><a className={ROW} href={`https://waze.com/ul?q=${q}&navigate=yes`} onClick={() => setOpen(false)}><NavigationArrow weight="bold" />Waze</a></li>
            <li>
              <button type="button" className={ROW} onClick={() => { navigator.clipboard?.writeText(address).then(() => toast("Address copied"), () => toast("Couldn’t copy the address")); setOpen(false); }}>
                <Copy weight="bold" />Copy address
              </button>
            </li>
          </ul>
        </ResponsiveDialog>
      )}
    </>
  );
}
