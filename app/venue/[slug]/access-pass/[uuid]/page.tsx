import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { accessPassOrgSlug } from "../../../../[slug]/live-team";
import { accessPassPageMetadata } from "@/lib/seo";

type Props = {
  params: Promise<{ slug: string; uuid: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, uuid } = await params;
  const orgSlug = await accessPassOrgSlug(uuid);
  const canonical = orgSlug
    ? `/${orgSlug}/access-pass/${uuid}/`
    : `/venue/${slug}/access-pass/${uuid}/`;
  return accessPassPageMetadata(uuid, canonical);
}

export default async function VenueAccessPassPage({ params }: Props) {
  const { uuid } = await params;
  const orgSlug = await accessPassOrgSlug(uuid);
  if (!orgSlug) notFound();
  redirect(`/${orgSlug}/access-pass/${uuid}/`);
}