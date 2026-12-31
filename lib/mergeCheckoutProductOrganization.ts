/** Merge slim cart `organization` with a fuller product API payload (branding, tax, fees). */
export function mergeCheckoutProductOrganization(
  existing: Record<string, unknown> | undefined,
  fromApi: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!fromApi && !existing) return undefined;
  const pick = (a: string, b?: string) =>
    fromApi?.[a] ??
    (b ? fromApi?.[b] : undefined) ??
    existing?.[a] ??
    (b ? existing?.[b] : undefined);
  const existingBranding = existing?.branding as Record<string, unknown> | undefined;
  const apiBranding = fromApi?.branding as Record<string, unknown> | undefined;
  return {
    ...(existing ?? {}),
    ...(fromApi ?? {}),
    isTaxable: pick("isTaxable") ?? existing?.isTaxable,
    taxRate: pick("taxRate", "tax_rate"),
    tax_rate: pick("tax_rate", "taxRate"),
    fee_structure: pick("fee_structure", "feeStructure"),
    feeStructure: pick("feeStructure", "fee_structure"),
    branding:
      existingBranding || apiBranding
        ? { ...existingBranding, ...apiBranding }
        : existing?.branding ?? fromApi?.branding,
  };
}