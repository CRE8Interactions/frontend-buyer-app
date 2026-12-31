import { flushSync } from "react-dom";
import type { CheckoutRouter } from "@/lib/checkoutNavigation";

export function loginPath(from: string): string {
  return `/login/?from=${encodeURIComponent(from)}`;
}

export function currentReturnPath(): string {
  if (typeof window === "undefined") return "/";
  return window.location.pathname + window.location.search;
}

type NavigateToLoginOpts = {
  from?: string;
  /** Run synchronously before navigation so the buy button can paint `pending`. */
  onPending?: () => void;
};

/**
 * Client-navigate to login (no full reload). With `onPending`, commits that state and waits for a paint so the
 * CTA spinner stays visible on the product page until this route unmounts.
 */
type LoginRouter = Pick<CheckoutRouter, "push"> & {
  prefetch?: (href: string) => void;
};

export function navigateToLogin(
  router: LoginRouter,
  fromOrOpts?: string | NavigateToLoginOpts,
): void {
  const opts: NavigateToLoginOpts =
    typeof fromOrOpts === "string" ? { from: fromOrOpts } : (fromOrOpts ?? {});
  const href = loginPath(opts.from ?? currentReturnPath());
  const go = () => router.push(href);
  router.prefetch?.(href);

  if (opts.onPending) {
    flushSync(opts.onPending);
    requestAnimationFrame(() => {
      requestAnimationFrame(go);
    });
    return;
  }

  go();
}