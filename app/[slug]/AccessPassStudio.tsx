"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Ticket } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import { Card } from "@/components/ui/card";
import { Description } from "@/components/ui/description";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { getAccessPassTemplate, placeAccessPassIntoCart } from "@/lib/api";
import { setLastKnown, useAuth } from "@/lib/auth";
import { usePrefetchLogin } from "@/lib/usePrefetchLogin";
import { countCartItems, setStoredCart } from "@/lib/cart";
import CheckoutHandoffOverlay from "@/components/molecules/CheckoutHandoffOverlay";
import { navigateToCheckoutCart } from "@/lib/checkoutNavigation";
import { currentReturnPath, navigateToLogin } from "@/lib/loginNavigation";
import { rememberCheckoutAccessPassPath } from "@/lib/checkoutStartOver";
import { formatCurrency, getSingularOrPluralWord, imageUrl, type ApiImage } from "@/lib/helpers";
import BuyCard, { Pic } from "./BuyCard";
import PageHead from "./PageHead";
import type { Team } from "./teams";

type AccessPassTemplate = {
  id: number | string;
  uuid?: string;
  name?: string;
  description?: string;
  price?: number;
  isSoldOut?: boolean;
  artwork?: ApiImage;
  events?: unknown[];
  venue?: { name?: string; slug?: string; timezone?: string };
  organization?: { name?: string; slug?: string };
};

/* An access pass, in the same frame as every other page a team links to: the head, the print on the stage, the buy card. The pass, its price and its
   games come from the API; the buy button is the real flow (log in, add to cart, checkout). */
export default function AccessPassStudio({ team, uuid, backHref }: { team: Team; uuid: string; backHref: string }) {
  const router = useRouter();
  const { isAuthenticated, ready } = useAuth();
  usePrefetchLogin();
  const [pass, setPass] = useState<AccessPassTemplate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [buying, setBuying] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [handoffToCheckout, setHandoffToCheckout] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getAccessPassTemplate(uuid)
      .then((res) => {
        if (cancelled) return;
        const data = res.data;
        const template = Array.isArray(data) ? data[0] : data;
        setPass((template as AccessPassTemplate) ?? null);
      })
      .catch(() => { if (!cancelled) setError("Could not load this access pass."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [uuid]);

  const buy = async () => {
    if (!pass || !ready || buying || loggingIn) return;
    if (!isAuthenticated) {
      const from = currentReturnPath();
      setLastKnown(from);
      navigateToLogin(router, { from, onPending: () => setLoggingIn(true) });
      return;
    }
    if (pass.isSoldOut) return;
    setBuying(true);
    setError("");
    try {
      const res = await placeAccessPassIntoCart(pass.id);
      const c = res.data as { id?: string | number; cartId?: string | number };
      const cartId = c?.id ?? c?.cartId;
      if (cartId != null) {
        rememberCheckoutAccessPassPath(
          window.location.pathname + window.location.search,
          team.slug,
        );
        setStoredCart(
          cartId,
          countCartItems(c as never) || 1,
        );
        setHandoffToCheckout(true);
        await navigateToCheckoutCart(cartId, router);
        return;
      }
      setError("Cart could not be created. Please try again.");
      setBuying(false);
    } catch {
      setError("Unable to add access pass to cart.");
      setBuying(false);
    }
  };

  const games = pass?.events?.length || 0;
  const pending = buying || loggingIn;
  const cta = buying
    ? "Adding…"
    : loggingIn
      ? "Log in…"
      : pass?.isSoldOut
        ? "Sold out"
        : isAuthenticated
          ? "Checkout"
          : "Log in to buy";

  return (
    <div className="n-wrap pg-page pg-pass has-bar">
      <PageHead back={{ href: backHref, label: team.name }} title={pass?.name ?? "Access pass"} mark={team.crest}>
        {pass && (
          <p className="pg-facts">
            {pass.venue?.name && <span><MapPin weight="bold" aria-hidden />{pass.venue.name}</span>}
            {games > 0 && <span><Ticket weight="bold" aria-hidden />{games} {getSingularOrPluralWord(games, "game")}</span>}
          </p>
        )}
      </PageHead>

      {loading ? (
        <section className="pg-two" aria-label="Loading access pass" aria-busy="true">
          <Skeleton className="h-[360px] rounded-[28px]" />
          <Skeleton className="h-[260px] rounded-[28px]" />
        </section>
      ) : !pass ? (
        <Card variant="secondary" className="p-6">
          <Empty>
            <EmptyHeader><EmptyTitle>Access pass not found</EmptyTitle><EmptyDescription>{error || "This pass is no longer on sale or the link is out of date."}</EmptyDescription></EmptyHeader>
            <Button href={backHref} variant="secondary">Back to {team.name}</Button>
          </Empty>
        </Card>
      ) : (
        <section className="pg-two" aria-label="Access pass">
          <div className="pg-vis">
            <Pic src={imageUrl(pass.artwork, team.crest)} />
            {pass.description && pass.description !== "None" && <Description className="text-balance px-2 text-center">{pass.description}</Description>}
          </div>
          <div className="pg-stick">
            <BuyCard kicker="Access pass" price={formatCurrency(pass.price)} rows={games > 0 ? [["Games", String(games)]] : []}
              cta={cta} onClick={buy} disabled={pending || !!pass.isSoldOut} pending={pending} error={error}
              note="Taxes and fees included. Your pass lands in your wallet after checkout." />
          </div>
        </section>
      )}
      {handoffToCheckout ? <CheckoutHandoffOverlay /> : null}
    </div>
  );
}
