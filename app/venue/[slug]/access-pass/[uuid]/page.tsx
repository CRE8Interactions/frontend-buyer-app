import type { Metadata } from "next";
import { accessPassPageMetadata } from "@/lib/seo";
import AccessPassPage from "../../../../[slug]/AccessPassPage";

type Props = {
  params: Promise<{ slug: string; uuid: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, uuid } = await params;
  return accessPassPageMetadata(uuid, `/venue/${slug}/access-pass/${uuid}/`);
}

export default async function VenueAccessPassPage({ params }: Props) {
  const { slug, uuid } = await params;
  return <AccessPassPage uuid={uuid} venueSlug={slug} />;
}
