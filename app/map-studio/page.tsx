export const metadata = { title: "Map studio | Blocktickets", robots: { index: false, follow: false } };

/* The index of our space: open an event inside it with /map-studio/<event slug>/<short code>. */
export default function MapStudioIndex() {
  const examples = [
    { label: "Season package demo: pick seats for every home game and check out (sample data, nothing is charged)", href: "/map-studio/season" },
    { label: "Niagara IceDogs vs Brantford Bulldogs, the page as it is live", href: "/map-studio/niagara-icedogs-vs-brantford-bulldogs/H5nsWeec" },
    { label: "The same page with the WebGL map player (Meridian Centre)", href: "/map-studio/niagara-icedogs-vs-brantford-bulldogs/H5nsWeec?map=player&venue=meridian-centre" },
    { label: "Aggie Memorial Stadium in the map player, with sample prices (no event attached)", href: "/maps-2d/apps/experience/index.html?venue=aggie-memorial-stadium" },
  ];
  return (
    <main style={{ maxWidth: 640, margin: "64px auto", padding: "0 16px", fontFamily: "var(--font-geist-sans, system-ui)" }}>
      <h1 style={{ fontSize: 24, fontWeight: 600 }}>Map studio</h1>
      <p style={{ opacity: 0.7, margin: "8px 0 24px" }}>A copy of the event ticket page whose interface lives in app/map-studio/ui. Change it here; the live page is not touched.</p>
      <ul style={{ display: "grid", gap: 12, listStyle: "none", padding: 0 }}>
        {examples.map((e) => (<li key={e.href}><a href={e.href} style={{ textDecoration: "underline" }}>{e.label}</a></li>))}
      </ul>
    </main>
  );
}
