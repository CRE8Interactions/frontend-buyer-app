import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { loadTeam } from "../../../../[slug]/live-team";
import { getVenue } from "../../../../[slug]/teams";
import { packagePageMetadata } from "@/lib/seo";

type Props = {
  params: Promise<{ slug: string; id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, id } = await params;
  const team = (await loadTeam(slug)) ?? getVenue(slug).team;
  const canonical = team
    ? `/${team.slug}/package/${id}/`
    : `/venue/${slug}/package/${id}/`;
  return packagePageMetadata(id, canonical);
}

export default async function VenuePackagePage({ params }: Props) {
  const { slug, id } = await params;
  const team = (await loadTeam(slug)) ?? getVenue(slug).team;
  if (!team) notFound();
  redirect(`/${team.slug}/package/${id}/`);
}