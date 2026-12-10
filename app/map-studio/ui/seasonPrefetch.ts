import { seasonPrefetchApiBaseExpression } from "@/lib/browserApiBase";

/* The seat page's three downloads (the seat map, the event, the event's ticket list), started by a small script inside the page's HTML, so they run while the page's own
   scripts are still loading. useSeasonSeats (SeasonSeatmap.tsx) takes them over when it starts; when there are none, or one failed, it asks the API itself as before.

   The requests are the same ones lib/api.ts makes (same addresses, same body), so the answers are the same. A signed-in buyer is left out: their requests carry their
   session, which this script does not have, so the page asks for them itself. */

export type SeasonPrefetch = { key: string; map: Promise<unknown>; ev: Promise<unknown>; groups: Promise<unknown> };

declare global {
  interface Window { __seasonPrefetch?: SeasonPrefetch }
}

/** the inline script; slug and code are written as JSON strings, with "<" escaped so they can never close the script tag */
export function seasonPrefetchScript(slug: string, code: string): string {
  const js = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
  const api = js(process.env.NEXT_PUBLIC_API ?? ""), proxy = js(process.env.NEXT_PUBLIC_API_PROXY ?? "");
  const baseExpr = seasonPrefetchApiBaseExpression(api, proxy);
  return `(function(){try{
var s=sessionStorage.getItem("user");if(s){try{var u=JSON.parse(s);if(u&&typeof u==="object"&&Object.keys(u).length)return;}catch(e){}}
var B=${baseExpr};if(!B)return;
var slug=${js(slug)},code=${js(code)};
var j=function(r){if(!r.ok)throw new Error(String(r.status));return r.json();};
var ev=fetch(B+"/events/"+slug+"/"+code+"?code=").then(j);
var map=fetch(B+"/events/seatmap/"+slug+"/"+code).then(j);
var groups=ev.then(function(d){return fetch(B+"/ticket-group/get-ticket-groups",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({event:d&&d.event,quantity:0,offerIds:[],priceRange:[0,500],accessCodes:[],accessible:false,sort:"price",returnLocked:true})});}).then(j);
[ev,map,groups].forEach(function(p){p.catch(function(){});});
window.__seasonPrefetch={key:slug+"/"+code,map:map,ev:ev,groups:groups};
}catch(e){}})();`;
}

/** the downloads the page's script started for this game, once (a second load of the same game, after a code is entered, asks the API again) */
export function takeSeasonPrefetch(key: string): SeasonPrefetch | null {
  if (typeof window === "undefined") return null;
  const p = window.__seasonPrefetch;
  if (!p || p.key !== key) return null;
  window.__seasonPrefetch = undefined;
  return p;
}
