"use client";

import { Geist } from "next/font/google";
import Nav from "../concept/Nav";
import PageGate from "@/components/molecules/PageGate";
import Footer from "../concept/Footer";
import { CSS } from "../concept/styles";
import { TM_CSS } from "./styles";
import { PG_CSS } from "./pages-styles";
import ThemeScript from "@/components/atoms/ThemeScript";

const sans = Geist({ subsets: ["latin"], display: "swap" });

/* The frame itself: the nav, the footer and the page's theme, from raw values. TeamShell (a server component, for the pages a team storefront links to) and the
   checkout (which learns the team from the cart, in the browser) both stand on this, so there is one frame to change. The three custom properties are the whole theme. */
export default function ThemeFrame({ color, onColor, photo = "none", photoPos = "50% 50%", gate = "stage", brand, account, extraCss, footer = true, children }: {
  color: string; onColor: string; photo?: string; photoPos?: string; gate?: "stage" | "season" | "none"; /** the team account: the team's mark stands in the bar */ brand?: { name: string; logo: string; href: string; slug?: string; short?: string }; account?: { name: string; email: string }; /** page CSS for what the frame wraps */ extraCss?: string; /** false for an app screen that has no footer */ footer?: boolean; children: React.ReactNode;
}) {
  const theme = { "--t": color, "--on-t": onColor, "--photo": photo === "none" ? "none" : `url(${photo})`, "--photo-pos": photoPos } as React.CSSProperties;
  return (
    <div className={`n tm pg ${sans.className}`} style={theme}>
      <style dangerouslySetInnerHTML={{ __html: CSS + TM_CSS + PG_CSS + (extraCss ?? "") }} />
      <ThemeScript />
      {gate !== "none" && <PageGate variant={gate} />}
      <Nav variant="user" brand={brand} account={account} />
      <main className="tm-main">{children}</main>
      {footer && <Footer />}
    </div>
  );
}
