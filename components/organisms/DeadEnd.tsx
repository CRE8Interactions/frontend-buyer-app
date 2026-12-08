import { Geist } from "next/font/google";
import Nav from "@/app/concept/Nav";
import { CSS } from "@/app/concept/styles";
import DeadEndActions from "@/components/organisms/DeadEndActions";
import Drawer from "@/components/ui/hairline-drawer";
import ThemeScript from "@/components/atoms/ThemeScript";

const sans = Geist({ subsets: ["latin"], display: "swap" });

/* Where a visitor lands when there is nothing to show (a page that does not exist, or one that broke): the site's top bar, an animated illustration, the reason in two short lines,
   and always a way on. `onRetry` adds a Try again button (for an error that may pass). */
export default function DeadEnd({ code, title, text, onRetry }: { code: string; title: string; text: string; onRetry?: () => void }) {
  return (
    <div className={`n ${sans.className}`}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <style dangerouslySetInnerHTML={{ __html: `.n{--land:cubic-bezier(.34,1.3,.64,1);--out:cubic-bezier(.23,1,.32,1)}.n button,.n [role=button],.n a,.n summary{-webkit-tap-highlight-color:transparent;touch-action:manipulation}.n{-webkit-text-size-adjust:100%}` }} />
      <ThemeScript />
      <Nav variant="user" hideAccountOnPhone />
      <div className="min-h-screen bg-background text-foreground">
        <main className="mx-auto grid min-h-screen w-full max-w-[480px] content-center justify-items-center gap-8 px-4 pb-16 pt-[104px] text-center sm:px-8">
          <Drawer auto style={{ width: "min(264px,68vw)" }} label="A filing cabinet of three drawers, nothing inside" />
          <div className="grid gap-3">
            <p className="text-[20px] font-normal text-ink2">{code}</p>
            <h1 className="text-balance text-[clamp(26px,7vw,32px)] font-semibold leading-[1.1] tracking-[-0.03em]">{title}</h1>
            <p className="mx-auto max-w-[36ch] text-[16px] leading-snug text-ink2">{text}</p>
          </div>
          <div className="w-full max-w-[360px]"><DeadEndActions onRetry={onRetry} /></div>
        </main>
      </div>
    </div>
  );
}
