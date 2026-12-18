"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { marketingOptInLabel } from "@/lib/marketingOptIn";
import { cn } from "@/lib/utils";

export default function MarketingOptIn({
  checked,
  onChange,
  organizationName,
  optInMessage,
  disabled = false,
  id = "marketing-email-opt-in",
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  organizationName?: string | null;
  optInMessage?: string | null;
  disabled?: boolean;
  id?: string;
  className?: string;
}) {
  const label = marketingOptInLabel(organizationName, optInMessage);

  return (
    <Checkbox
      id={id}
      checked={checked}
      disabled={disabled}
      onCheckedChange={(value) => onChange(value === true)}
      label={
        <span className="text-sm font-normal leading-snug text-h-muted">
          {label}
        </span>
      }
      wrapperClassName={cn("w-full", className)}
    />
  );
}