import type { Metadata } from "next";
import { fundraiserPageMetadata } from "@/lib/seo";
import FundraiserPage from "../../FundraiserPage";

type Props = {
  params: Promise<{ slug: string; campaignSlug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, campaignSlug } = await params;
  return fundraiserPageMetadata(campaignSlug, `/${slug}/fundraisers/${campaignSlug}/`, {
    organizationSlug: slug,
  });
}

export default async function OrgFundraiserPage({ params }: Props) {
  const { slug, campaignSlug } = await params;
  return <FundraiserPage campaignSlug={campaignSlug} slug={slug} />;
}
