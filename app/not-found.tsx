import type { Metadata } from "next";
import DeadEnd from "@/components/organisms/DeadEnd";

export const metadata: Metadata = { title: "Page not found | Blocktickets", robots: { index: false } };

/* Every address that leads nowhere (an unknown page, a team or event that does not exist, a notFound() from any page) ends here. */
export default function NotFound() {
  return <DeadEnd code="Error 404" title="We checked every drawer." text="That page isn’t filed here. The link may be old, or the page may have moved." />;
}
