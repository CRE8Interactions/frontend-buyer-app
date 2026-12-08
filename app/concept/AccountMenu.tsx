"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ArrowsLeftRight, Check, Compass, Gear, HandHeart, SignOut, Ticket } from "@phosphor-icons/react";
import Button from "@/components/atoms/Button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { switchProfile, teamAccounts } from "@/lib/teamProfile";
import { WALLET_SECTIONS } from "@/lib/walletSections";
import { displayName, useAuth } from "@/lib/auth";

/* The right-hand end of the ticket buyer's bar. Signed out it is the Log in button; signed in it is the account menu: the buyer's initials in a
   circle open a card with their name and email, the wallet sections, and Log out. */
export type DemoAccount = { name: string; email: string };

const initials = (name: string) => name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

type Row = { label: string; href: string; icon: ReactNode };

/* one email, several profiles: the regular wallet and a team account for each team the buyer holds something with. The current one is ticked; picking
   another remembers the choice and opens it (lib/teamProfile). Nobody is signed out. */
function Profiles({ team }: { team: string | null }) {
  const teams = teamAccounts();
  if (teams.length === 0) return null;
  const item = (key: string, label: string, on: boolean, slug: string | null, mark: ReactNode) => (
    <DropdownMenuItem key={key} onSelect={() => { if (!on) switchProfile(slug); }} aria-current={on ? "true" : undefined}>
      {mark}<span className="min-w-0 flex-1 truncate">{label}</span>{on && <Check weight="bold" className="size-4" aria-label="Current profile" />}
    </DropdownMenuItem>
  );
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>Switch profile</DropdownMenuLabel>
        {item("me", "Blocktickets account", team === null, null,
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/blocktickets-emblem-navy.svg" alt="" className="size-6 shrink-0 rounded-[6px] bg-white object-contain p-[3px] ring-1 ring-black/10" />)}
        {teams.map((t) => item(t.slug, t.name, team === t.slug, t.slug,
          // eslint-disable-next-line @next/next/no-img-element
          <img src={t.logo} alt="" className="size-6 shrink-0 rounded-[6px] bg-white object-contain p-[3px] ring-1 ring-black/10" />))}
      </DropdownMenuGroup>
    </>
  );
}

function AccountDropdown({ name, email, rows, onLogout, hideOnPhone, team = null }: { name: string; email?: string; rows: Row[]; onLogout: () => void; /** the team account this menu is on, null on the regular wallet and everywhere else */ team?: string | null; /** a phone has the account in the wallet's own dock (Profile), so the bar does not repeat it */ hideOnPhone?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={`Account menu for ${name}`} className={`${hideOnPhone ? "max-md:hidden " : ""}h-focus-ring inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none transition-transform active:scale-95 motion-reduce:transition-none`}>
          <Avatar size="md" color="accent" variant="soft"><AvatarFallback>{initials(name)}</AvatarFallback></Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[280px]">
        <div className="flex items-center gap-3 px-2.5 pt-2 pb-2.5">
          <Avatar size="md" color="accent" variant="soft"><AvatarFallback>{initials(name)}</AvatarFallback></Avatar>
          <div className="min-w-0">
            <span className="block truncate text-sm font-semibold text-h-foreground">{name}</span>
            {email && <span className="block truncate text-xs text-h-muted">{email}</span>}
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {rows.map((r) => (
            <DropdownMenuItem key={r.href} asChild><a href={r.href}>{r.icon}{r.label}</a></DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <Profiles team={team} />
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="danger" icon={<SignOut weight="bold" />} onSelect={onLogout}>Log out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function AccountMenu({ login = true, demo, hideOnPhone = false }: { login?: boolean; demo?: DemoAccount; /** inside the wallet frame a phone has the account in the dock (Profile), so the bar does not repeat it */ hideOnPhone?: boolean }) {
  const { user, ready, isAuthenticated, logout } = useAuth();
  const path = usePathname();

  /* The demo wallet has no session yet: it passes the sample buyer, and the menu points at the wallet's own screens. */
  /* on a team account the menu is that team's: the team is in the address (read after load, so the server and browser render the same first) */
  const [teamQ, setTeamQ] = useState<string | null>(null);
  useEffect(() => { setTeamQ(new URLSearchParams(window.location.search).get("team")); }, [path]);
  const team = path?.startsWith("/my-tickets") ? (teamQ ?? teamAccounts()[0]?.slug ?? null) : null;
  if (demo && team) {
    const rows: Row[] = [
      { label: "Tickets", href: "#tickets", icon: <Ticket weight="bold" /> },
      { label: "Transfers", href: "#transfers", icon: <ArrowsLeftRight weight="bold" /> },
      { label: "Giving", href: "#giving", icon: <HandHeart weight="bold" /> },
      { label: "Profile and settings", href: "#profile", icon: <Gear weight="bold" /> },
    ];
    return <AccountDropdown name={demo.name} email={demo.email} rows={rows} team={team} onLogout={() => window.location.assign("/login")} />;
  }
  if (demo) {
    const rows: Row[] = [
      { label: "Tickets", href: "/wallet#tickets", icon: <Ticket weight="bold" /> },
      { label: "Transfers", href: "/wallet#transfers", icon: <ArrowsLeftRight weight="bold" /> },
      { label: "Profile and settings", href: "/wallet#profile", icon: <Gear weight="bold" /> },
      { label: "Browse events", href: "/browse", icon: <Compass weight="bold" /> },
    ];
    return <AccountDropdown name={demo.name} email={demo.email} rows={rows} hideOnPhone onLogout={() => window.location.assign("/login")} />;
  }

  if (ready && isAuthenticated && user) {
    const rows: Row[] = [
      { label: "Wallet", href: "/wallet", icon: <Ticket weight="bold" /> },
      ...WALLET_SECTIONS.map((s) => ({ label: s.label, href: s.href, icon: s.icon })),
    ];
    return <AccountDropdown name={displayName(user)} email={user.email} rows={rows} hideOnPhone={hideOnPhone} onLogout={() => { logout(); window.location.assign("/browse/"); }} />;
  }

  if (!login) return null;
  /* until the session is known, hold the account circle's place instead of flashing Log in */
  if (!ready) return <span aria-hidden className="inline-block size-10 shrink-0 rounded-full bg-h-default" />;
  /* after logging in, come back to this page */
  const from = path && !path.startsWith("/login") ? `?from=${encodeURIComponent(path)}` : "";
  return <Button href={`/login${from}`} size="md">Log in</Button>;
}
