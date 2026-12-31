import { notFound } from "next/navigation";
import FlexPackDetailClient from "@/components/organisms/FlexPackDetailClient";
import FlexStudio from "./FlexStudio";
import { flexPackOrgSlug, loadTeam } from "./live-team";
import TeamShell from "./shell";

/* One page for a live flex pack, whichever address it is reached by (the team's or its venue's): the team's nav, colour and voucher fan.
   `slug` is the team's slug when the address names it; a venue address leaves it out and the pack says which team it belongs to.
   A pack the storefront does not list (no price or no vouchers, sold out) keeps the plain detail page. */
export default async function FlexPackPage({
  uuid,
  slug,
  backHref,
}: {
  uuid: string;
  slug?: string;
  backHref?: string;
}) {
  const orgSlug = slug ?? (await flexPackOrgSlug(uuid));
  const team = orgSlug ? await loadTeam(orgSlug) : null;
  if (!team) notFound();
  const hub = backHref ?? `/${orgSlug}/`;
  if (team.flex.some((f) => f.uuid === uuid)) {
    return (
      <TeamShell team={team}>
        <FlexStudio key={uuid} team={team} selected={uuid} />
      </TeamShell>
    );
  }
  return <FlexPackDetailClient key={uuid} uuid={uuid} backHref={hub} />;
}