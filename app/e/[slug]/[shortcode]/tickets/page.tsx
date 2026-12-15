import { notFound } from "next/navigation";
import TeamShell from "@/app/[slug]/shell";
import { EV_CSS } from "@/app/map-studio/ui/styles";
import { seasonPrefetchScript } from "@/app/map-studio/ui/seasonPrefetch";
import EventStudio from "@/app/map-studio/ui/EventStudio";
import GaStudio, { type GaTier } from "@/app/map-studio/ui/GaStudio";
import { loadEvent, teamOf } from "./event";

/* The ticket page for one game. It is filled on the server, so the first HTML already holds the game and there is nothing to wait behind: the
   branded full-screen loader this page used to show is gone. The previous page (PremiumTicketing, with the loader) is still used by the
   general-admission page at /e/<slug>/<code>.

   2026-12-03 the interface is the map studio's (app/map-studio/ui: the deck and listings, the pick card, the 3D view, the checkout) with the WebGL map player as the map.
   The player draws the map the API gives for the event (runtime/api-map.js), or the venue folder that stands for it (public/maps-2d/apps/player/maps/index.json, apiMaps).
   If it cannot, the page falls back to the SVG map by itself. ?map=svg asks for the SVG map from the start; ?map=api for the API's own map even where a folder stands for it; ?map=player&venue=<folder> names a venue folder.
   There is no game page (stage, countdown, ticket card) in front of the seats: this address is the seat page. The old one is in backups/event-hero-page-before-removal-2026-12-03.zip. */
export default async function EventTicketsPage({ params, searchParams }: { params: Promise<{ slug: string; shortcode: string }>; searchParams: Promise<{ code?: string | string[]; map?: string | string[]; venue?: string | string[] }> }) {
  const { slug, shortcode } = await params;
  const q = await searchParams;
  const one = (v?: string | string[]) => (typeof v === "string" ? v : "");
  const info = await loadEvent(slug, shortcode, one(q.code) || "0");
  if (!info) notFound();
  const team = teamOf(info);
  /* an event with no seat map is the general-admission page: the event's own offers, as the API lists them (a locked one asks for its access code). Nothing about an offer is made up:
     no description, no sale date, no sold-out reason; the sold-out state is the event's own flag. */
  if (info.gaOnly) {
    const tiers: GaTier[] =
      info.gaTiers?.length
        ? info.gaTiers
        : (info.offers ?? []).map((o) => ({
            id: o.id,
            name: o.name,
            price: o.price,
            state: info.soldOut ? "soldout" : o.locked ? "locked" : "live",
          }));
    return (
      <TeamShell team={team} gate="none">
        <GaStudio
          info={info}
          team={{ ...team, slug: info.org.slug ?? "" }}
          tiers={tiers}
          content={{
            about: info.summary ?? "",
            providerLabel: team.name ? `Official ticketing marketplace for ${team.name}` : "Official ticketing marketplace",
            trust: [{ title: "Mobile tickets", text: "Securely stored in your account." }, { title: "Buyer protection", text: "Safe from bots and scalpers." }],
          }}
        />
      </TeamShell>
    );
  }
  const playerVenue = one(q.map) === "svg" ? undefined : one(q.map) === "api" ? "api-only" : one(q.map) === "player" && one(q.venue) ? one(q.venue) : "auto";
  return (
    <TeamShell team={team} gate="none">
      <style dangerouslySetInnerHTML={{ __html: EV_CSS }} />
      {/* the seat screen covers the whole page: the site's top nav underneath never shows, from the first paint */}
      <style dangerouslySetInnerHTML={{ __html: 'body:has(section[aria-label="Choose your seats"]) :is(header.un, header.n-nav, .n-scrim){display:none!important}' }} />
      {/* the seat map, the event and its ticket list start downloading as soon as this part of the page arrives */}
      <script dangerouslySetInnerHTML={{ __html: seasonPrefetchScript(info.slug, info.code) }} />
      <EventStudio info={info} team={team} playerVenue={playerVenue} />
    </TeamShell>
  );
}
