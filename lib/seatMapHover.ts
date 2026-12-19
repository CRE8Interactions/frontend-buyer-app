/**
 * Seat hover shading for the SVG map (InteractiveSeatmap). Keep in sync with
 * hoverShade / mixHex in public/maps-2d/apps/experience/runtime/flat-webgl.js.
 */

const HEX6 = /^#[0-9a-f]{6}$/i;

export function mixHex(a: string, b: string, t: number): string {
  return (
    "#" +
    [1, 3, 5]
      .map((n) =>
        Math.round(
          parseInt(a.slice(n, n + 2), 16) +
            (parseInt(b.slice(n, n + 2), 16) -
              parseInt(a.slice(n, n + 2), 16)) *
              t,
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

/** Lighter on dark maps, darker on light maps; extreme greys step the other way. */
export function hoverShade(hex: string, darkMap: boolean): string {
  if (!HEX6.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  const l =
    (0.2126 * ((n >> 16) & 255) +
      0.7152 * ((n >> 8) & 255) +
      0.0722 * (n & 255)) /
    255;
  const up = l < 0.3 ? true : l > 0.75 ? false : darkMap;
  return mixHex(hex, up ? "#ffffff" : "#000000", up ? 0.28 : 0.22);
}

export function isHoverShadeableFill(fill: string | null | undefined): boolean {
  return Boolean(fill && HEX6.test(fill));
}

/** Mirrors mapIsDark() intent in the WebGL player. */
export function seatMapIsDark(): boolean {
  if (typeof document === "undefined") return false;
  if (document.body.classList.contains("bt-map-dark")) return true;
  const nt = document.documentElement.getAttribute("data-nt");
  if (nt === "dark") return true;
  if (nt === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}