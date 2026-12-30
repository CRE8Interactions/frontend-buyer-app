import TeamShell from "../../[slug]/shell";
import TeamStudio from "../../[slug]/TeamStudio";
import { notFound } from "next/navigation";
import { loadVenue } from "../../[slug]/live-team";

type Props = { params: Promise<{ slug: string }> };

export default async function VenuePage({ params }: Props) {
  const { slug } = await params;
  const v = await loadVenue(slug);
  if (!v) notFound();
  return (
    <TeamShell team={v.team}>
      <TeamStudio
        key={v.slug}
        team={v.team}
        venue={{ name: v.name, info: v.info, events: v.events, slug: v.slug }}
      />
    </TeamShell>
  );
}
