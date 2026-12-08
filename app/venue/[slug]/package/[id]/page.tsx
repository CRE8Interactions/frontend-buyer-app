import type { Metadata } from "next";
import { packagePageMetadata } from "@/lib/seo";
import PackagePage from "../../../../[slug]/PackagePage";

type Props = {
  params: Promise<{ slug: string; id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, id } = await params;
  return packagePageMetadata(id, `/venue/${slug}/package/${id}/`);
}

export default async function VenuePackagePage({ params }: Props) {
  const { slug, id } = await params;
  return <PackagePage id={id} venueSlug={slug} />;
}
