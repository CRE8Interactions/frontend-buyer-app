type Flags = { includeFees?: boolean; includeServiceFees?: boolean; includeTaxes?: boolean } | null | undefined;

/** what the shown price already contains, from the event's own flags ("fees", "taxes and fees", or nothing when everything is added at checkout) */
export function priceIncludes(ev: Flags): string {
  const fees = ev?.includeFees !== false || ev?.includeServiceFees === true;
  const taxes = ev?.includeTaxes === true;
  if (fees && taxes) return "taxes and fees";
  if (fees) return "fees";
  if (taxes) return "taxes";
  return "";
}
