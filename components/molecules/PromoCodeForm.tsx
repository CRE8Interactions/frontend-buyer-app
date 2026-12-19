"use client";

import { useState } from "react";
import { Button as LibButton } from "@/components/ui/button";
import RedemptionCodeField, {
  redemptionFieldErrorMessage,
} from "@/components/molecules/RedemptionCodeField";
import {
  formString,
  normalizeRedemptionCode,
  redemptionCodeBlurFieldError,
  redemptionCodeSubmitError,
  type FieldVariant,
  type RedemptionCodeFieldError,
} from "@/lib/fieldValidation";

/** Rejection copy to show, or null once the code is applied. */
export type PromoRedeemResult = { rejectedMessage: string } | null;

/**
 * Keeps the typed code and its error local. Checkout re-renders the Stripe
 * Payment Element and the whole order summary, so holding these on the page
 * made each keystroke rebuild all of it.
 */
export default function PromoCodeForm({
  onRedeem,
  variant = "dark",
}: {
  onRedeem: (code: string) => Promise<PromoRedeemResult>;
  variant?: FieldVariant;
}) {
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState<RedemptionCodeFieldError>(null);
  const [rejectedMessage, setRejectedMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (typed: string) => {
    if (submitting) return;
    const submitError = redemptionCodeSubmitError(typed);
    if (submitError) {
      setFieldError(submitError);
      setRejectedMessage("");
      return;
    }
    setSubmitting(true);
    setFieldError(null);
    setRejectedMessage("");
    const result = await onRedeem(typed);
    setSubmitting(false);
    if (result) {
      setFieldError("rejected");
      setRejectedMessage(result.rejectedMessage);
    }
  };

  const visibleError = fieldError
    ? redemptionFieldErrorMessage(
        fieldError,
        "Promo code",
        rejectedMessage,
        null,
      )
    : null;

  return (
    <form
      noValidate
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(formString(new FormData(e.currentTarget), "promo") || code);
      }}
    >
      <div className="flex items-end gap-2">
        <RedemptionCodeField
          id="promo"
          name="promo"
          label="Promo code"
          hideLabel
          suppressError
          variant={variant}
          value={code}
          placeholder="Enter code"
          enterKeyHint="done"
          error={fieldError}
          rejectedMessage={rejectedMessage}
          className="min-w-0 flex-1"
          inputStyle="checkout"
          onChange={(value) => {
            setCode(value);
            setFieldError(null);
            setRejectedMessage("");
          }}
          onBlur={(value) =>
            setFieldError((current) =>
              redemptionCodeBlurFieldError(current, value),
            )
          }
        />
        <LibButton
          type="submit"
          variant="secondary"
          size="lg"
          className="shrink-0"
          disabled={!normalizeRedemptionCode(code)}
          pending={submitting}
        >
          Apply
        </LibButton>
      </div>
      {visibleError ? (
        <p role="alert" className="text-sm text-h-danger">
          {visibleError}
        </p>
      ) : null}
    </form>
  );
}