import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dynamic fan-app routes need a Node server (not static export).
  trailingSlash: true,
  // The /concept page is the landing page: "/" serves it (beforeFiles, so it wins over app/page.tsx) and the old
  // /concept address redirects to "/" so there is one canonical URL.
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", destination: "/concept" },
        ...(process.env.NODE_ENV === "development"
          ? [{ source: "/brand/:asset*", destination: "/api/brand-preview/:asset*" }]
          : []),
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  /* the small section pictures made by scripts/make-seat-views.mjs: static files, kept by the browser and the CDN for a week */
  async headers() {
    return [{ source: "/seat-views/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }] }];
  },
  async redirects() {
    /* The wallet was redesigned as one page, /wallet, with its screens in the hash (see Wallet.tsx). The old wallet pages stay in the code but are no longer reachable:
       every link to one of them (checkout confirmation, back buttons, saved links) lands on the matching screen of the new wallet. Only the exact old pages move;
       the old ticket-detail pages under /my-events are left alone. The ticket pages (an order, an event, a pass, a package) open as that item's sheet in the wallet (?open=). */
    const wallet = (source: string, screen: string) => ({ source, destination: `/wallet#${screen}`, permanent: false });
    return [
      { source: "/concept", destination: "/", permanent: false },
      { source: "/sell", destination: "/sell-with-us", permanent: true },
      /* /my-tickets is the team account (a team's own wallet, app/my-tickets), not a wallet redirect */
      wallet("/my-events", "tickets"),
      wallet("/my-collectables", "tickets"),
      { source: "/event-details/:orderId", destination: "/wallet?open=order%3A:orderId#tickets", permanent: false },
      { source: "/guest-passes/:eventUUID", destination: "/wallet?open=guest%3A:eventUUID#tickets", permanent: false },
      { source: "/my-events/event-details/:eventUUID", destination: "/wallet?open=event%3A:eventUUID#tickets", permanent: false },
      { source: "/my-events/access-passes/:uuid", destination: "/wallet?open=pass%3A:uuid#tickets", permanent: false },
      { source: "/my-packages/:id/package-details/:orderId", destination: "/wallet?open=package%3A:orderId#tickets", permanent: false },
      wallet("/my-transfers", "transfers"),
      wallet("/my-listings", "listings"),
      wallet("/settings", "profile"),
      wallet("/settings/personal-details", "profile"),
      wallet("/settings/login-security", "profile"),
      wallet("/settings/payment-information", "money"),
      wallet("/settings/withdraw-invoices", "money"),
    ];
  },
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
