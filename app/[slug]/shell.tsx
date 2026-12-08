import ThemeFrame from "./ThemeFrame";
import { onColor, PHOTO_FOCUS, type Team } from "./teams";

/* The frame for every page a team storefront links to (season seats, flex packs, venues, packages): the same Nav and Footer, and the same three
   theme properties as the storefront, so a team's colour carries through the whole trip. */
export default function TeamShell({ team, children, gate = "stage" }: { team: Team; children: React.ReactNode; gate?: "stage" | "season" | "none" }) {
  return (
    <ThemeFrame color={team.color} onColor={team.onColor ?? onColor(team.color)} photo={team.photo} photoPos={PHOTO_FOCUS[team.slug] ?? "50% 50%"} gate={gate}>
      {children}
    </ThemeFrame>
  );
}
