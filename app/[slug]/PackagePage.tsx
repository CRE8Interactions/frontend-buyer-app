import { notFound } from "next/navigation";
import PackageStudio from "./PackageStudio";
import { loadTeam } from "./live-team";
import TeamShell from "./shell";
import { getVenue } from "./teams";

/* One page for a season package, whichever address it is reached by. A team address names the team. A venue address names the venue: a venue that is its own
   team's storefront (IceDogs) draws that team, any other venue the team that plays there. The package itself is never fetched here (it can be 30 MB of
   seat map); the page loads it in the browser. */
export default async function PackagePage({ id, slug, venueSlug }: { id: string; slug?: string; venueSlug?: string }) {
  const team = slug ? await loadTeam(slug) : venueSlug ? ((await loadTeam(venueSlug)) ?? getVenue(venueSlug).team) : null;
  if (!team) notFound();
  return (
    <TeamShell team={team}>
      <PackageStudio key={id} team={team} packageId={id} backHref={slug ? `/${slug}/` : `/venue/${venueSlug}/`} />
    </TeamShell>
  );
}
