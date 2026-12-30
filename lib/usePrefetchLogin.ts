"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";

/** Warm `/login` while the visitor may tap “Log in to buy”. */
export function usePrefetchLogin() {
  const router = useRouter();
  const { ready, isAuthenticated } = useAuth();

  useEffect(() => {
    if (!ready || isAuthenticated) return;
    router.prefetch("/login/");
  }, [ready, isAuthenticated, router]);
}