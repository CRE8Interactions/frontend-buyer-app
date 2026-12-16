/* When the backend named in NEXT_PUBLIC_API is the hosted *preview* API and it is down (a 5xx, a timeout, no answer), read-only requests are asked of the production API instead,
   so Browse, team and event pages keep showing real events. Never used for writes (cart, checkout, sign-in): those fail rather than land in another environment.
   Off unless the primary address is a preview host, so production and local backends behave exactly as before. API_FALLBACK overrides the address. */
const DEFAULT_FALLBACK = "https://api.blocktickets.xyz/api";

export const fallbackBase = (primary: string): string | null => {
  if (!/\/\/preview\.api\./i.test(primary)) return null;
  return (process.env.API_FALLBACK || DEFAULT_FALLBACK).replace(/\/+$/, "");
};

/** GET `path` from `base`; if that fails with a 5xx or throws, GET it from the fallback. Returns the Response of whichever answered last. */
export async function fetchApi(base: string, path: string, init?: RequestInit): Promise<Response> {
  const fb = fallbackBase(base);
  let first: Response | undefined;
  try {
    first = await fetch(`${base}${path}`, init);
    if (first.status < 500 || !fb) return first;
  } catch (e) {
    if (!fb) throw e;
  }
  try {
    return await fetch(`${fb}${path}`, init);
  } catch (e) {
    if (first) return first;
    throw e;
  }
}
