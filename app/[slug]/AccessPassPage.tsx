import { notFound } from "next/navigation";
import AccessPassStudio from "./AccessPassStudio";
import { accessPassOrgSlug, loadTeam } from "./live-team";
import TeamShell from "./shell";
import { getVenue } from "./teams";

/* One page for an access pass, whichever address it is reached by. A venue address leaves the team out and the pass says which team it belongs to;
   a pass the API cannot place falls back to the team that plays at the venue. */
export default async function AccessPassPage({ uuid, slug, venueSlug }: { uuid: string; slug?: string; venueSlug?: string }) {
  const orgSlug = slug ?? (await accessPassOrgSlug(uuid));
  const team = (orgSlug ? await loadTeam(orgSlug) : null) ?? (venueSlug ? ((await loadTeam(venueSlug)) ?? getVenue(venueSlug).team) : null);
  if (!team) notFound();
  return (
    <TeamShell team={team}>
      <AccessPassStudio key={uuid} team={team} uuid={uuid} backHref={slug ? `/${slug}/` : `/venue/${venueSlug}/`} />
    </TeamShell>
  );
}
