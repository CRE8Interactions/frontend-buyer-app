import type { Metadata } from "next";
import { fundraiserPageMetadata } from "@/lib/seo";
import FundraiserPage from "../../[slug]/FundraiserPage";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ organizationUUID?: string }>;
};

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const { slug } = await params;
  const { organizationUUID } = await searchParams;
  return fundraiserPageMetadata(slug, `/fundraise/${slug}/`, {
    organizationUUID,
  });
}

export default async function FundraiseSlugPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { organizationUUID } = await searchParams;
  return <FundraiserPage campaignSlug={slug} organizationUUID={organizationUUID} />;
}
