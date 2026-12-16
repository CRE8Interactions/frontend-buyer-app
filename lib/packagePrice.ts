/** Legacy fan-app season package fee preview (frontend/src/utilities/packagePrice.js). */

function roundMoney(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export type PackageCustomFeeLine = {
  id: string | number;
  name: string;
  option: string;
  amount: number;
};

export type WebsiteSeatFees = {
  serviceFeeMode?: string;
  serviceFeePerSeat?: number | null;
  flatServiceFee?: number | null;
  taxPerSeat?: number | null;
  facilityFeePerSeat?: number | null;
  chargebackProtectionFeePerSeat?: number | null;
  processingFeePerSeat?: number | null;
  processingFeeWaived?: boolean;
};

export type PackageChargePreview = {
  subtotal: number;
  serviceFee: number;
  tax: number;
  facilityFee: number;
  chargebackProtectionFee: number;
  customFeeLines: { id: string | number; name: string; amount: number }[];
  customFeeTotal: number;
  processingFee: number;
  total: number;
};

export function packageCustomFeeLines(
  eventPackage?: {
    customFees?: unknown;
    customFee?: unknown;
  } | null,
): PackageCustomFeeLine[] {
  const raw = Array.isArray(eventPackage?.customFees)
    ? eventPackage.customFees
    : eventPackage?.customFee
      ? [eventPackage.customFee]
      : [];

  return raw
    .map((fee) => {
      const attrs =
        fee && typeof fee === "object" && "attributes" in fee && fee.attributes && typeof fee.attributes === "object"
          ? { ...(fee as Record<string, unknown>), ...(fee.attributes as Record<string, unknown>) }
          : (fee as Record<string, unknown> | null);
      if (!attrs) return null;
      const amount = Number(attrs.feeAmount ?? attrs.fee_amount);
      if (!Number.isFinite(amount) || amount <= 0) return null;
      const name = String(attrs.name || "Custom fee").trim() || "Custom fee";
      return {
        id: attrs.id ?? name,
        name,
        option: String(attrs.option || "amount").toLowerCase(),
        amount,
      };
    })
    .filter((line): line is PackageCustomFeeLine => Boolean(line));
}

function customFeeDollars(line: PackageCustomFeeLine, percentBase: number) {
  if (line.option === "percent") {
    return roundMoney(((Number(percentBase) || 0) * line.amount) / 100);
  }
  return roundMoney(line.amount);
}

function cardProcessingFee(amount: number) {
  const charge = Number(amount) || 0;
  if (charge <= 0) return 0;
  return roundMoney(0.3 + charge * 0.029);
}

export function previewPackageCharge({
  ticketSubtotal,
  seatCount = 1,
  seatFees,
  customFees,
}: {
  ticketSubtotal: number;
  seatCount?: number;
  seatFees?: WebsiteSeatFees | null;
  customFees?: PackageCustomFeeLine[];
}): PackageChargePreview {
  const seats = Math.max(0, Math.floor(Number(seatCount) || 0));
  const subtotal = roundMoney(ticketSubtotal);
  const fees = seatFees || {};
  const serviceFee =
    fees.serviceFeeMode === "package-flat"
      ? roundMoney(fees.flatServiceFee)
      : roundMoney((Number(fees.serviceFeePerSeat) || 0) * seats);
  const tax = roundMoney((Number(fees.taxPerSeat) || 0) * seats);
  const facilityFee = roundMoney((Number(fees.facilityFeePerSeat) || 0) * seats);
  const chargebackProtectionFee = roundMoney(
    (Number(fees.chargebackProtectionFeePerSeat) || 0) * seats,
  );
  const preCustomWithoutProcessing = roundMoney(
    subtotal + serviceFee + tax + facilityFee + chargebackProtectionFee,
  );

  if (fees.processingFeeWaived) {
    const customFeeLines = (customFees ?? [])
      .map((line) => {
        const amount = customFeeDollars(line, preCustomWithoutProcessing);
        if (amount <= 0) return null;
        return { id: line.id, name: line.name || "Custom fee", amount };
      })
      .filter((line): line is NonNullable<typeof line> => Boolean(line));
    const customFeeTotal = roundMoney(customFeeLines.reduce((sum, line) => sum + line.amount, 0));
    return {
      subtotal,
      serviceFee,
      tax,
      facilityFee,
      chargebackProtectionFee,
      customFeeLines,
      customFeeTotal,
      processingFee: 0,
      total: roundMoney(preCustomWithoutProcessing + customFeeTotal),
    };
  }

  const perSeatProcessing = Number(fees.processingFeePerSeat);
  const hasPerSeatProcessing =
    fees.processingFeePerSeat != null &&
    Number.isFinite(perSeatProcessing) &&
    perSeatProcessing > 0;
  const orgProcessing = hasPerSeatProcessing ? roundMoney(perSeatProcessing * seats) : 0;
  const processingInPercentBase = hasPerSeatProcessing
    ? orgProcessing
    : cardProcessingFee(preCustomWithoutProcessing);
  const beforeCustom = roundMoney(preCustomWithoutProcessing + processingInPercentBase);

  const customFeeLines = (customFees ?? [])
    .map((line) => {
      const amount = customFeeDollars(line, beforeCustom);
      if (amount <= 0) return null;
      return { id: line.id, name: line.name || "Custom fee", amount };
    })
    .filter((line): line is NonNullable<typeof line> => Boolean(line));

  const customFeeTotal = roundMoney(customFeeLines.reduce((sum, line) => sum + line.amount, 0));

  let processingFee = orgProcessing;
  if (!hasPerSeatProcessing || customFeeTotal > 0) {
    const chargeBase = roundMoney(
      subtotal + serviceFee + tax + facilityFee + chargebackProtectionFee + customFeeTotal,
    );
    processingFee = cardProcessingFee(chargeBase);
  }

  const total = roundMoney(
    subtotal +
      serviceFee +
      tax +
      facilityFee +
      chargebackProtectionFee +
      customFeeTotal +
      processingFee,
  );

  return {
    subtotal,
    serviceFee,
    tax,
    facilityFee,
    chargebackProtectionFee,
    customFeeLines,
    customFeeTotal,
    processingFee,
    total,
  };
}

export function packageFeesAreAddedOnTop(eventPackage?: {
  websiteSeatFees?: WebsiteSeatFees | null;
  customFees?: unknown;
  customFee?: unknown;
} | null) {
  const fees = eventPackage?.websiteSeatFees;
  return (
    packageCustomFeeLines(eventPackage).length > 0 ||
    Number(fees?.serviceFeePerSeat) > 0 ||
    Number(fees?.flatServiceFee) > 0 ||
    Number(fees?.taxPerSeat) > 0 ||
    Number(fees?.facilityFeePerSeat) > 0 ||
    Number(fees?.chargebackProtectionFeePerSeat) > 0
  );
}

export function packageAddedFeeLines(charge: PackageChargePreview | null | undefined) {
  if (!charge) return [];
  const lines: { id: string | number; name: string; amount: number }[] = [];
  if (charge.serviceFee > 0) {
    lines.push({ id: "season-package-fee", name: "Season package fee", amount: charge.serviceFee });
  }
  if (charge.facilityFee > 0) {
    lines.push({ id: "facility-fee", name: "Facility fee", amount: charge.facilityFee });
  }
  if (charge.tax > 0) {
    lines.push({ id: "tax", name: "Tax", amount: charge.tax });
  }
  if (charge.chargebackProtectionFee > 0) {
    lines.push({
      id: "chargeback-protection",
      name: "Chargeback protection",
      amount: charge.chargebackProtectionFee,
    });
  }
  for (const line of charge.customFeeLines || []) {
    lines.push(line);
  }
  return lines;
}