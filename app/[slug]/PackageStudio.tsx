"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { CalendarCheck, MapPin, Ticket } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import { Card } from "@/components/ui/card";
import { Description } from "@/components/ui/description";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { checkoutDialogAccentStyle } from "@/lib/checkoutBranding";
import { onColor } from "@/app/[slug]/teams";
import { getPackageFE, placePackageIntoCart } from "@/lib/api";
import { setCheckoutLoaderItemCount, setStoredCart } from "@/lib/cart";
import CheckoutHandoffOverlay from "@/components/molecules/CheckoutHandoffOverlay";
import { navigateToCheckoutCart } from "@/lib/checkoutNavigation";
import {
  packageSeatmapStorefrontPath,
  rememberCheckoutPackageSeatmapPath,
} from "@/lib/checkoutStartOver";
import { hideIntercomLauncher } from "@/lib/intercom";
import {
  createPackageLookupTables,
  type PackagePurchaseLog,
} from "@/lib/packageSeatmapLookups";
import type { SeatmapBackground, SeatmapMapping } from "@/lib/seatmapLookups";
import {
  dateChip,
  formatCurrency,
  formatEventWhen,
  imageUrl,
  sortByDate,
  type TimezoneLike,
} from "@/lib/helpers";
import {
  storeCartSession,
  trackAddToCart,
  type TrackingOrganization,
} from "@/lib/tracking";
import useFiltersStore from "@/stores/filtersStore";
import useSeatmapStore from "@/stores/seatmapStore";
import BuyCard, { Pic } from "./BuyCard";
import SeasonScene from "./SeasonScene";
import { installSeats, levelsOf } from "./SeasonSeatmap";
import PageHead from "./PageHead";
import {
  packageAddedFeeLines,
  packageCustomFeeLines,
  previewPackageCharge,
  type WebsiteSeatFees,
} from "@/lib/packagePrice";
import type { Team } from "./teams";

type PackageTicket = {
  id?: string | number;
  sectionId?: string;
  seatId?: string;
  rowId?: string;
  generalAdmission?: boolean;
  GA?: boolean;
  price?: number;
  quantity?: number;
  on_sale_status?: string;
  [key: string]: unknown;
};

type EventPackage = {
  id: number | string;
  uuid?: string;
  name?: string;
  description?: string;
  image?: { url?: string };
  start?: string;
  end?: string;
  maxQuantity?: number;
  minQuantity?: number;
  pricingTiers?: { price?: number }[];
  package_tickets?: PackageTicket[];
  seatmap?: {
    id?: string | number;
    mapping?: SeatmapMapping;
    background?: unknown;
    seat_border_radius?: number;
    max_scale?: number;
  };
  events?: {
    name?: string;
    start?: string;
    slug?: string;
    seoUrl?: string;
    shortCode?: string;
    venue?: { name?: string; timezone?: string };
  }[];
  venue?: { name?: string; slug?: string; timezone?: string };
  organization?: TrackingOrganization & { name?: string; slug?: string };
  websiteSeatFees?: WebsiteSeatFees | null;
  customFees?: unknown;
  customFee?: unknown;
  /** API often attaches the full utility.timezones() config object here. */
  timezone?: TimezoneLike;
};

type PackageInventory = {
  package_tickets?: PackageTicket[];
  seatmap?: EventPackage["seatmap"];
  purchaseLog: PackagePurchaseLog | null;
};

function normalizeBackground(raw: unknown): SeatmapBackground | null {
  if (!raw) return null;
  if (typeof raw === "string") {
    return { url: raw, width: 1000, height: 1000 };
  }
  const obj = raw as {
    url?: string;
    width?: number;
    height?: number;
  };
  if (!obj.url) return null;
  return {
    url: obj.url,
    width: Number(obj.width) || 1000,
    height: Number(obj.height) || 1000,
  };
}

function toDisplayPackage(full: EventPackage): EventPackage {
  // Omit heavy inventory fields from React state.
  const display = { ...full };
  delete display.package_tickets;
  delete display.seatmap;
  return display;
}

const MAX_SEATS = 20;

/** A season package, in the same frame as every other page a team links to: the head, the print and the included games on the stage, the buy card.
 *  The package, its games and its seat map come from the API. The seat map and the cart are the real flow, unchanged. */
export default function PackageStudio({
  team,
  packageId,
  backHref,
}: {
  team: Team;
  packageId: string;
  backHref: string;
}) {
  const router = useRouter();
  const [pkg, setPkg] = useState<EventPackage | null>(null);
  const [hasSeatmap, setHasSeatmap] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [seatmapOpen, setSeatmapOpen] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [handoffToCheckout, setHandoffToCheckout] = useState(false);
  const [phase, setPhase] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [levels, setLevels] = useState<{ price: number; seats: number }[]>([]);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const inventoryRef = useRef<PackageInventory | null>(null);
  const autoSeatmapOpenedRef = useRef(false);
  const searchParams = useSearchParams();

  const setLoadingTicketGroups = useFiltersStore(
    (s) => s.setLoadingTicketGroups,
  );

  const selectedFromMap = useSeatmapStore((s) => s.selectedFromMap);
  const totalCount = useSeatmapStore((s) => s.totalCount);
  const totalPrice = useSeatmapStore((s) => s.totalPrice);
  const resetMapSelection = useSeatmapStore((s) => s.resetMapSelection);
  const seatedError = useSeatmapStore((s) => s.seatedError);
  const setSeatedError = useSeatmapStore((s) => s.setSeatedError);
  const seatmapDialogAccent = useMemo(
    () =>
      checkoutDialogAccentStyle(team.color, team.onColor ?? onColor(team.color)),
    [team.color, team.onColor],
  );

  useEffect(() => {
    let cancelled = false;
    inventoryRef.current = null;

    getPackageFE(packageId)
      .then((res) => {
        if (cancelled) return;
        const data = res.data as {
          eventPackage?: EventPackage;
          purchaseLog?: PackagePurchaseLog;
        };
        const full = data?.eventPackage ?? (res.data as EventPackage) ?? null;
        if (!full) {
          setPkg(null);
          return;
        }

        // Keep the 30MB+ inventory out of React state so renders stay responsive.
        inventoryRef.current = {
          package_tickets: full.package_tickets,
          seatmap: full.seatmap,
          purchaseLog: data?.purchaseLog ?? null,
        };
        setHasSeatmap(
          Boolean(
            full.seatmap?.mapping &&
              normalizeBackground(full.seatmap?.background),
          ),
        );
        setPkg(toDisplayPackage(full));
      })
      .catch(() => {
        if (!cancelled) setError("Could not load this package.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [packageId]);

  useEffect(() => {
    if (!pkg) return;
    const cap = pkg.maxQuantity ?? null;
    useFiltersStore.getState().setEventTicketLimit(cap);
    useSeatmapStore.setState({ eventTicketLimit: cap });
    return () => {
      useFiltersStore.getState().setEventTicketLimit(null);
      useSeatmapStore.setState({ eventTicketLimit: null });
    };
  }, [pkg?.id, pkg?.maxQuantity]);

  const unitPrice = Number(pkg?.pricingTiers?.[0]?.price) || 0;
  const fromPrice = unitPrice > 0 ? unitPrice : undefined;
  const events = sortByDate(pkg?.events || []);

  const packagePriceNotes = useMemo(() => {
    if (!pkg || !fromPrice) return undefined;
    const charge = previewPackageCharge({
      ticketSubtotal: fromPrice,
      seatCount: 1,
      seatFees: pkg.websiteSeatFees,
      customFees: packageCustomFeeLines(pkg),
    });
    const added = packageAddedFeeLines(charge);
    if (added.length === 0) return ["Taxes and fees included"];
    return added.map((line) => `+ ${formatCurrency(line.amount)} ${line.name}`);
  }, [pkg, fromPrice]);

  const closeSeatmap = () => {
    setSeatmapOpen(false);
    resetMapSelection();
  };

  /* The seat page is the shared one (SeasonScene, the same full-screen map and dock the season and single-event pages use). A package only has to say where its seats
     come from: its tickets become the seat tables, installed through the same installSeats the other pages end in. */
  const startSeatmapSelection = useCallback(
    (originPoint?: { x: number; y: number }) => {
      if (!pkg) return false;
      setError("");

      const inventory = inventoryRef.current;
      if (!hasSeatmap || !inventory?.seatmap?.mapping) {
        setError(
          "Seat selection is not available for this package yet. Please try again later.",
        );
        return false;
      }

      setOrigin(
        originPoint ?? {
          x: Math.round(window.innerWidth / 2),
          y: Math.round(window.innerHeight - 60),
        },
      );
      hideIntercomLauncher();
      setLoadingTicketGroups(false);
      setPhase("loading");
      setSeatmapOpen(true);

      // Defer the heavy lookup build so the scene can paint first.
      window.setTimeout(() => {
        try {
          const mapping = (inventory.seatmap?.mapping || null) as SeatmapMapping | null;
          const lookups = createPackageLookupTables(
            { ...pkg, package_tickets: inventory.package_tickets },
            inventory.purchaseLog,
            mapping,
          );
          installSeats({
            map: inventory.seatmap as Record<string, unknown>,
            lookup: lookups.seatLookupTable,
            offers: lookups.seatOffersLookupTable,
            sectionLookup: lookups.sectionLookupTable,
            event: {
              venue: pkg.venue,
              organization: pkg.organization,
              name: pkg.name,
            },
            maxSeats: pkg.maxQuantity ?? MAX_SEATS,
          });
          resetMapSelection();
          setLevels(levelsOf(lookups.seatLookupTable));
          setPhase("ready");
        } catch {
          setPhase("error");
        }
      }, 50);
      return true;
    },
    [hasSeatmap, pkg, resetMapSelection, setLoadingTicketGroups],
  );

  const openSeatmap = (e?: React.MouseEvent<HTMLElement>) => {
    const r = e?.currentTarget.getBoundingClientRect();
    startSeatmapSelection(
      r
        ? {
            x: Math.round(r.left + r.width / 2),
            y: Math.round(r.top + r.height / 2),
          }
        : undefined,
    );
  };

  useEffect(() => {
    if (autoSeatmapOpenedRef.current || loading || !pkg) return;
    if (!searchParams.has("seats")) return;
    autoSeatmapOpenedRef.current = true;
    startSeatmapSelection();
  }, [loading, pkg, searchParams, startSeatmapSelection]);

  const checkout = async () => {
    if (!pkg || !selectedFromMap.length || checkingOut) return;
    setCheckingOut(true);
    setError("");
    try {
      const res = await placePackageIntoCart({
        eventPackageId: pkg.id,
        packageTickets: selectedFromMap,
      });
      const cartId =
        (res.data as { cartId?: string | number })?.cartId ??
        (res.data as { id?: string | number })?.id;
      if (cartId != null) {
        const packageUuid = String(pkg.uuid ?? packageId);
        rememberCheckoutPackageSeatmapPath(
          packageSeatmapStorefrontPath(backHref, packageUuid),
          team.slug,
        );
        setStoredCart(cartId, totalCount || selectedFromMap.length);
        setCheckoutLoaderItemCount(events.length || 1);
        trackAddToCart({
          organization: pkg.organization,
          cart: res.data,
        });
        storeCartSession({
          cartId: (res.data as { cartId?: string | number })?.cartId,
          sessionId: (res.data as { sessionId?: string })?.sessionId,
        });
        setHandoffToCheckout(true);
        await navigateToCheckoutCart(cartId, router);
        return;
      }
      setSeatedError({ title: "Could not start checkout", message: "The cart could not be created. Please try again.", buttonText: "Close" });
      setCheckingOut(false);
    } catch (err: unknown) {
      const message =
        err &&
        typeof err === "object" &&
        "response" in err &&
        (err as { response?: { data?: { error?: { message?: string } } } })
          .response?.data?.error?.message
          ? (err as { response: { data: { error: { message: string } } } })
              .response.data.error.message
          : "Selected seats are not available.";
      setSeatedError({
        title: "Selected tickets not available",
        message,
        buttonText: "Close",
      });
      setCheckingOut(false);
    }
  };

  const tz = pkg?.timezone || events[0]?.venue?.timezone;
  const span = events.length > 1
    ? `${formatEventWhen(events[0].start, tz, "MMM D")} – ${formatEventWhen(events[events.length - 1].start, tz, "MMM D, YYYY")}`
    : events[0] ? formatEventWhen(events[0].start, tz, "MMM D, YYYY") : "";
  const perOrder = pkg?.maxQuantity ? (pkg.minQuantity && pkg.minQuantity > 1 ? `${pkg.minQuantity} to ${pkg.maxQuantity}` : `Up to ${pkg.maxQuantity}`) : "";
  const rows: [string, string][] = [];
  if (events.length) rows.push(["Games", String(events.length)]);
  if (perOrder) rows.push(["Seats per order", perOrder]);

  return (
    <>
    <div className="n-wrap pg-page pg-pack has-bar" inert={seatmapOpen} aria-hidden={seatmapOpen || undefined}>
      <PageHead back={{ href: backHref, label: team.name }} title={pkg?.name ?? "Season package"} mark={team.crest}>
        {pkg && (
          <p className="pg-facts">
            {pkg.venue?.name && <span><MapPin weight="bold" aria-hidden />{pkg.venue.name}</span>}
            {events.length > 0 && <span><Ticket weight="bold" aria-hidden />{events.length} {events.length === 1 ? "game" : "games"}</span>}
            {span && <span><CalendarCheck weight="bold" aria-hidden />{span}</span>}
          </p>
        )}
      </PageHead>

      {loading ? (
        <section className="pg-two" aria-label="Loading package" aria-busy="true">
          <Skeleton className="h-[420px] rounded-[28px]" />
          <Skeleton className="h-[260px] rounded-[28px]" />
        </section>
      ) : !pkg ? (
        <Card variant="secondary" className="p-6">
          <Empty>
            <EmptyHeader><EmptyTitle>Package not found</EmptyTitle><EmptyDescription>{error || "This package is no longer on sale or the link is out of date."}</EmptyDescription></EmptyHeader>
            <Button href={backHref} variant="secondary">Back to {team.name}</Button>
          </Empty>
        </Card>
      ) : (
        <section className="pg-two" aria-label="Package">
          <div className="pg-vis">
            <Pic src={imageUrl(pkg.image, team.crest)} />
            {pkg.description && pkg.description !== "None" && <Description className="text-balance px-2 text-center">{pkg.description}</Description>}
            {events.length > 0 && (
              <div className="grid gap-2">
                <h2 className="pg-sub">Included games</h2>
                <ul className="pg-evs">
                  {events.map((ev, i) => {
                    const chip = dateChip(ev.start, tz);
                    return (
                      <li key={i} className="pg-ev">
                        <span className="pg-ev-d" aria-hidden><small>{chip.m}</small><b>{chip.d}</b></span>
                        <span className="pg-ev-t"><b>{ev.name}</b><span>{formatEventWhen(ev.start, tz)}</span></span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
          <div className="pg-stick">
            <BuyCard kicker="Season package, from" price={formatCurrency(fromPrice)} priceNotes={packagePriceNotes} rows={rows} cta="Choose your seats" onClick={openSeatmap}
              error={seatmapOpen ? "" : error} note="Pick your seats on the stadium map." />
          </div>
        </section>
      )}

    </div>

    <AnimatePresence>
      {seatmapOpen && pkg && (
        <SeasonScene key="scene" team={team} games={[]} n={1} phase={phase} levels={levels} maxSeats={pkg.maxQuantity ?? MAX_SEATS} origin={origin}
          venueName={pkg.venue?.name ?? team.name} venueSlug={pkg.venue?.slug} startParty={Math.min(Math.max(pkg.minQuantity ?? 1, 1), pkg.maxQuantity ?? MAX_SEATS)}
          onBack={closeSeatmap} onPay={checkout}
          eventMode={{
            title: pkg.name ?? "Season package", backLabel: "Back to the package", detailsTitle: "Included games",
            detailsText: `${events.length} ${events.length === 1 ? "game" : "games"}${span ? ` · ${span}` : ""}`,
            details: (
              <div className="grid gap-4 text-[15px]">
                {pkg.description && pkg.description !== "None" ? <p className="text-h-muted">{pkg.description}</p> : null}
                <ul className="m-0 grid list-none gap-2 p-0">
                  {events.map((ev, i) => {
                    const chip = dateChip(ev.start, tz);
                    return (
                      <li key={i} className="flex items-center gap-3 rounded-2xl bg-h-surface-secondary p-2.5 pr-4">
                        <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-h-surface-tertiary text-center leading-none" aria-hidden><span className="grid gap-0.5"><small className="text-xs font-semibold text-h-muted">{chip.m}</small><b className="text-xl font-semibold tabular-nums">{chip.d}</b></span></span>
                        <span className="grid min-w-0 gap-0.5"><b className="font-semibold">{ev.name}</b><span className="text-sm text-h-muted tabular-nums">{formatEventWhen(ev.start, tz)}</span></span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ),
          }} />
      )}
    </AnimatePresence>

      <AlertDialog open={!!seatedError} onOpenChange={(o) => { if (!o) setSeatedError(null); }}>
        <AlertDialogContent size="sm" style={seatmapDialogAccent}>
          <AlertDialogHeader>
            <AlertDialogTitle>{seatedError?.title}</AlertDialogTitle>
            <AlertDialogDescription>{seatedError?.message}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setSeatedError(null)}>{seatedError?.buttonText || "Close"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {handoffToCheckout ? <CheckoutHandoffOverlay /> : null}
    </>
  );
}
