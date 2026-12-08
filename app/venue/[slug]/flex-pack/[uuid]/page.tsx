import type { Metadata } from "next";
import { flexPackPageMetadata } from "@/lib/seo";
import FlexPackPage from "../../../../[slug]/FlexPackPage";

type Props = {
  params: Promise<{ slug: string; uuid: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, uuid } = await params;
  return flexPackPageMetadata(uuid, `/venue/${slug}/flex-pack/${uuid}/`);
}

export default async function VenueFlexPackPage({ params }: Props) {
  const { slug, uuid } = await params;
  return <FlexPackPage uuid={uuid} backHref={`/venue/${slug}/`} />;
}
