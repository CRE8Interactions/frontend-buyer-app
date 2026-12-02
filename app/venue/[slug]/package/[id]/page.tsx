import { Suspense } from "react";
import type { Metadata } from "next";
import RouteLoader from "@/components/molecules/RouteLoader";
import PackageDetailClient from "@/components/organisms/PackageDetailClient";
import { packagePageMetadata } from "@/lib/seo";

type Props = {
  params: Promise<{ slug: string; id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, id } = await params;
  return packagePageMetadata(id, `/venue/${slug}/package/${id}/`);
}

export default async function VenuePackagePage({ params }: Props) {
  const { slug, id } = await params;
  return (
    <Suspense fallback={<RouteLoader />}>
      <PackageDetailClient
        key={id}
        packageId={id}
        backHref={`/venue/${slug}/`}
      />
    </Suspense>
  );
}
