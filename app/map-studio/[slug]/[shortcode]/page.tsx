import { notFound } from "next/navigation";
import TeamShell from "@/app/[slug]/shell";
import { loadEvent, teamOf } from "@/app/e/[slug]/[shortcode]/tickets/event";
import { EV_CSS } from "../../ui/styles";
import { seasonPrefetchScript } from "../../ui/seasonPrefetch";
import EventStudio from "../../ui/EventStudio";
import localEvent from "../../local-event.json";
import type { EventInfo } from "@/app/e/[slug]/[shortcode]/tickets/event";

export const metadata = { title: "Map studio | Blocktickets", robots: { index: false, follow: false } };

/* OUR SPACE. A copy of the event ticket page (app/e/[slug]/[shortcode]/tickets) whose interface lives in app/map-studio/ui, so it can be changed here
   without touching the live page. It is filled the same way (the event comes from the API on the server), so it looks the same until we change it.

     /map-studio/<event slug>/<short code>                    the page as it is live (the SVG seat map)
     /map-studio/<event slug>/<short code>?map=player&venue=<slug>        the same page with the WebGL map player as the map, on the event's real listings
     /map-studio/<event slug>/<short code>?map=player-demo&venue=<slug>   the player on its own sample inventory (no listings panel)
     venue is a folder in public/maps-2d/apps/player/maps; left out, the default venue */
export default async function MapStudioPage({ params, searchParams }: { params: Promise<{ slug: string; shortcode: string }>; searchParams: Promise<{ code?: string | string[]; map?: string | string[]; venue?: string | string[] }> }) {
  const { slug, shortcode } = await params;
  const q = await searchParams;
  const one = (v?: string | string[]) => (typeof v === "string" ? v : "");
  /* no API set (a preview build with no settings): the saved copy of the sample game in local-event.json, with its map and listings under public/map-studio-local */
  const local = !process.env.NEXT_PUBLIC_API;
  const info = local ? (slug === localEvent.slug && shortcode === localEvent.code ? (localEvent as unknown as EventInfo) : null) : await loadEvent(slug, shortcode, one(q.code) || "0");
  if (!info) notFound();
  const team = teamOf(info);
  const venue = one(q.venue) || "default";
  const playerVenue = one(q.map) === "player" ? venue : undefined;
  const demoVenue = one(q.map) === "player-demo" ? venue : undefined;
  return (
    <TeamShell team={team} gate="none">
      <style dangerouslySetInnerHTML={{ __html: EV_CSS }} />
      {/* the seat screen covers the whole page: the site's top nav underneath never shows, from the first paint (it used to flash on every refresh) */}
      <style dangerouslySetInnerHTML={{ __html: 'body:has(section[aria-label="Choose your seats"]) :is(header.un, header.n-nav, .n-scrim){display:none!important}' }} />
      {/* 2026-11-29 the seat map, the event and its ticket list start downloading as soon as this part of the page arrives, not once the page's scripts have started
         (that wait was most of the delay before the ticket count dialog showed its prices). Left out with no API set (the saved sample game) and for the demo map. */}
      {!local && !demoVenue ? <script dangerouslySetInnerHTML={{ __html: seasonPrefetchScript(info.slug, info.code) }} /> : null}
      <EventStudio info={info} team={team} playerVenue={playerVenue} demoVenue={demoVenue} />
    </TeamShell>
  );
}
