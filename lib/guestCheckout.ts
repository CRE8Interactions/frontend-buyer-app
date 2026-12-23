import { isZeroFeeCompFlexPackCart } from "@/lib/helpers";
import {
  emailLooksInvalid,
  nameFieldError,
  normalizeEmail,
} from "@/lib/fieldValidation";

export const GUEST_CHECKOUT_KEY = "guestCheckout";

export const GUEST_CONTACT_COPY = {
  startFailed:
    "We could not start your checkout. Please check your details and try again.",
} as const;

/** GuestStep field copy — checkout contact step (not shared FIELD_COPY). */
export const GUEST_STEP_COPY = {
  emailRequired: "We need an email to send your tickets to.",
  emailInvalid: "That email doesn't look right.",
  firstNameRequired: "Add a first name.",
  lastNameRequired: "Add a last name.",
  namePattern: "Letters only — no digits.",
} as const;

export function guestContactStartFailed(error: unknown) {
  const status = (error as { response?: { status?: number } } | undefined)
    ?.response?.status;
  return status === 400;
}

export type GuestBuyer = {
  email: string;
  firstName: string;
  lastName: string;
  marketingEmailOptIn?: boolean;
};

export type GuestCheckoutCart = {
  tickets?: Array<{
    free?: boolean;
    offer?: { freeOffer?: boolean } | unknown;
    [key: string]: unknown;
  }>;
  package?: unknown | null;
  flex_pack?: { price?: unknown } | null;
  access_pass_template?: unknown | null;
};

export function isComplimentaryWebsiteCart(cart: GuestCheckoutCart | null) {
  if (!cart) return false;
  if (cart.flex_pack && isZeroFeeCompFlexPackCart(cart.flex_pack)) return true;
  if (cart.flex_pack || cart.package || cart.access_pass_template) return false;
  const tickets = cart.tickets || [];
  if (!tickets.length) return false;
  return tickets.every((ticket) => {
    if (ticket.free === true) return true;
    const offer = ticket.offer as { freeOffer?: boolean } | undefined;
    return Boolean(offer && typeof offer === "object" && offer.freeOffer === true);
  });
}

/** Backend guest checkout only supports regular paid ticket carts. */
export function isGuestEligibleCart(cart: GuestCheckoutCart | null) {
  if (!cart) return false;
  if (isComplimentaryWebsiteCart(cart)) return false;
  if (cart.package || cart.flex_pack || cart.access_pass_template) return false;
  return Array.isArray(cart.tickets) && cart.tickets.length > 0;
}

/** Same guest contact on re-submit after Edit — skip intent and SendGrid when unchanged. */
export function guestBuyersEqual(a: GuestBuyer, b: GuestBuyer): boolean {
  return (
    normalizeEmail(a.email) === normalizeEmail(b.email) &&
    a.firstName.trim() === b.firstName.trim() &&
    a.lastName.trim() === b.lastName.trim() &&
    Boolean(a.marketingEmailOptIn) === Boolean(b.marketingEmailOptIn)
  );
}

export function parseGuestBuyer(input: {
  email: string;
  firstName: string;
  lastName: string;
  marketingEmailOptIn?: boolean;
}): GuestBuyer | null {
  const email = normalizeEmail(input.email);
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!email || emailLooksInvalid(email)) return null;
  if (nameFieldError(firstName) || nameFieldError(lastName)) return null;
  return {
    email,
    firstName,
    lastName,
    marketingEmailOptIn: Boolean(input.marketingEmailOptIn),
  };
}

function readGuestCheckout(): GuestBuyer {
  if (typeof window === "undefined") {
    return { email: "", firstName: "", lastName: "" };
  }
  try {
    const raw = sessionStorage.getItem(GUEST_CHECKOUT_KEY);
    if (!raw) return { email: "", firstName: "", lastName: "" };
    const parsed = JSON.parse(raw) as {
      email?: unknown;
      firstName?: unknown;
      lastName?: unknown;
      marketingEmailOptIn?: unknown;
    };
    return {
      email: typeof parsed?.email === "string" ? parsed.email : "",
      firstName: typeof parsed?.firstName === "string" ? parsed.firstName : "",
      lastName: typeof parsed?.lastName === "string" ? parsed.lastName : "",
      ...(typeof parsed?.marketingEmailOptIn === "boolean"
        ? { marketingEmailOptIn: parsed.marketingEmailOptIn }
        : {}),
    };
  } catch {
    return { email: "", firstName: "", lastName: "" };
  }
}

export function setGuestCheckoutBuyer(buyer: GuestBuyer) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(GUEST_CHECKOUT_KEY, JSON.stringify(buyer));
  } catch {
    /* ignore quota / private mode */
  }
}

export function setGuestCheckoutEmail(email: string) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(
      GUEST_CHECKOUT_KEY,
      JSON.stringify({
        ...readGuestCheckout(),
        email: normalizeEmail(email),
      }),
    );
  } catch {
    /* ignore quota / private mode */
  }
}

export function getGuestCheckoutBuyer(): GuestBuyer {
  return readGuestCheckout();
}

export function getGuestCheckoutEmail(): string {
  return getGuestCheckoutBuyer().email;
}

/** Signed-out shoppers who just paid as guests may open checkout success without login. */
export function guestCheckoutSuccessAllowed(): boolean {
  return Boolean(getGuestCheckoutBuyer().email);
}

/** Wallet / my-events links: signed-in shoppers go straight there; others sign in on click. */
export function checkoutWalletHref(
  isAuthenticated: boolean,
  walletPath: string,
): string {
  if (isAuthenticated) return walletPath;
  return `/login/?from=${encodeURIComponent(walletPath)}`;
}

export function clearGuestCheckout() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(GUEST_CHECKOUT_KEY);
  } catch {
    /* ignore */
  }
}
