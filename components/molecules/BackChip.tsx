import Link from "next/link";
import type { MouseEventHandler } from "react";
import { chipBtnCls } from "@/components/molecules/Card";

const internalPath = (href: string) => href.startsWith("/") && !href.startsWith("//");

/** BackChip — chip-style back link for app detail pages. */
export default function BackChip({
  href,
  label = "Back",
  onClick,
}: {
  href: string;
  label?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}) {
  const body = (
    <>
      <span aria-hidden>←</span> {label}
    </>
  );
  if (internalPath(href)) {
    return (
      <Link href={href} className={chipBtnCls} onClick={onClick}>
        {body}
      </Link>
    );
  }
  return (
    <a href={href} className={chipBtnCls} onClick={onClick}>
      {body}
    </a>
  );
}