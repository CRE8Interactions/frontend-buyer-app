"use client";

import { useState } from "react";
import { CaretDown, Check } from "@phosphor-icons/react";
import { Drawer, DrawerBody, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { TEAMS } from "@/app/[slug]/teams";
import { copyFor, switchProfile, teamAccounts, teamVars } from "@/lib/teamProfile";

/* Phone only: the bar has no account menu, so the Profile tab carries the switch. A small pill under the buyer's name shows which wallet this is
   (crest + name) and opens a drawer of crest tiles, one per profile on this email. Same switchProfile() as the desktop menu. */
export default function ProfileSwitcher({ team }: { team: string | null }) {
  const [open, setOpen] = useState(false);
  const teams = teamAccounts();
  if (teams.length === 0) return null;
  const now = team ? TEAMS[team] : null;
  const tile = (key: string, label: string, sub: string, logo: string, on: boolean, slug: string | null) => (
    <button key={key} type="button" aria-current={on ? "true" : undefined} onClick={() => { setOpen(false); if (!on) switchProfile(slug); }}
      className="h-focus-ring flex w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-3 text-left outline-none transition-colors active:bg-h-default aria-[current=true]:cursor-default aria-[current=true]:bg-h-default">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt="" className="size-11 shrink-0 rounded-[10px] bg-white object-contain p-1.5" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold text-h-foreground">{label}</span>
        <span className="block truncate text-[13px] text-h-muted">{sub}</span>
      </span>
      {on && <Check weight="bold" className="size-5 shrink-0 text-[var(--t-ui)]" aria-label="Current profile" />}
    </button>
  );
  return (
    <div className="md:hidden">
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`Switch profile, now ${team ? copyFor(team).short : "Blocktickets"}`}
        className="h-focus-ring mt-3 inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-h-default py-1 pl-1.5 pr-3 text-[14px] font-medium text-h-foreground outline-none transition-transform active:scale-95 motion-reduce:transition-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={now?.logo ?? "/blocktickets-emblem-navy.svg"} alt="" className="size-7 rounded-[7px] bg-white object-contain p-1" />
        {team ? copyFor(team).short : "Blocktickets"}
        <CaretDown weight="bold" className="size-3.5 text-h-muted" />
      </button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent data-team-vars={team ? "" : undefined} style={teamVars(team ?? undefined)}>
          <DrawerHeader>
            <DrawerTitle>Switch profile</DrawerTitle>
            <DrawerDescription>Same email, different wallet. Nobody gets signed out.</DrawerDescription>
          </DrawerHeader>
          <DrawerBody className="flex flex-col gap-1 pb-[calc(16px+env(safe-area-inset-bottom,0px))]">
            {tile("me", "Blocktickets account", "All your events", "/blocktickets-emblem-navy.svg", team === null, null)}
            {teams.map((x) => tile(x.slug, x.name, `${copyFor(x.slug).club} member`, x.logo, team === x.slug, x.slug))}
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
