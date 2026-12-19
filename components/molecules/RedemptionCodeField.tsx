"use client";

import type { InputHTMLAttributes } from "react";
import useAutoFocus from "@/hooks/useAutoFocus";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  FIELD_COPY,
  fieldClass,
  fieldErrorTextClass,
  fieldShowsError,
  requiredCopy,
  type FieldVariant,
  type RedemptionCodeFieldError,
} from "@/lib/fieldValidation";

export function redemptionFieldErrorMessage(
  error: RedemptionCodeFieldError,
  label: string | undefined,
  rejectedMessage: string | undefined,
  errorMessage: string | null | undefined,
) {
  if (error === "required") {
    return label === "Promo code"
      ? FIELD_COPY.promoCodeRequired
      : requiredCopy(label || "Access code");
  }
  if (error === "rejected") {
    return rejectedMessage || FIELD_COPY.accessCodeIncorrect;
  }
  if (error === "network") return FIELD_COPY.network;
  return errorMessage?.trim() || null;
}

export default function RedemptionCodeField({
  id,
  name,
  label,
  value,
  onChange,
  onBlur,
  error = null,
  errorMessage = null,
  rejectedMessage,
  disabled = false,
  variant = "light",
  placeholder,
  autoFocus = false,
  hideLabel = false,
  className = "",
  inputClassName = "",
  /** Checkout promo: shadcn Input with default field sizing and invalid state. */
  inputStyle = "default",
  /** Caller renders error (checkout: full width under input + Apply). */
  suppressError = false,
  ...rest
}: {
  id?: string;
  name?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: (value: string) => void;
  error?: RedemptionCodeFieldError;
  errorMessage?: string | null;
  rejectedMessage?: string;
  disabled?: boolean;
  variant?: FieldVariant;
  placeholder?: string;
  autoFocus?: boolean;
  hideLabel?: boolean;
  className?: string;
  inputClassName?: string;
  inputStyle?: "default" | "checkout";
  suppressError?: boolean;
} & Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "id" | "name" | "value" | "onChange" | "onBlur" | "onInput"
>) {
  const focusRef = useAutoFocus<HTMLInputElement>(autoFocus);
  const showLabel = Boolean(label) && !hideLabel;
  const invalid = fieldShowsError(Boolean(error), errorMessage);
  const sync = (next: string) => onChange(next);
  const visibleError = error
    ? redemptionFieldErrorMessage(error, label, rejectedMessage, errorMessage)
    : errorMessage?.trim() || null;

  const sharedHandlers = {
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => sync(e.target.value),
    onInput: (e: React.FormEvent<HTMLInputElement>) =>
      sync(e.currentTarget.value),
    onBlur: (e: React.FocusEvent<HTMLInputElement>) =>
      onBlur?.(e.currentTarget.value),
  };

  return (
    <div className={className}>
      {showLabel ? (
        <label
          htmlFor={id}
          className={
            variant === "dark"
              ? "block text-[12px] font-semibold uppercase tracking-[0.1em] text-[#9DA2B3]"
              : "text-[12px] font-semibold text-[#4a5567]"
          }
        >
          {label}
        </label>
      ) : null}
      {inputStyle === "checkout" ? (
        <Input
          id={id}
          name={name}
          type="text"
          variant="primary"
          size="lg"
          fullWidth
          isInvalid={invalid}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          ref={focusRef}
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          className={cn(showLabel && "mt-2", "w-full", inputClassName)}
          {...rest}
          {...sharedHandlers}
        />
      ) : (
        <input
          id={id}
          name={name}
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          ref={focusRef}
          value={value}
          disabled={disabled}
          aria-invalid={invalid}
          placeholder={placeholder}
          className={`${showLabel ? "mt-2" : ""} ${fieldClass(variant, invalid)} ${inputClassName}`}
          {...rest}
          {...sharedHandlers}
        />
      )}
      {visibleError && !suppressError ? (
        <p className={fieldErrorTextClass(variant)} role="alert">
          {visibleError}
        </p>
      ) : null}
    </div>
  );
}