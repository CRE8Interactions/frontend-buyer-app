"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Link } from "@/components/ui/link";
import { cn } from "@/lib/utils";

export default function SmsOptIn({
  checked,
  onChange,
  disabled = false,
  id = "sms-opt-in",
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
}) {
  return (
    <Checkbox
      id={id}
      checked={checked}
      disabled={disabled}
      onCheckedChange={(value) => onChange(value === true)}
      label={
        <span className="text-sm font-normal leading-snug text-h-muted">
          I agree to receive recurring automated text messages from Blocktickets at the mobile number I
          provide, including account notices, ticket updates, and event offers. Consent is not a condition of
          creating an account or buying tickets. Message frequency varies. Message and data rates may apply.
          Reply STOP to cancel and HELP for help. See our{" "}
          <Link href="/privacy-policy/" target="_blank" rel="noopener noreferrer">
            Privacy Policy
          </Link>{" "}
          and{" "}
          <Link href="/terms-conditions/" target="_blank" rel="noopener noreferrer">
            Terms &amp; Conditions
          </Link>
          .
        </span>
      }
      wrapperClassName={cn("w-full", className)}
    />
  );
}