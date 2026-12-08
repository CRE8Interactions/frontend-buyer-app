/* Client demo: where a game's ticket page lives. Every game gets its own address (/e/<game>-<month>-<day>/<code>/tickets); the code names the snapshot that stands for its venue,
   so a game opens on the map that belongs to its venue: Ridgeline Park (baseball), Meridian Centre (hockey), every other venue is a general-admission page (no map is drawn for a
   venue we hold no seat inventory for, so no game ever shows another venue's map). Pure functions, no imports: the static team and browse data use them too. */
export const GA_CODE = "KpIeUYbz";
export const SEATED_CODE = "W50prW0I";
export const HOCKEY_CODE = "H5nsWeec";
export const SNAPSHOTS = [GA_CODE, SEATED_CODE, HOCKEY_CODE];
export const snapOf = (code?: string) => (code && SNAPSHOTS.includes(code) ? code : SEATED_CODE);

export const demoOn = () => process.env.NEXT_PUBLIC_DEMO === "true";
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const templateCode = (venue: string) => (/ridgeline/i.test(venue) ? SEATED_CODE : /meridian/i.test(venue) ? HOCKEY_CODE : GA_CODE);
export const demoSlug = (title: string, m: number, d: number) => `${slugify(title)}-${m}-${d}`;
export const demoHref = (title: string, venue: string, m: number, d: number) => `/e/${demoSlug(title, m, d)}/${templateCode(venue)}/tickets`;
