"use client";

/**
 * The page a host lands on after starting a group purchase, in the wallet's own frame and parts: the event (each side's square crest), the invite link, and how it works.
 * Everything here is real: the event and link come from the invitation. The page cannot tell who has accepted (the API only returns the invitation), so it shows no guest list
 * and no progress; a joined count appears only if the invitation itself carries one. ?sample shows a made-up invitation, the template for this page.
 */

import { useEffect, useState } from "react";
import { CalendarBlank, CaretLeft, ChatCircleText, Check, Copy, EnvelopeSimple, ShareNetwork, WhatsappLogo } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHead } from "@/components/organisms/WalletParts";
import { CopyButton, CopyField } from "@/components/ui/copy-field";
import { DockBar, DockButton } from "@/components/ui/dock-bar";
import { getEvent, getGroupInvitation } from "@/lib/api";
import { formatEventWhen, imageUrl } from "@/lib/helpers";
import { cn } from "@/lib/utils";

type GroupInvite = {
  groupCode?: string; inviteLink?: string;
  event?: { data?: { attributes?: { name?: string; start?: string; image?: unknown; venue?: { data?: { attributes?: { name?: string; timezone?: string } } } } } };
};
type Attraction = { name?: string; order?: number; primary?: boolean; artwork?: unknown };

/* the wallet's card fill, a step lighter on a white page (the wallet's 70% grey reads heavy there); dark mode keeps the wallet's value */
const CARD = "rounded-[28px] bg-secondary/70 p-5 [:root[data-nt=light]_&]:bg-secondary/35";
/* what happens to a group purchase, in plain words (no progress is claimed: nothing on this page can tell who has bought) */
const STEPS: [string, string][] = [["Send your link", "Share it with everyone you want to sit with."], ["Friends choose their seats", "Each person opens the link, picks seats and pays for their own tickets, so you never front the money."], ["Sit together", "Tickets bought through your link are grouped under your code."]];
const H2 = "text-[20px] font-semibold leading-tight tracking-[-0.02em]";

export default function WalletGroup({ groupCode }: { groupCode: string }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<GroupInvite | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [crests, setCrests] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    if (process.env.NODE_ENV !== "production" && new URLSearchParams(window.location.search).has("sample")) { /* made-up invitation: development only */
      setData({ event: { data: { attributes: { name: "Niagara IceDogs vs Ottawa 67’s", start: (() => { const d = new Date(); d.setUTCDate(d.getUTCDate() + 9); d.setUTCHours(0, 30, 0, 0); return d.toISOString(); })(), venue: { data: { attributes: { name: "Meridian Centre", timezone: "America/Toronto" } } } } } } });
      const sq = (a: string, c: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${c}"/><text x="50" y="62" font-family="Arial" font-weight="700" font-size="38" text-anchor="middle" fill="#fff">${a}</text></svg>`)}`;
      setCrests([sq("NI", "#c8102e")]);
      setLoading(false);
      return;
    }
    getGroupInvitation(groupCode)
      .then((res) => {
        if (cancelled) return;
        const invite = res?.data?.data?.[0]?.attributes as GroupInvite | undefined;
        setData(invite || null);
        /* the picture is the event's square artwork (each side's crest from its attractions), not the event's wide image: read it from the invitation's event, else from the event itself */
        const ev = invite?.event?.data?.attributes as { uuid?: string; attractions?: unknown } | undefined;
        /* one picture: the home side's square crest (the team named first in "A vs B"; otherwise the primary or first attraction that has artwork) */
        const fromAttractions = (a: unknown, title?: string) => {
          const list = Array.isArray(a) ? a : (a as { data?: unknown[] } | undefined)?.data ?? [];
          const items = (list as Array<{ attributes?: Attraction } & Attraction>).map((x) => x.attributes ?? x).filter((x) => x?.artwork).sort((x, y) => (x.order ?? 0) - (y.order ?? 0));
          const norm = (t?: string) => (t ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
          const first = norm(/^(.*?)\s+vs\.?\s+/i.exec(title ?? "")?.[1]);
          const home = (first && items.find((x) => { const n = norm(x.name); return !!n && (n === first || first.includes(n) || n.includes(first)); })) || items.find((x) => x.primary) || items[0];
          const url = home ? imageUrl(home.artwork as never, "") : "";
          return url ? [url] : [];
        };
        const direct = fromAttractions(ev?.attractions, invite?.event?.data?.attributes?.name);
        if (direct.length) setCrests(direct);
        else if (ev?.uuid) getEvent(ev.uuid).then((r) => { if (cancelled) return; const d = r?.data; const one = Array.isArray(d) ? d[0] : d?.data?.attributes ?? d?.event ?? d; setCrests(fromAttractions(one?.attractions, one?.name ?? invite?.event?.data?.attributes?.name)); }).catch(() => { /* no artwork: the hero simply has no crests */ });
        if (!invite) setError("This invitation was not found, or the link is out of date.");
      })
      .catch(() => { if (!cancelled) setError("We couldn’t load this group invitation."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [groupCode]);

  const event = data?.event?.data?.attributes;
  const venue = event?.venue?.data?.attributes;
  const link = data?.inviteLink || (typeof window !== "undefined" ? `${window.location.origin}/group/${groupCode}/` : `/group/${groupCode}/`);
  /* only what the invitation itself reports: a list of people who joined, if the API sends one */
  const joined = (() => { const inv = data as unknown as Record<string, unknown> | null; for (const k of ["members", "participants", "purchases", "orders", "guests", "invitees"]) { const v = inv?.[k]; const list = Array.isArray(v) ? v : (v as { data?: unknown[] } | undefined)?.data; if (Array.isArray(list)) return list.length; } return null; })();
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const when = formatEventWhen(event?.start, venue?.timezone, "ddd, MMM D · h:mm A");

  const copyLink = async () => { try { await navigator.clipboard.writeText(link); } catch { /* blocked: the label still confirms the press */ } setCopied(true); setTimeout(() => setCopied(false), 1800); };
  const msg = `Join my group for ${event?.name ?? "this event"}`;
  const share = async () => { try { await navigator.share({ title: event?.name ?? "Join my group", text: `Join my group for ${event?.name ?? "this event"}`, url: link }); } catch { /* dismissed */ } };

  return (
    <div data-scroll-root className="min-h-screen bg-background text-foreground">
      <main className="mx-auto w-full max-w-[1100px] px-4 pb-28 pt-[104px] sm:px-8 md:pt-[124px]">
        <Button asChild variant="tertiary" size="sm" className="mb-4 sm:mb-6"><a href="/wallet/#tickets"><CaretLeft weight="bold" aria-hidden />My tickets</a></Button>
        <div className="max-sm:[&_p]:hidden"><PageHead title="Your group">Send your link, and friends buy their own tickets next to yours.</PageHead></div>

        {loading ? (
          <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]" aria-busy="true" aria-label="Loading group"><Skeleton className="h-[220px] rounded-[28px]" /><Skeleton className="h-[320px] rounded-[28px]" /></div>
        ) : error || !data ? (
          <div className={cn(CARD, "mt-8")}><Empty><EmptyHeader><EmptyTitle>Group not found</EmptyTitle><EmptyDescription>{error}</EmptyDescription></EmptyHeader><Button variant="secondary" onClick={() => { window.location.href = "/browse/"; }}>Browse events</Button></Empty></div>
        ) : (
          <div className="mt-5 grid gap-5 sm:mt-8 sm:gap-6 lg:gap-8">
            {/* the event, as the page's stage: its picture with the title, the date and the venue over it, and the group code in the corner */}
            {/* the event as a ticket: the game on top, then a perforated stub that holds the group code */}
            <section aria-label="Event" className={cn("relative overflow-hidden rounded-[28px] bg-secondary/70 [:root[data-nt=light]_&]:bg-secondary/35")}>
              <div className="grid gap-5 p-5 sm:gap-6 sm:p-8">
                <div className="flex items-center gap-4 sm:gap-6">
                  {crests[0] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={crests[0]} alt="" className="size-[68px] shrink-0 rounded-[20px] bg-background/70 object-cover ring-1 ring-foreground/10 sm:size-[112px] sm:rounded-[28px]" />
                  )}
                  <div className="grid min-w-0 gap-1.5 sm:gap-2">
                    <p className="text-[13px] font-medium text-ink2">Group purchase</p>
                    <h2 className="text-balance text-[clamp(22px,3.4vw,36px)] font-semibold leading-[1.05] tracking-[-0.035em]">{event?.name || "Event"}</h2>
                  </div>
                </div>
                {(when || venue?.name) && (
                  <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[16px] leading-snug sm:text-[17px]">
                    <CalendarBlank weight="bold" aria-hidden className="size-[18px] shrink-0 text-ink2" />
                    {when && <span className="whitespace-nowrap font-semibold tracking-[-0.01em]">{when}</span>}
                    {venue?.name && <span className="whitespace-nowrap text-ink2"><span aria-hidden className="max-sm:hidden">· </span>{venue.name}</span>}
                  </p>
                )}
              </div>
              <div className="relative flex items-center justify-between gap-4 border-t border-dashed border-foreground/20 px-5 py-4 sm:px-8 sm:py-5">
                <span aria-hidden className="absolute -left-3 -top-3 size-6 rounded-full bg-background" />
                <span aria-hidden className="absolute -right-3 -top-3 size-6 rounded-full bg-background" />
                <div className="grid leading-tight"><span className="text-[13px] font-medium text-ink2">Group code</span><span className="font-mono text-[22px] font-semibold tracking-[0.1em] sm:text-[26px]">{groupCode}</span></div>
                <CopyButton value={groupCode} />
              </div>
            </section>

            <div className="grid items-start gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-8">
              <div className={cn(CARD, "grid gap-5 sm:p-6")}>
                <div className="grid gap-1"><h2 className={H2}>Invite your group</h2><p className="text-[15px] text-ink2">Anyone with this link can join. Press the link to copy it.</p></div>
                <CopyField aria-label="Invite link" value={link} copyOnClick size="lg" />
                <div className="grid gap-2">
                  <p className="text-[13px] font-medium text-ink2">Or send it with</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 [&>*]:w-full max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 lg:max-xl:[&>*:last-child:nth-child(odd)]:col-span-2">
                    {canShare && <Button variant="secondary" size="md" onClick={share}><ShareNetwork weight="bold" aria-hidden />Share</Button>}
                    <Button asChild variant="secondary" size="md"><a href={`sms:?&body=${encodeURIComponent(`${msg} ${link}`)}`}><ChatCircleText weight="bold" aria-hidden />Message</a></Button>
                    <Button asChild variant="secondary" size="md"><a href={`https://wa.me/?text=${encodeURIComponent(`${msg} ${link}`)}`} target="_blank" rel="noopener noreferrer"><WhatsappLogo weight="bold" aria-hidden />WhatsApp</a></Button>
                    <Button asChild variant="secondary" size="md"><a href={`mailto:?subject=${encodeURIComponent(msg)}&body=${encodeURIComponent(link)}`}><EnvelopeSimple weight="bold" aria-hidden />Email</a></Button>
                  </div>
                </div>
              </div>

              <div className={cn(CARD, "grid gap-4 sm:p-6")}>
                <h2 className={H2}>How it works</h2>
                <ol className="grid gap-4">
                  {STEPS.map(([t, d], i) => (
                    <li key={t} className="flex gap-3.5">
                      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-background/70 text-[14px] font-semibold tabular-nums">{i + 1}</span>
                      <div className="grid gap-0.5"><p className="text-[16px] font-semibold leading-tight">{t}</p><p className="text-[14.5px] leading-snug text-ink2">{d}</p></div>
                    </li>
                  ))}
                </ol>
                {joined != null && <p className="rounded-[18px] bg-background/70 px-4 py-3 text-[15px]"><b className="font-semibold tabular-nums">{joined}</b> {joined === 1 ? "person has" : "people have"} joined through this link.</p>}
              </div>
            </div>
          </div>
        )}
      </main>

      {!loading && data && (
        <DockBar title="Invite your group" hint="Anyone with the link can join"
          action={<DockButton onClick={canShare ? share : copyLink} aria-live="polite">{canShare ? <><ShareNetwork weight="bold" aria-hidden />Share link</> : copied ? <><Check weight="bold" aria-hidden />Copied</> : <><Copy weight="bold" aria-hidden />Copy link</>}</DockButton>} />
      )}
    </div>
  );
}
