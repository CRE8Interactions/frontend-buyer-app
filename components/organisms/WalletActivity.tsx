"use client";

/**
 * Account activity for a team account: purchases, gifts and credits with that team, newest first, and the credit the buyer has to spend.
 * Demo rows until the backend sends them (GET /buyer/activity); an account with none shows the empty state.
 */

import { Coins, HandHeart, Receipt, type Icon } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from "@/components/ui/item";
import { cn } from "@/lib/utils";

type Row = { id: string; item: string; on: string; kind: "Purchase" | "Gift" | "Credit"; amount: number };

const ICON: Record<Row["kind"], Icon> = { Purchase: Receipt, Gift: HandHeart, Credit: Coins };
const usd = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n).toLocaleString("en-US", { style: "currency", currency: "USD" })}`;

const DEMO: Record<string, Row[]> = {
  "nm-state": [
    { id: "a1", item: "Aggie Football Season Seats, Level A", on: "Jul 12, 2026", kind: "Purchase", amount: -780 },
    { id: "a2", item: "Aggie Club Annual Fund", on: "Jun 12, 2026", kind: "Gift", amount: -2500 },
    { id: "a3", item: "Account credit applied", on: "May 28, 2026", kind: "Credit", amount: 25 },
  ],
};

export default function WalletActivity({ team, empty }: { team: string; empty?: boolean }) {
  const rows = empty ? [] : DEMO[team] ?? [];
  const credit = rows.filter((r) => r.kind === "Credit").reduce((s, r) => s + r.amount, 0);
  return (
    <section aria-label="Account activity" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="px-1 text-[clamp(20px,2.2vw,24px)] font-semibold tracking-[-0.02em]">Account activity</h2>
        <Badge color={credit > 0 ? "success" : "default"}>{credit > 0 ? `$${credit.toFixed(2)} credit` : "No credit"}</Badge>
      </div>
      {rows.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon"><Receipt weight="bold" /></EmptyMedia>
            <EmptyTitle>Nothing here yet</EmptyTitle>
            <EmptyDescription>Purchases, gifts and credits will appear here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ItemGroup>
          {rows.map((r, i) => {
            const Ic = ICON[r.kind];
            return (
              <div key={r.id}>
                <Item>
                  <ItemMedia variant="icon"><Ic weight="bold" /></ItemMedia>
                  <ItemContent>
                    <ItemTitle>{r.item}</ItemTitle>
                    <ItemDescription>{r.on} · {r.kind}</ItemDescription>
                  </ItemContent>
                  <ItemActions><span className={cn("text-[15px] font-semibold tabular-nums", r.amount > 0 && "text-[var(--t-ui,var(--h-success))]")}>{usd(r.amount)}</span></ItemActions>
                </Item>
                {i < rows.length - 1 && <ItemSeparator />}
              </div>
            );
          })}
        </ItemGroup>
      )}
    </section>
  );
}
