import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { formatCurrency } from "@/lib/helpers";
import { money } from "@/lib/money";

vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import { FlexCards } from "./Packages";

describe("FlexCards", () => {
  const flex = [
    {
      count: 2,
      price: formatCurrency(35.53),
      each: 17.77,
      href: "/team/flex-pack/a",
      name: "Silver Package",
    },
    {
      count: 4,
      price: formatCurrency(80.68),
      each: 20.17,
      href: "/team/flex-pack/b",
    },
  ];

  it("does not show Save percent badges", () => {
    const html = renderToStaticMarkup(<FlexCards flex={flex} />);
    expect(html).not.toMatch(/Save \d+%/);
  });

  it("shows pack price and per-voucher amounts from storefront formatting", () => {
    const html = renderToStaticMarkup(<FlexCards flex={flex} />);
    expect(html).toContain(formatCurrency(35.53));
    expect(html).toContain(`${money(17.77)} each`);
    expect(html).toContain(formatCurrency(80.68));
    expect(html).toContain(`${money(20.17)} each`);
  });

  it("omits pack links when the org has no flex packs", () => {
    const html = renderToStaticMarkup(<FlexCards flex={[]} />);
    expect(html).not.toContain('href="/team/flex-pack/');
    expect(html).not.toContain(" each");
  });

  it("links each pack to its storefront flex URL", () => {
    const html = renderToStaticMarkup(<FlexCards flex={flex} />);
    expect(html).toContain('href="/team/flex-pack/a"');
    expect(html).toContain("Silver Package");
  });
});