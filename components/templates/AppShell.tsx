"use client";

import { useEffect, type ReactNode } from "react";
import { Geist } from "next/font/google";
import Nav from "@/app/concept/Nav";
import { CSS } from "@/app/concept/styles";
import ThemeScript from "@/components/atoms/ThemeScript";
import { Loader } from "@/components/ui/loader";
import { useAuth, setLastKnown } from "@/lib/auth";

const sans = Geist({ subsets: ["latin"], display: "swap" });

/**
 * AppShell — chrome for fan-app pages (purchase, fundraisers, flex packs, wallet).
 * The same frame as the rest of the site: the shared top bar (search, theme, account) on the site's own theme.
 * `search` and `hideHeader` are kept so existing callers do not change.
 */
export default function AppShell({
  children,
  search = true,
  requireAuth = false,
  hideHeader = false,
}: {
  children: ReactNode;
  search?: boolean;
  requireAuth?: boolean;
  hideHeader?: boolean;
}) {
  const { ready, isAuthenticated } = useAuth();

  useEffect(() => {
    if (!ready || !requireAuth || isAuthenticated) return;
    const returnTo = window.location.pathname + window.location.search;
    setLastKnown(returnTo);
    window.location.href = `/login/?from=${encodeURIComponent(returnTo)}`;
  }, [ready, requireAuth, isAuthenticated]);

  return (
    <div className={`n ${sans.className}`}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <style dangerouslySetInnerHTML={{ __html: `.n{--land:cubic-bezier(.34,1.3,.64,1);--out:cubic-bezier(.23,1,.32,1)}.n button,.n [role=button],.n a,.n summary{-webkit-tap-highlight-color:transparent;touch-action:manipulation}.n{-webkit-text-size-adjust:100%}` }} />
      <ThemeScript />
      {!hideHeader && <Nav variant="user" search={search} hideAccountOnPhone />}
      <div className="min-h-screen bg-background text-foreground">
        <main className={`container-x relative pb-24 ${hideHeader ? "pt-6" : "pt-[104px]"}`}>
          {requireAuth && (!ready || !isAuthenticated) ? (
            <div className="grid min-h-[50vh] place-items-center"><Loader label={ready ? "Redirecting" : "Loading"} /></div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
