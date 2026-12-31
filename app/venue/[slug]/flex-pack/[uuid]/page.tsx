import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { flexPackOrgSlug } from "../../../../[slug]/live-team";
import { flexPackPageMetadata } from "@/lib/seo";

type Props = {
  params: Promise<{ slug: string; uuid: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, uuid } = await params;
  const orgSlug = await flexPackOrgSlug(uuid);
  const canonical = orgSlug
    ? `/${orgSlug}/flex-pack/${uuid}/`
    : `/venue/${slug}/flex-pack/${uuid}/`;
  return flexPackPageMetadata(uuid, canonical);
}

export default async function VenueFlexPackPage({ params }: Props) {
  const { uuid } = await params;
  const orgSlug = await flexPackOrgSlug(uuid);
  if (!orgSlug) notFound();
  redirect(`/${orgSlug}/flex-pack/${uuid}/`);
}