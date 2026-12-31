import type { Metadata } from "next";
import { CHECKOUT_DEFAULT_TAB_TITLE } from "@/lib/checkoutDocumentTitle";

export const metadata: Metadata = {
  title: { absolute: CHECKOUT_DEFAULT_TAB_TITLE },
  robots: { index: false, follow: false },
};

export default function CheckoutLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
