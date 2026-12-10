/** Strapi base URL for server-side and direct same-origin browser calls (include `/api`). */
export function directApiBase(): string {
  return (process.env.NEXT_PUBLIC_API || "").replace(/\/+$/, "");
}

const defaultProxyPath = () =>
  (process.env.NEXT_PUBLIC_API_PROXY || "/api/proxy").replace(/\/+$/, "");

/** True when the Next.js API relay should accept forwards for this page origin. */
export function shouldServeApiProxy(pageOrigin: string): boolean {
  if (process.env.NEXT_PUBLIC_API_PROXY) return true;
  try {
    const host = new URL(pageOrigin).hostname;
    if (/\.vercel\.app$/i.test(host)) return true;
  } catch {
    /* ignore */
  }
  const api = directApiBase();
  if (!/^https?:\/\//i.test(api)) return false;
  try {
    return new URL(api).origin !== pageOrigin;
  } catch {
    return false;
  }
}

/** Axios/fetch base in the browser; server always uses NEXT_PUBLIC_API. */
export function browserApiBase(pageOrigin?: string): string {
  const direct = process.env.NEXT_PUBLIC_API || "";
  if (typeof window === "undefined") return direct;

  const origin = pageOrigin ?? window.location.origin;
  if (!shouldServeApiProxy(origin)) return direct;
  return defaultProxyPath();
}

/** Expression embedded in seasonPrefetch inline scripts (must match browserApiBase). */
export function seasonPrefetchApiBaseExpression(apiJson: string, proxyJson: string): string {
  return `(function(){var A=${apiJson},P=${proxyJson};if(P)return P;if(/\\.vercel\\.app$/i.test(location.hostname))return "/api/proxy";try{if(/^https?:\\/\\//i.test(A)){var o=new URL(A).origin;if(o!==location.origin)return "/api/proxy";}}catch(e){}return A;})()`;
}