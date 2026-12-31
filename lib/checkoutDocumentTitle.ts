import { SITE_NAME } from "@/lib/seo";
import { buildEventOpenGraph } from "@/lib/openGraph";

/** Shown whenever purchase-specific copy is not ready yet (never leave the tab blank). */
export const CHECKOUT_DEFAULT_TAB_TITLE = `Checkout — ${SITE_NAME}`;

/** Confirmation route before order payload is ready. */
export const CHECKOUT_SUCCESS_DEFAULT_TAB_TITLE = `Order confirmed — ${SITE_NAME}`;

export type PurchaseTabTitleSource = {
  event?: Parameters<typeof buildEventOpenGraph>[0] | null;
  package?: { name?: string | null } | null;
  flex_pack?: { name?: string | null } | null;
  access_pass_template?: {
    name?: string | null;
    venue?: { name?: string | null } | null;
  } | null;
};

function clean(value?: string | null): string {
  return String(value ?? "").trim();
}

/** Legacy access-pass tab when the template has a venue but no name. */
export function accessPassTabTitle(
  pass?: { venue?: { name?: string | null } | null } | null,
): string {
  return `${clean(pass?.venue?.name) || "Venue"} | Access Pass`;
}

/**
 * Tab title during checkout (matches main purchaseTabTitle).
 * Returns an empty string when `source` is missing product fields.
 */
export function purchaseTabTitle(
  source?: PurchaseTabTitleSource | null,
): string {
  if (!source) return "";
  const packageName = clean(source.package?.name);
  if (packageName) return `Buy ${packageName} | Season Tickets`;
  const flexName = clean(source.flex_pack?.name);
  if (flexName) return `Buy ${flexName} | ${SITE_NAME}`;
  const passName = clean(source.access_pass_template?.name);
  if (passName) return `Buy ${passName} | ${SITE_NAME}`;
  if (clean(source.access_pass_template?.venue?.name)) {
    return accessPassTabTitle(source.access_pass_template);
  }
  if (clean(source.event?.name)) {
    return buildEventOpenGraph(source.event).title;
  }
  return "";
}

/** Purchase tab title with a safe default for loading and anonymous carts. */
export function checkoutTabTitle(
  source?: PurchaseTabTitleSource | null,
): string {
  return purchaseTabTitle(source) || CHECKOUT_DEFAULT_TAB_TITLE;
}

/** Post-purchase tab title: same entities as checkout, without a leading “Buy”. */
export function checkoutSuccessTabTitle(
  source?: PurchaseTabTitleSource | null,
): string {
  if (!source) return CHECKOUT_SUCCESS_DEFAULT_TAB_TITLE;
  const packageName = clean(source.package?.name);
  if (packageName) return `${packageName} | Season Tickets`;
  const flexName = clean(source.flex_pack?.name);
  if (flexName) return `${flexName} | ${SITE_NAME}`;
  const passName = clean(source.access_pass_template?.name);
  if (passName) return `${passName} | ${SITE_NAME}`;
  if (clean(source.access_pass_template?.venue?.name)) {
    return accessPassTabTitle(source.access_pass_template);
  }
  if (clean(source.event?.name)) {
    const ticketTitle = buildEventOpenGraph(source.event).title;
    if (ticketTitle.startsWith("Buy Tickets to ")) {
      return `Tickets to ${ticketTitle.slice("Buy Tickets to ".length)}`;
    }
    return ticketTitle.replace(/^Buy /, "");
  }
  return CHECKOUT_SUCCESS_DEFAULT_TAB_TITLE;
}

/**
 * Keep the purchase tab title in place while checkout hydrates (Next may reset
 * document.title when metadata re-applies).
 */
export function holdDocumentTitle(title: string): () => void {
  const safe = title.trim() || CHECKOUT_DEFAULT_TAB_TITLE;
  if (typeof document === "undefined") return () => undefined;

  const apply = () => {
    if (document.title !== safe) document.title = safe;
  };
  apply();
  const observer = new MutationObserver(apply);
  observer.observe(document.head, {
    subtree: true,
    childList: true,
    characterData: true,
  });
  return () => observer.disconnect();
}