"use client";

import { cn } from "@/lib/utils";
import type { PhoneWalletKind } from "@/lib/phoneWallet";

const NAME: Record<PhoneWalletKind, string> = {
  apple: "Apple Wallet",
  google: "Google Wallet",
};
const BADGE: Record<PhoneWalletKind, string> = {
  apple: "/wallet/add-to-apple-wallet.svg",
  google: "/wallet/add-to-google-wallet.svg",
};
const RATIO: Record<PhoneWalletKind, number> = {
  apple: 110.095 / 34.016,
  google: 199 / 55,
};

export { BADGE, RATIO, NAME };

export default function WalletBadgeButton({
  kind,
  disabled,
  busy,
  onClick,
  className,
}: {
  kind: PhoneWalletKind;
  disabled?: boolean;
  busy?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled || busy}
      aria-label={`Add to ${NAME[kind]}`}
      aria-busy={busy || undefined}
      onClick={onClick}
      style={{ aspectRatio: RATIO[kind] }}
      className={cn(
        "relative block shrink-0 cursor-pointer rounded-[10px] outline-none h-no-highlight transform-gpu [touch-action:manipulation] select-none [-webkit-touch-callout:none]",
        "h-12",
        "[transition:transform_250ms_ease,filter_150ms_var(--e-out),opacity_150ms_var(--e-out)] motion-reduce:[transition:none]",
        "[@media(hover:hover)]:hover:brightness-110 active:[transform:scale(0.97)] focus-visible:h-focus-ring",
        "disabled:cursor-not-allowed disabled:opacity-60",
        className,
      )}
    >
      <img
        src={BADGE[kind]}
        alt=""
        draggable={false}
        className="block size-full select-none"
      />
      {busy ? (
        <span className="sr-only" role="status">
          Adding
        </span>
      ) : null}
    </button>
  );
}