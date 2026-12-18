"use client";

import { useLayoutEffect } from "react";
import { startSeasonPrefetch } from "./seasonPrefetch";

/** Starts event / seatmap / inventory fetches before EventStudio mounts (replaces the inline HTML script Next.js 16 disallows). */
export default function SeasonPrefetchBootstrap({ slug, code }: { slug: string; code: string }) {
  useLayoutEffect(() => {
    startSeasonPrefetch(slug, code);
  }, [slug, code]);
  return null;
}