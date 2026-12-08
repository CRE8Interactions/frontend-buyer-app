"use client";

import { useEffect } from "react";
import DeadEnd from "@/components/organisms/DeadEnd";

/* When a page breaks while it loads or runs: say so plainly, offer another try, and always leave a way on. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <DeadEnd code={error.digest ? `Error · ${error.digest}` : "Something went wrong"} title="That drawer is stuck." text="It’s on our side. Try again, or pick up from somewhere else." onRetry={reset} />;
}
