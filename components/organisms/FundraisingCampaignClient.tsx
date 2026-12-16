"use client";

import { useEffect, useMemo, useState } from "react";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import AppShell from "@/components/templates/AppShell";
import DeadEndActions from "@/components/organisms/DeadEndActions";
import Drawer from "@/components/ui/hairline-drawer";
import Button from "@/components/atoms/Button";
import { Button as LibButton } from "@/components/ui/button";
import PageSkeleton from "@/components/molecules/PageSkeleton";
import { cardCls } from "@/components/molecules/Card";
import { Input, Label } from "@/components/atoms/form";
import {
  confirmLandingPageDonation,
  createLandingPageDonationIntent,
  getPublicFundraisingCampaign,
} from "@/lib/api";
import { formatCurrency, imageUrl } from "@/lib/helpers";

type Campaign = {
  slug: string;
  title?: string;
  description?: string;
  heroImage?: unknown;
  enableLandingPageDonation?: boolean;
  organizationUUID?: string;
  accentColor?: string;
  suggestedAmounts?: Array<number | string>;
  participants?: Array<{ uuid: string; name: string }>;
  [key: string]: unknown;
};

function parseAmount(value: string | number) {
  const amount = Number(String(value || "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

function DonationForm({
  donationAmount,
  platformFee,
  processingFee,
  totalCharge,
  onSuccess,
  onError,
}: {
  donationAmount: number;
  platformFee: number;
  processingFee: number;
  totalCharge: number;
  onSuccess: () => void;
  onError: (msg: string) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setSubmitting(true);
    onError("");
    try {
      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        redirect: "if_required",
      });
      if (error) {
        onError(error.message || "Payment failed.");
        return;
      }
      if (paymentIntent?.status === "succeeded") {
        await confirmLandingPageDonation(paymentIntent.id);
        onSuccess();
      }
    } catch {
      onError("Unable to complete your donation right now.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <PaymentElement options={{ wallets: { link: "never" } }} />
      <div className={`${cardCls} space-y-2 p-4`}>
        <div className="flex justify-between text-[14px]">
          <span className="text-ink2">Donation</span>
          <span>{formatCurrency(donationAmount)}</span>
        </div>
        {platformFee > 0 ? (
          <div className="flex justify-between text-[14px]">
            <span className="text-ink2">Platform fee</span>
            <span>{formatCurrency(platformFee)}</span>
          </div>
        ) : null}
        {processingFee > 0 ? (
          <div className="flex justify-between text-[14px]">
            <span className="text-ink2">Processing fee</span>
            <span>{formatCurrency(processingFee)}</span>
          </div>
        ) : null}
        <div className="flex justify-between border-t border-white/10 pt-2 font-semibold">
          <span>Total</span>
          <span>{formatCurrency(totalCharge)}</span>
        </div>
      </div>
      <LibButton type="submit" className="w-full disabled:opacity-50" disabled={!stripe || submitting} pending={submitting}>
        Complete donation
      </LibButton>
    </form>
  );
}

export function FundraisingCampaignClient({
  campaignSlug,
  organizationUUID,
  organizationSlug,
}: {
  campaignSlug: string;
  organizationUUID?: string;
  organizationSlug?: string;
}) {
  const [loading, setLoading] = useState(true);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [loadError, setLoadError] = useState("");
  const [amount, setAmount] = useState("");
  const [participantUuid, setParticipantUuid] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [donorName, setDonorName] = useState("");
  const [donorEmail, setDonorEmail] = useState("");
  const [donorMessage, setDonorMessage] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loadingIntent, setLoadingIntent] = useState(false);
  const [clientSecret, setClientSecret] = useState("");
  const [stripePromise, setStripePromise] = useState<Stripe | null>(null);
  const [pricing, setPricing] = useState({
    donationAmount: 0,
    platformFee: 0,
    processingFee: 0,
    totalCharge: 0,
  });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getPublicFundraisingCampaign(campaignSlug, {
      organizationUUID,
      organizationSlug,
    })
      .then((res) => {
        if (cancelled) return;
        const c = res?.data?.campaign as Campaign | null;
        setCampaign(c);
        if (!c) setLoadError("This fundraiser is unavailable.");
        const presets = c?.suggestedAmounts || [];
        if (presets.length) {
          setAmount(String(presets[Math.floor(presets.length / 2)]));
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError("This fundraiser is unavailable or no longer active.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [campaignSlug, organizationUUID, organizationSlug]);

  const presets = useMemo(
    () => (campaign?.suggestedAmounts || []).map((a) => parseAmount(a)).filter(Boolean),
    [campaign],
  );

  const startDonation = async () => {
    if (!campaign) return;
    const donationAmount = parseAmount(amount);
    if (donationAmount <= 0) {
      setError("Select or enter a donation amount.");
      return;
    }
    if (!anonymous && !donorEmail.trim()) {
      setError("Email is required unless donating anonymously.");
      return;
    }
    setError("");
    setLoadingIntent(true);
    setClientSecret("");
    setStripePromise(null);
    try {
      const response = await createLandingPageDonationIntent(campaign.slug, {
        organizationUUID: organizationUUID || campaign.organizationUUID,
        organizationSlug: organizationSlug || undefined,
        donationAmount,
        participantUuid,
        anonymous,
        donorMessage,
        donorName: anonymous ? "" : donorName,
        donorEmail: anonymous ? "" : donorEmail,
      });
      const data = response?.data || {};
      if (!data.clientSecret) throw new Error("Missing payment session");
      setPricing({
        donationAmount: Number(data.donationAmount || donationAmount),
        platformFee: Number(data.platformFee || 0),
        processingFee: Number(data.processingFee || 0),
        totalCharge: Number(data.totalCharge || donationAmount),
      });
      setClientSecret(data.clientSecret);
      const key = process.env.NEXT_PUBLIC_STRIPE_KEY;
      if (!key) throw new Error("Missing Stripe key");
      const stripe = data.connectedAccountId
        ? await loadStripe(key, { stripeAccount: data.connectedAccountId })
        : await loadStripe(key);
      setStripePromise(stripe);
    } catch {
      setError("Unable to start checkout. Please try again.");
    } finally {
      setLoadingIntent(false);
    }
  };

  if (loading) {
    return <PageSkeleton variant="detail" label="Loading fundraiser" className="min-h-[40vh]" />;
  }

  if (loadError || !campaign) {
    return (
      <div className="mx-auto grid min-h-[60vh] w-full max-w-[480px] content-center justify-items-center gap-8 text-center">
        <Drawer auto style={{ width: "min(264px,68vw)" }} label="A filing cabinet of three drawers, nothing inside" />
        <div className="grid gap-3">
          <p className="text-[20px] font-normal text-ink2">Fundraiser</p>
          <h1 className="text-balance text-[clamp(26px,7vw,32px)] font-semibold leading-[1.1] tracking-[-0.03em]">We can’t find that fundraiser.</h1>
          <p className="mx-auto max-w-[36ch] text-[16px] leading-snug text-ink2">The link may be old, or the campaign may have ended. Check the address, or pick up from somewhere else.</p>
        </div>
        <div className="w-full max-w-[360px]"><DeadEndActions /></div>
      </div>
    );
  }

  if (success) {
    return (
      <div className={`${cardCls} mx-auto max-w-lg p-8 text-center`}>
        <h1 className="text-[28px] font-semibold">Thank you!</h1>
        <p className="mt-2 text-ink2">
          Your donation to {campaign.title} was successful.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl pb-16">
      <div className={`${cardCls} overflow-hidden`}>
        {campaign.heroImage ? (
          <div className="aspect-[21/9] bg-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl(campaign.heroImage as never)}
              alt=""
              className="h-full w-full object-cover"
            />
          </div>
        ) : null}
        <div className="p-6">
          <h1 className="text-[clamp(28px,4vw,36px)] font-semibold tracking-[-0.02em]">
            {campaign.title}
          </h1>
          {campaign.description ? (
            <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-ink2">
              {campaign.description}
            </p>
          ) : null}
        </div>
      </div>

      {campaign.enableLandingPageDonation ? (
        <div className={`${cardCls} mt-6 p-6`}>
          <h2 className="text-[16px] font-semibold">Donate</h2>
          {error ? (
            <p className="mt-3 text-[14px] text-red-400">{error}</p>
          ) : null}

          {!clientSecret ? (
            <div className="mt-4 space-y-4">
              {campaign.participants?.length ? (
                <div>
                  <Label htmlFor="participant">Support</Label>
                  <select
                    id="participant"
                    className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-background px-4 text-[15px] text-white outline-none focus:border-primary"
                    value={participantUuid}
                    onChange={(e) => setParticipantUuid(e.target.value)}
                  >
                    <option value="">General campaign fund</option>
                    {campaign.participants.map((p) => (
                      <option key={p.uuid} value={p.uuid}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {presets.length ? (
                <div className="flex flex-wrap gap-2">
                  {presets.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setAmount(String(p))}
                      className={`rounded-full border px-4 py-2 text-[14px] font-semibold transition-colors ${
                        parseAmount(amount) === p
                          ? "border-primary bg-primary/15 text-white"
                          : "border-white/15 bg-white/[0.04] text-ink2 hover:bg-white/[0.1]"
                      }`}
                    >
                      {formatCurrency(p)}
                    </button>
                  ))}
                </div>
              ) : null}

              <div>
                <Label htmlFor="amount">Amount</Label>
                <Input
                  id="amount"
                  className="mt-2"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="25"
                />
              </div>

              <label className="flex items-center gap-2 text-[14px] text-ink2">
                <input
                  type="checkbox"
                  checked={anonymous}
                  onChange={(e) => setAnonymous(e.target.checked)}
                />
                Donate anonymously
              </label>

              {!anonymous ? (
                <>
                  <div>
                    <Label htmlFor="donor-name">Name</Label>
                    <Input
                      id="donor-name"
                      className="mt-2"
                      value={donorName}
                      onChange={(e) => setDonorName(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="donor-email">Email</Label>
                    <Input
                      id="donor-email"
                      type="email"
                      className="mt-2"
                      value={donorEmail}
                      onChange={(e) => setDonorEmail(e.target.value)}
                    />
                  </div>
                </>
              ) : null}

              <div>
                <Label htmlFor="donor-msg">Message (optional)</Label>
                <Input
                  id="donor-msg"
                  className="mt-2"
                  value={donorMessage}
                  onChange={(e) => setDonorMessage(e.target.value)}
                />
              </div>

              <LibButton
                className="w-full disabled:opacity-50"
                disabled={loadingIntent}
                pending={loadingIntent}
                onClick={startDonation}
              >
                Continue to payment
              </LibButton>
            </div>
          ) : stripePromise ? (
            <Elements
              stripe={stripePromise}
              options={{
                clientSecret,
                appearance: {
                  theme: "night",
                  variables: {
                    // Stripe's iframe cannot read CSS variables: brand v0.1 dark tokens as hex
                    colorPrimary: "#97DD62",
                    colorBackground: "#151517",
                    colorText: "#F2F2F0",
                    colorTextSecondary: "#A6A6A8",
                    borderRadius: "12px",
                  },
                },
              }}
            >
              <DonationForm
                donationAmount={pricing.donationAmount}
                platformFee={pricing.platformFee}
                processingFee={pricing.processingFee}
                totalCharge={pricing.totalCharge}
                onSuccess={() => setSuccess(true)}
                onError={setError}
              />
            </Elements>
          ) : null}
        </div>
      ) : (
        <p className="mt-6 text-center text-[14px] text-ink2">
          Online donations are not enabled for this campaign.
        </p>
      )}
    </div>
  );
}
