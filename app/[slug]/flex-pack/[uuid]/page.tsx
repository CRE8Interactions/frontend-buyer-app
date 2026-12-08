import type { Metadata } from "next";
import { flexPackPageMetadata } from "@/lib/seo";
import FlexPackPage from "../../FlexPackPage";

type Props = {
  params: Promise<{ slug: string; uuid: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, uuid } = await params;
  return flexPackPageMetadata(uuid, `/${slug}/flex-pack/${uuid}/`);
}

export default async function OrgFlexPackPage({ params }: Props) {
  const { slug, uuid } = await params;
  return <FlexPackPage uuid={uuid} slug={slug} backHref={`/${slug}/`} />;
}
