import type { Metadata } from "next";
import { packagePageMetadata } from "@/lib/seo";
import PackagePage from "../../PackagePage";

type Props = {
  params: Promise<{ slug: string; id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, id } = await params;
  return packagePageMetadata(id, `/${slug}/package/${id}/`);
}

export default async function OrgPackagePage({ params }: Props) {
  const { slug, id } = await params;
  return <PackagePage id={id} slug={slug} />;
}
