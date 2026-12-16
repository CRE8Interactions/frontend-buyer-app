import type { NextRequest } from "next/server";
import { fetchApi } from "@/lib/apiFallback";

/* The artwork of an event's seat map, for the map player (public/maps-2d/apps/experience/runtime/api-map.js). The ticketing API gives a map's artwork as a file in its
   storage bucket, which sends no CORS headers, so a page cannot read it in the browser. This reads it on the server instead and serves it from the page's own address.
   It is asked for by the event (its slug and short code), never by a link: the file's address is found in the API's own answer, and only an SVG on the platform's own
   bucket is passed on, so this cannot be used to fetch anything else. */
export const runtime = "nodejs";

const SAFE = /^(?!\.)(?!.*\.\.)[A-Za-z0-9._-]{1,120}$/; // event slugs can hold a dot ("vs."); no leading dot, no ".."
const BUCKET = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.digitaloceanspaces\.com\/[A-Za-z0-9_./-]+\.svg$/i;
const MAX = 8 * 1024 * 1024;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string; code: string }> }) {
  const { slug, code } = await params;
  const api = process.env.NEXT_PUBLIC_API;
  if (!api || !SAFE.test(slug) || !SAFE.test(code)) return new Response("Not found", { status: 404 });
  try {
    const res = await fetchApi(api, `/events/seatmap/${slug}/${code}`, { cache: "no-store", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) return new Response("Not found", { status: 404 });
    const body = (await res.json()) as { background?: { url?: string }; data?: { background?: { url?: string } } };
    const url = (body.data ?? body).background?.url;
    if (!url || !BUCKET.test(url)) return new Response("Not found", { status: 404 });
    const art = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(30_000) });
    if (!art.ok || !/svg/i.test(art.headers.get("content-type") ?? "")) return new Response("Not found", { status: 404 });
    const text = await art.text();
    if (text.length > MAX) return new Response("Too large", { status: 413 });
    return new Response(text, { headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=3600, s-maxage=3600", "content-security-policy": "sandbox", "x-content-type-options": "nosniff" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
