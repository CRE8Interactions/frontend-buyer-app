import type { Viewport } from "next";
import { Geist } from "next/font/google";
import Nav from "../../concept/Nav";
import { CSS } from "../../concept/styles";
import WalletGroup from "@/components/organisms/WalletGroup";
import ThemeScript from "@/components/atoms/ThemeScript";

/* Same phone baseline and the same top bar as /wallet: the group page is built from the wallet's own frame and parts. */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#0b0b0c" }],
};

const sans = Geist({ subsets: ["latin"], display: "swap" });

export default async function GroupManagePage({ params }: { params: Promise<{ groupCode: string }> }) {
  const { groupCode } = await params;
  return (
    <div className={`n ${sans.className}`}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <style dangerouslySetInnerHTML={{ __html: `.n{--land:cubic-bezier(.34,1.3,.64,1);--out:cubic-bezier(.23,1,.32,1)}.n button,.n [role=button],.n a,.n summary{-webkit-tap-highlight-color:transparent;touch-action:manipulation}.n{-webkit-text-size-adjust:100%}@media(pointer:coarse){.n input,.n textarea,.n select{font-size:16px}}` }} />
      <ThemeScript />
      <Nav variant="user" hideAccountOnPhone />
      <WalletGroup groupCode={groupCode} />
    </div>
  );
}
