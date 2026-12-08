"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { Geist } from "next/font/google";
import Nav from "../../../concept/Nav";
import { CSS } from "../../../concept/styles";
import MenuExperience, { decodeMenuParam } from "@/components/organisms/MenuExperience";

const sans = Geist({ subsets: ["latin"], display: "swap" });

function MenuPageInner() {
  const params = useParams<{ organization_uuid: string; slug: string[] }>();
  const slug = params.slug ?? [];
  const venueUuid = slug.length >= 2 ? decodeMenuParam(slug[0]) : undefined;
  const menuKey = slug.length >= 2 ? slug[1] : slug[0];
  return <MenuExperience organizationUuid={params.organization_uuid} venueUuid={venueUuid} menuKey={menuKey} />;
}

/* The menu a fan opens from the QR code at their seat: the wallet's frame (same top bar, background and parts), no sign-in needed. */
export default function MenuPage() {
  return (
    <div className={`n ${sans.className}`}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <style dangerouslySetInnerHTML={{ __html: `.n{--land:cubic-bezier(.34,1.3,.64,1);--out:cubic-bezier(.23,1,.32,1)}.n button,.n [role=button],.n a,.n summary{-webkit-tap-highlight-color:transparent;touch-action:manipulation}.n{-webkit-text-size-adjust:100%}@media(pointer:coarse){.n input,.n textarea,.n select{font-size:16px}}` }} />
      <Nav variant="user" hideAccountOnPhone />
      <Suspense fallback={null}>
        <MenuPageInner />
      </Suspense>
    </div>
  );
}
