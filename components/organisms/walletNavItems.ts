import { Coins, PaperPlaneTilt, Tag, Ticket, UserCircle } from "@phosphor-icons/react";

/* The wallet's sections: one list for the wallet itself and for every real page that lives inside it (the ticket pages), so the rail and the phone dock are the same everywhere. */
export const WALLET_NAV = [
  { id: "events", label: "Tickets", icon: Ticket },
  { id: "listings", label: "Transfers", icon: PaperPlaneTilt },
  { id: "resale", label: "Listings", icon: Tag },
  { id: "money", label: "Money", icon: Coins },
  { id: "profile", label: "Profile", icon: UserCircle },
] as const;

/** the wallet's address for each section (/wallet#tickets) */
export const WALLET_HASH: Record<string, string> = { events: "tickets", listings: "transfers", resale: "listings", money: "money", profile: "profile" };
