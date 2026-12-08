import { Geist } from "next/font/google";
import PageGate from "@/components/molecules/PageGate";
import Nav from "../concept/Nav";
import Footer from "../concept/Footer";
import { CSS } from "../concept/styles";
import { BR_CSS } from "./styles";
import BrowseStudio from "./BrowseStudio";
import ThemeScript from "@/components/atoms/ThemeScript";

const sans = Geist({ subsets: ["latin"], display: "swap" });

export default function BrowsePage() {
  return (
    <div className={`n br ${sans.className}`}>
      <style dangerouslySetInnerHTML={{ __html: CSS + BR_CSS }} />
      <ThemeScript />
      <PageGate variant="browse" />
      <Nav variant="user" />
      <main className="br-main">
        <BrowseStudio />
      </main>
      <Footer />
    </div>
  );
}
