import { directApiBase, shouldServeApiProxy } from "@/lib/browserApiBase";
import type { NextRequest } from "next/server";
import { fallbackBase } from "@/lib/apiFallback";

/* A same-origin door to the backend, for hosted previews.
   Why: the backend answers a browser's pre-check (CORS) in full only for the addresses it knows (localhost). From any other address a JSON POST such as the seat
   availability call is refused by the browser ("content-type is not allowed"), and the seat map shows "not available". The page's server can talk to the backend
   freely, so with NEXT_PUBLIC_API_PROXY=/api/proxy the browser calls this route instead and the server forwards the request.
   It is off unless that variable is set (404), it only ever forwards to the backend named in NEXT_PUBLIC_API, and it passes through only the headers the backend
   uses. Nothing is stored. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TARGET = () => directApiBase();
const PUBLIC_LISTS = /^(events\/on-sale|organizations\/on-sale|venues\/find-on-sale|organizations\/storefront\/[^/]+)\/?$/;
/* the one POST that only reads: seat availability for an event */
const READ_POSTS = /^ticket-group\/get-ticket-groups\/?$/;
const FORWARD = ["content-type", "authorization", "accept", "x-queue-session-id", "x-waiting-room-token", "idempotency-key"];

async function forward(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  if (!shouldServeApiProxy(req.nextUrl.origin) || !/^https?:\/\//i.test(TARGET())) {
    return new Response("Not found", { status: 404 });
  }
  const { path } = await ctx.params;
  if (!path.length || path.some((s) => s === "." || s === ".." || s.includes("\\"))) return new Response("Bad request", { status: 400 });

  const url = `${TARGET()}/${path.map(encodeURIComponent).join("/")}${req.nextUrl.search}`;
  const headers = new Headers();
  for (const h of FORWARD) { const v = req.headers.get(h); if (v) headers.set(h, v); }
  const hasBody = !["GET", "HEAD"].includes(req.method);

  try {
    const init = { method: req.method, headers, body: hasBody ? await req.arrayBuffer() : undefined, redirect: "manual" as const, cache: "no-store" as const };
    let res = await fetch(url, init).catch(() => null);
    /* the hosted preview backend is down: public reads (no sign-in: GETs, and the seat-availability POST) are answered from production; writes are never redirected there */
    const fb = fallbackBase(TARGET());
    if ((!res || res.status >= 500) && fb && (req.method === "GET" || READ_POSTS.test(path.join("/"))) && !req.headers.get("authorization")) {
      res = await fetch(url.replace(TARGET(), fb), init).catch(() => res);
    }
    if (!res) throw new Error("no answer");
    const out = new Headers();
    const type = res.headers.get("content-type");
    if (type) out.set("content-type", type);
    /* the public lists that Browse opens with are the same for everyone: Vercel's edge keeps them for a minute (and serves a stale one while it refreshes), so a phone gets them
       without waiting for the backend. Anything with a sign-in, any write, and any failure is never kept. */
    const shared = req.method === "GET" && !req.headers.get("authorization") && res.ok && PUBLIC_LISTS.test(path.join("/"));
    out.set("cache-control", shared ? "public, s-maxage=60, stale-while-revalidate=600" : "no-store");
    return new Response(res.body, { status: res.status, headers: out });
  } catch {
    return new Response("Bad gateway", { status: 502, headers: { "cache-control": "no-store" } });
  }
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
