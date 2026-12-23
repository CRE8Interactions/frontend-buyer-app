"use client";

import { useState } from "react";
import { Button as LibButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  FIELD_COPY,
  formString,
  normalizeRedemptionCode,
  redemptionCodeBlurFieldError,
  redemptionCodeSubmitError,
  fieldShowsError,
  type RedemptionCodeFieldError,
} from "@/lib/fieldValidation";

/** Rejection copy to show, or null once the code is applied. */
export type PromoRedeemResult = { rejectedMessage: string } | null;

function promoFieldErrorMessage(
  error: RedemptionCodeFieldError,
  rejectedMessage: string,
) {
  if (error === "required") return FIELD_COPY.promoCodeRequired;
  if (error === "rejected") return rejectedMessage;
  if (error === "network") return FIELD_COPY.network;
  return null;
}

/**
 * Checkout promo row: field + Apply + alert under the row. State stays here so
 * keystrokes do not re-render the Stripe Payment Element on the checkout page.
 */
export default function PromoCodeForm({
  onRedeem,
}: {
  onRedeem: (code: string) => Promise<PromoRedeemResult>;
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
    try {
      const result = await onRedeem(typed);
      if (result) {
        setFieldError("rejected");
        setRejectedMessage(result.rejectedMessage);
      }
    } catch {
      setFieldError("rejected");
      setRejectedMessage(FIELD_COPY.network);
    } finally {
      setSubmitting(false);
    }
  };

  const invalid = fieldShowsError(Boolean(fieldError), null);
  const visibleError = fieldError
    ? promoFieldErrorMessage(fieldError, rejectedMessage)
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
        <Input
          id="promo"
          name="promo"
          type="text"
          variant="primary"
          size="lg"
          fullWidth
          isInvalid={invalid}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          enterKeyHint="done"
          value={code}
          disabled={submitting}
          placeholder="Enter code"
          className="min-w-0 flex-1"
          onChange={(e) => {
            setCode(e.target.value);
            setFieldError(null);
            setRejectedMessage("");
          }}
          onBlur={(e) => {
            const value = e.target.value;
            setFieldError((current) => redemptionCodeBlurFieldError(current, value));
          }}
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