import { countCartItems } from "@/lib/cart";
import { eventPurchasePath } from "@/lib/helpers";
import {
  cachedBrandingForCheckout,
  checkoutEventRouteFromSession,
  eventRouteFromCheckoutCart,
  rememberCheckoutOrgSlug,
  type CheckoutCartBrandingSource,
} from "@/lib/orgBrandingCache";

type StartOverEvent = NonNullable<CheckoutCartBrandingSource["event"]> & {
  name?: string;
  seatmap?: { ga_only?: boolean };
  isGeneralAdmissionOnly?: boolean;
  generalAdmissionOnly?: boolean;
  venue?: ({ isGeneralAdmissionOnly?: boolean } & Record<string, unknown>);
  organization?: ({ slug?: string } & Record<string, unknown>) | null;
};

/** Cart-like payloads from checkout (API shapes are wider than branding-only types). */
export type CheckoutStartOverCart = CheckoutCartBrandingSource & {
  package?: { organization?: { slug?: string } | null; uuid?: string; [key: string]: unknown } | null;
  flex_pack?: { organization?: { slug?: string } | null; uuid?: string; [key: string]: unknown } | null;
  access_pass_template?: {
    organization?: ({ slug?: string } & Record<string, unknown>) | null;
    uuid?: string;
    [key: string]: unknown;
  } | null;
  event?: StartOverEvent | null;
  tickets?: unknown[] | null;
  flexPackUUID?: string;
  packageUUID?: string;
  accessPassTemplateUUID?: string;
};

export type CheckoutPurchaseKind = "tickets" | "flex_pack" | "package" | "access_pass";

/** When false, session-stored product URLs do not affect kind (SSR / hydration-safe). */
export type CheckoutMessagingOptions = {
  sessionHints?: boolean;
};

function checkoutKindFromStoredProductReturn(): CheckoutPurchaseKind | null {
  if (checkoutReturnPathFromSession(CHECKOUT_FLEX_PACK_PATH_KEY)) {
    return "flex_pack";
  }
  if (checkoutReturnPathFromSession(CHECKOUT_ACCESS_PASS_PATH_KEY)) {
    return "access_pass";
  }
  if (checkoutPackageSeatmapPathFromSession()) return "package";
  return null;
}

export function checkoutPurchaseKind(
  cart?: CheckoutStartOverCart | null,
  options?: CheckoutMessagingOptions,
): CheckoutPurchaseKind {
  if (cart?.access_pass_template || cart?.accessPassTemplateUUID) {
    return "access_pass";
  }
  if (cart?.flex_pack || cart?.flexPackUUID) return "flex_pack";
  if (cart?.package || cart?.packageUUID) return "package";
  if (!cart && options?.sessionHints) {
    return checkoutKindFromStoredProductReturn() ?? "tickets";
  }
  return "tickets";
}

function organizationStorefrontSlug(cart?: CheckoutStartOverCart | null) {
  const cached = cachedBrandingForCheckout(cart);
  if (cached?.slug) return cached.slug;
  return (
    cart?.event?.organization?.slug ||
    (cart?.package?.organization as { slug?: string } | undefined)?.slug ||
    (cart?.flex_pack?.organization as { slug?: string } | undefined)?.slug ||
    (
      cart?.access_pass_template?.organization as { slug?: string } | undefined
    )?.slug ||
    null
  );
}

function firstNonEmptyId(...candidates: unknown[]): string | null {
  for (const value of candidates) {
    const text = String(value ?? "").trim();
    if (text) return text;
  }
  return null;
}

/** Opens the package seat map on the storefront (`PackageStudio` reads this query). */
export const PACKAGE_SEATMAP_QUERY = "seats=1";

const CHECKOUT_PACKAGE_SEATMAP_PATH_KEY = "bt:checkoutPackageSeatmap";
const CHECKOUT_FLEX_PACK_PATH_KEY = "bt:checkoutFlexPack";
const CHECKOUT_ACCESS_PASS_PATH_KEY = "bt:checkoutAccessPass";
const CHECKOUT_PRODUCT_RETURN_KEYS = [
  CHECKOUT_PACKAGE_SEATMAP_PATH_KEY,
  CHECKOUT_FLEX_PACK_PATH_KEY,
  CHECKOUT_ACCESS_PASS_PATH_KEY,
] as const;

function rememberCheckoutReturnPath(
  key: string,
  path: string,
  orgSlug?: string | null,
) {
  if (typeof sessionStorage === "undefined") return;
  try {
    for (const other of CHECKOUT_PRODUCT_RETURN_KEYS) {
      if (other !== key) sessionStorage.removeItem(other);
    }
    sessionStorage.setItem(key, path);
    if (orgSlug) rememberCheckoutOrgSlug(orgSlug);
  } catch {
    /* ignore */
  }
}

function checkoutReturnPathFromSession(key: string): string | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const stored = sessionStorage.getItem(key);
    return stored?.trim() || null;
  } catch {
    return null;
  }
}

/** Remember the package seatmap URL the shopper left when checkout started (org vs venue path). */
export function rememberCheckoutPackageSeatmapPath(
  path: string,
  orgSlug?: string | null,
) {
  rememberCheckoutReturnPath(CHECKOUT_PACKAGE_SEATMAP_PATH_KEY, path, orgSlug);
}

/** Remember the flex pack product page (team or venue URL) when checkout starts. */
export function rememberCheckoutFlexPackPath(
  path: string,
  orgSlug?: string | null,
) {
  rememberCheckoutReturnPath(CHECKOUT_FLEX_PACK_PATH_KEY, path, orgSlug);
}

/** Remember the access pass product page (team or venue URL) when checkout starts. */
export function rememberCheckoutAccessPassPath(
  path: string,
  orgSlug?: string | null,
) {
  rememberCheckoutReturnPath(CHECKOUT_ACCESS_PASS_PATH_KEY, path, orgSlug);
}

function checkoutPackageSeatmapPathFromSession(): string | null {
  return checkoutReturnPathFromSession(CHECKOUT_PACKAGE_SEATMAP_PATH_KEY);
}

function packageIdInSeatmapPath(path: string, packageId: string): boolean {
  const id = encodeURIComponent(packageId);
  return path.includes(`/package/${id}/`) || path.includes(`/package/${id}?`);
}

function withPackageSeatmapQuery(path: string): string {
  if (/[?&]seats(?:=|&|$)/.test(path)) return path;
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}${PACKAGE_SEATMAP_QUERY}`;
}

/** Package storefront base (team or venue) + package id + seatmap query. */
export function packageSeatmapStorefrontPath(
  storefrontBase: string,
  packageId: string,
): string {
  const base = storefrontBase.replace(/\/$/, "");
  return withPackageSeatmapQuery(
    `${base}/package/${encodeURIComponent(packageId)}/`,
  );
}

function productUuidInPath(
  path: string,
  segment: "flex-pack" | "access-pass",
  uuid: string,
): boolean {
  const enc = encodeURIComponent(uuid);
  const needles = [
    `/${segment}/${enc}`,
    `/${segment}/${enc}/`,
    `/${segment}/${uuid}`,
    `/${segment}/${uuid}/`,
  ];
  return needles.some((n) => path.includes(n));
}

function flexPackProductPathFromStorefront(
  storefrontBase: string,
  uuid: string,
): string {
  const base = storefrontBase.replace(/\/$/, "");
  return `${base}/flex-pack/${encodeURIComponent(uuid)}`;
}

function accessPassProductPathFromStorefront(
  storefrontBase: string,
  uuid: string,
): string {
  const base = storefrontBase.replace(/\/$/, "");
  return `${base}/access-pass/${encodeURIComponent(uuid)}`;
}

function pathWithoutSearch(path: string): string {
  return path.split("?")[0] || path;
}

function checkoutFlexPackPathForCart(
  cart?: CheckoutStartOverCart | null,
  orgSlug?: string | null,
): string | null {
  const uuid = firstNonEmptyId(cart?.flex_pack?.uuid, cart?.flexPackUUID);
  const remembered = checkoutReturnPathFromSession(CHECKOUT_FLEX_PACK_PATH_KEY);
  if (
    remembered &&
    uuid &&
    productUuidInPath(remembered, "flex-pack", uuid)
  ) {
    return pathWithoutSearch(remembered);
  }
  if (remembered && !uuid) {
    return pathWithoutSearch(remembered);
  }
  if (!uuid || !orgSlug) return null;
  return flexPackProductPathFromStorefront(`/${orgSlug}`, uuid);
}

function checkoutAccessPassPathForCart(
  cart?: CheckoutStartOverCart | null,
  orgSlug?: string | null,
): string | null {
  const uuid = firstNonEmptyId(
    cart?.access_pass_template?.uuid,
    cart?.accessPassTemplateUUID,
  );
  const remembered = checkoutReturnPathFromSession(CHECKOUT_ACCESS_PASS_PATH_KEY);
  if (
    remembered &&
    uuid &&
    productUuidInPath(remembered, "access-pass", uuid)
  ) {
    return pathWithoutSearch(remembered);
  }
  if (remembered && !uuid) {
    return pathWithoutSearch(remembered);
  }
  if (!uuid || !orgSlug) return null;
  return accessPassProductPathFromStorefront(`/${orgSlug}`, uuid);
}

function checkoutPackageSeatmapPathForCart(
  cart?: CheckoutStartOverCart | null,
  orgSlug?: string | null,
): string | null {
  const id = firstNonEmptyId(cart?.package?.uuid, cart?.packageUUID);
  const remembered = checkoutPackageSeatmapPathFromSession();
  if (remembered && id && packageIdInSeatmapPath(remembered, id)) {
    return withPackageSeatmapQuery(remembered);
  }
  if (remembered && !id) {
    return withPackageSeatmapQuery(remembered);
  }
  if (!id || !orgSlug) return null;
  return packageSeatmapStorefrontPath(`/${orgSlug}`, id);
}

/** Flex pack, season package, or access pass storefront URL when ids are on the cart. */
export function checkoutProductPagePath(
  cart?: CheckoutStartOverCart | null,
  options?: CheckoutMessagingOptions,
): string | null {
  const kind = checkoutPurchaseKind(cart, {
    sessionHints: options?.sessionHints ?? true,
  });
  const orgSlug = organizationStorefrontSlug(cart);
  if (kind === "flex_pack") {
    return checkoutFlexPackPathForCart(cart, orgSlug);
  }
  if (kind === "package") {
    return checkoutPackageSeatmapPathForCart(cart, orgSlug);
  }
  if (kind === "access_pass") {
    return checkoutAccessPassPathForCart(cart, orgSlug);
  }
  return null;
}

/** Where expired checkout should send the shopper. */
export function checkoutStartOverPath(
  cart?: CheckoutStartOverCart | null,
  options?: CheckoutMessagingOptions,
): string {
  const pathOptions = { sessionHints: options?.sessionHints ?? true };
  const productPath = checkoutProductPagePath(cart, pathOptions);
  if (productPath) return productPath;

  const kind = checkoutPurchaseKind(cart, pathOptions);
  if (kind === "tickets") {
    const route =
      eventRouteFromCheckoutCart(cart) ?? checkoutEventRouteFromSession();
    if (route) {
      const ev = cart?.event;
      return eventPurchasePath({
        seoUrl: route.slug,
        shortCode: route.code,
        seatmap: ev?.seatmap,
        isGeneralAdmissionOnly: ev?.isGeneralAdmissionOnly,
        generalAdmissionOnly: ev?.generalAdmissionOnly,
        venue: ev?.venue as { isGeneralAdmissionOnly?: boolean } | undefined,
      });
    }
  }

  const orgSlug = organizationStorefrontSlug(cart);
  if (orgSlug) return `/${orgSlug}`;
  return "/browse";
}

export function checkoutStartOverLabel(
  cart?: CheckoutStartOverCart | null,
): string {
  const kind = checkoutPurchaseKind(cart);
  const count = checkoutMessagingItemCount(cart, kind);
  switch (kind) {
    case "flex_pack":
      return count === 1 ? "Back to voucher" : "Back to vouchers";
    case "access_pass":
      return count === 1 ? "Back to access pass" : "Back to access passes";
    case "package":
    case "tickets":
      break;
  }
  const route =
    eventRouteFromCheckoutCart(cart) ?? checkoutEventRouteFromSession();
  if (route) {
    return count === 1 ? "Choose a ticket again" : "Choose tickets again";
  }
  return "Start over";
}

/** Seats / passes / vouchers in cart copy (not package game count). */
function checkoutMessagingItemCount(
  cart: CheckoutStartOverCart | null | undefined,
  kind: CheckoutPurchaseKind,
): number {
  if (!cart) return 1;
  if (kind === "flex_pack") {
    const vouchers = Number(
      (cart.flex_pack as { gameTickets?: number } | null | undefined)
        ?.gameTickets,
    );
    return vouchers > 0 ? vouchers : 1;
  }
  if (kind === "access_pass") {
    return countCartItems(
      cart as Parameters<typeof countCartItems>[0],
    );
  }
  const seats = cart.tickets?.length ?? 0;
  if (seats > 0) return seats;
  if (kind === "package") {
    const events = cart.package?.events;
    const games = Array.isArray(events) ? events.length : 0;
    return games > 0 ? games : 1;
  }
  return seats || 1;
}

function ticketExpiredModalDescription(count: number): string {
  if (count === 1) {
    return "Your reserved ticket was released. Please select a ticket again.";
  }
  return TICKET_EXPIRED_MODAL_DESCRIPTION;
}

export function checkoutExpiredDescription(
  cart?: CheckoutStartOverCart | null,
): string {
  const kind = checkoutPurchaseKind(cart);
  const count = checkoutMessagingItemCount(cart, kind);
  switch (kind) {
    case "flex_pack":
      return count === 1
        ? "Your voucher was released. Please select a voucher again."
        : "Your vouchers were released. Please select vouchers again.";
    case "package":
    case "tickets":
      return ticketExpiredModalDescription(count);
    case "access_pass":
      return count === 1
        ? "Your access pass was released. Please select an access pass again."
        : "Your access passes were released. Please select access passes again.";
  }
}

export function checkoutLeaveDescription(
  cart?: CheckoutStartOverCart | null,
): string {
  const kind = checkoutPurchaseKind(cart);
  const count = checkoutMessagingItemCount(cart, kind);
  switch (kind) {
    case "flex_pack":
      return count === 1
        ? "If you leave this page, you'll lose your chance to purchase this voucher."
        : "If you leave this page, you'll lose your chance to purchase these vouchers.";
    case "package":
    case "tickets":
      return count === 1
        ? "If you leave this page, you'll lose your chance to purchase this ticket."
        : "If you leave this page, you'll lose your chance to purchase these tickets.";
    case "access_pass":
      return count === 1
        ? "If you leave this page, you'll lose your chance to purchase this access pass."
        : "If you leave this page, you'll lose your chance to purchase these access passes.";
  }
}

export type CheckoutSceneExpiredCopy = {
  title: string;
  description: string;
  action: string;
};

const TICKET_EXPIRED_MODAL_DESCRIPTION =
  "Your reserved tickets were released. Please select tickets again.";

function ticketPaymentExpiredCopy(count: number): CheckoutSceneExpiredCopy {
  if (count === 1) {
    return {
      title: "Your seat was released",
      description:
        "The hold ran out before payment. Nothing was charged. Pick your seat again to start a new hold.",
      action: "Pick seat again",
    };
  }
  return {
    title: "Your seats were released",
    description:
      "The hold ran out before payment. Nothing was charged. Pick your seats again to start a new hold.",
    action: "Pick seats again",
  };
}

export function checkoutSceneExpiredCopy(
  cart?: CheckoutStartOverCart | null,
): CheckoutSceneExpiredCopy {
  const kind = checkoutPurchaseKind(cart);
  const count = checkoutMessagingItemCount(cart, kind);
  switch (kind) {
    case "flex_pack":
      return {
        title:
          count === 1 ? "Your voucher was released" : "Your vouchers were released",
        description:
          count === 1
            ? "The hold ran out before payment. Nothing was charged. You can buy this voucher again."
            : "The hold ran out before payment. Nothing was charged. You can buy these vouchers again.",
        action: count === 1 ? "Buy voucher again" : "Buy vouchers again",
      };
    case "package":
    case "tickets":
      return ticketPaymentExpiredCopy(count);
    case "access_pass":
      return {
        title: "Your cart expired",
        description:
          count === 1
            ? "The hold ran out before payment. Nothing was charged. You can buy this access pass again."
            : "The hold ran out before payment. Nothing was charged. You can buy these access passes again.",
        action:
          count === 1 ? "Buy access pass again" : "Buy access passes again",
      };
  }
}

export type CheckoutHoldTimerCopy = {
  ariaHeld: string;
  ariaExpired: string;
  hintHeld: string;
  hintExpired: string;
  hintLow: string;
  lowTimeNote: string;
};

function ticketHoldTimerCopy(count: number): CheckoutHoldTimerCopy {
  if (count === 1) {
    return {
      ariaHeld: "Your seat is held for",
      ariaExpired: "The hold has ended",
      hintHeld: "seat held",
      hintExpired: "hold ended",
      hintLow: "left to pay",
      lowTimeNote:
        "Under a minute left. Your seat is released when the clock runs out.",
    };
  }
  return {
    ariaHeld: "Your seats are held for",
    ariaExpired: "The hold has ended",
    hintHeld: "seats held",
    hintExpired: "hold ended",
    hintLow: "left to pay",
    lowTimeNote:
      "Under a minute left. Your seats are released when the clock runs out.",
  };
}

function flexHoldTimerCopy(count: number): CheckoutHoldTimerCopy {
  if (count === 1) {
    return {
      ariaHeld: "Your voucher is held for",
      ariaExpired: "The hold has ended",
      hintHeld: "voucher held",
      hintExpired: "hold ended",
      hintLow: "left to pay",
      lowTimeNote:
        "Under a minute left. Your voucher is released when the clock runs out.",
    };
  }
  return {
    ariaHeld: "Your vouchers are held for",
    ariaExpired: "The hold has ended",
    hintHeld: "vouchers held",
    hintExpired: "hold ended",
    hintLow: "left to pay",
    lowTimeNote:
      "Under a minute left. Your vouchers are released when the clock runs out.",
  };
}

/** Generic plural nouns for leave-checkout loaders (cancel / expire / navigate away). */
function checkoutLoaderEntityNoun(kind: CheckoutPurchaseKind): string {
  switch (kind) {
    case "flex_pack":
      return "vouchers";
    case "access_pass":
      return "access passes";
    case "package":
    case "tickets":
      return "tickets";
  }
}

function checkoutSecuringEntityNoun(
  kind: CheckoutPurchaseKind,
  count: number,
): string {
  const one = count === 1;
  switch (kind) {
    case "flex_pack":
      return one ? "voucher" : "vouchers";
    case "access_pass":
      return one ? "access pass" : "access passes";
    case "package":
    case "tickets":
      return one ? "ticket" : "tickets";
  }
}

function checkoutLoaderPhrase(
  verb: "Loading" | "Securing",
  cart?: CheckoutStartOverCart | null,
  options?: CheckoutMessagingOptions,
): string {
  const kind = checkoutPurchaseKind(cart, options);
  if (verb === "Loading") {
    if (kind === "flex_pack") return "Loading flex pack";
    return `Loading ${checkoutLoaderEntityNoun(kind)}`;
  }
  const count = checkoutMessagingItemCount(cart ?? null, kind);
  return `Securing your ${checkoutSecuringEntityNoun(kind, count)}`;
}

/** Full-page checkout loaders (initial load vs after cart drop). */
export function checkoutLoadingLabel(
  cart?: CheckoutStartOverCart | null,
  options?: CheckoutMessagingOptions,
): string {
  return checkoutLoaderPhrase("Loading", cart, options);
}

export function checkoutSecuringLabel(
  cart?: CheckoutStartOverCart | null,
  options?: CheckoutMessagingOptions,
): string {
  return checkoutLoaderPhrase("Securing", cart, options);
}

/** Enter-checkout loader before cart shape is known (avoids defaulting to ticket copy). */
export function checkoutSecuringLabelPending(): string {
  return "Securing checkout";
}

export function checkoutHoldTimerCopy(
  cart?: CheckoutStartOverCart | null,
): CheckoutHoldTimerCopy {
  const kind = checkoutPurchaseKind(cart);
  const count = checkoutMessagingItemCount(cart, kind);
  switch (kind) {
    case "tickets":
    case "package":
      return ticketHoldTimerCopy(count);
    case "flex_pack":
      return flexHoldTimerCopy(count);
    case "access_pass":
    default:
      return {
        ariaHeld: "Time left to complete checkout:",
        ariaExpired: "Checkout timed out",
        hintHeld: "left to pay",
        hintExpired: "time ended",
        hintLow: "left to pay",
        lowTimeNote:
          "Under a minute left. Your cart is released when the clock runs out.",
      };
  }
}