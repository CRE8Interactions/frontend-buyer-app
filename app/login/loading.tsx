import { Geist } from "next/font/google";
import { Loader } from "@/components/ui/loader";
import { CSS } from "../concept/styles";
import { BR_CSS } from "../browse/styles";
import { LG_CSS } from "./styles";

const sans = Geist({ subsets: ["latin"], display: "swap" });

/** Client nav into login — same stage shell as `LoginPage` (no parent `app/loading.tsx`, so this is the only route fallback). */
export default function Loading() {
  return (
    <div className={`n br lg ${sans.className}`}>
      <style dangerouslySetInnerHTML={{ __html: CSS + BR_CSS + LG_CSS }} />
      <main>
        <section
          className="lg-stage"
          aria-busy="true"
          aria-label="Taking you to sign in"
        >
          <Loader state="connecting" label="Taking you to sign in" />
        </section>
      </main>
    </div>
  );
}