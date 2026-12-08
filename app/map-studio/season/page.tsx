import TeamShell from "@/app/[slug]/shell";
import { teamOf, type EventInfo } from "@/app/e/[slug]/[shortcode]/tickets/event";
import SeasonDemo from "../ui/SeasonDemo";
import localEvent from "../local-event.json";

export const metadata = { title: "Season package demo | Blocktickets", robots: { index: false, follow: false } };

/* A demo of buying a season package that needs no live data: /map-studio/season
   The team and the seat map are the saved IceDogs game (app/map-studio/local-event.json, public/map-studio-local), the home games are made-up dates from today on,
   and checkout and the confirmation are the demo ones (no order is made, nothing is charged). */
export default function SeasonDemoPage() {
  const team = teamOf(localEvent as unknown as EventInfo);
  return (
    <TeamShell team={team} gate="none">
      {/* the seat screen covers the whole page: the site's top nav underneath never shows */}
      <style dangerouslySetInnerHTML={{ __html: 'body:has(section[aria-label="Choose your seats"]) :is(header.un, header.n-nav, .n-scrim){display:none!important}' }} />
      <SeasonDemo team={team} />
    </TeamShell>
  );
}
