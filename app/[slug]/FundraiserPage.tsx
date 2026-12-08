import { FundraisingCampaignClient } from "@/components/organisms/FundraisingCampaignClient";
import AppShell from "@/components/templates/AppShell";
import FundraiserStudio from "./FundraiserStudio";
import { campaignOrgSlug, loadTeam } from "./live-team";
import TeamShell from "./shell";

/* One page for a fundraiser, whichever address it is reached by. The team's address names the team; the plain /fundraise/ address leaves it out and the
   campaign says which team it belongs to. A campaign the API cannot place on a team keeps the plain page. */
export default async function FundraiserPage({ campaignSlug, slug, organizationUUID }: { campaignSlug: string; slug?: string; organizationUUID?: string }) {
  const orgSlug = slug ?? (await campaignOrgSlug(campaignSlug, organizationUUID));
  const team = orgSlug ? await loadTeam(orgSlug) : null;
  if (team) {
    return (
      <TeamShell team={team}>
        <FundraiserStudio key={campaignSlug} team={team} campaignSlug={campaignSlug} organizationUUID={organizationUUID} organizationSlug={slug} />
      </TeamShell>
    );
  }
  return (
    <AppShell search={false}>
      <FundraisingCampaignClient campaignSlug={campaignSlug} organizationUUID={organizationUUID} organizationSlug={slug} />
    </AppShell>
  );
}
