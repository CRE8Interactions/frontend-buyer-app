"use client";

import { useSyncExternalStore } from "react";

const CODE = "try{var t=localStorage.getItem('concept-theme');if(t==='light'||t==='dark')document.documentElement.dataset.nt=t}catch(e){}";
const noop = () => () => {};

/* Puts the visitor's light/dark choice on <html> before first paint. It only matters on a full page load (<html> keeps the attribute across client navigations),
   so the script is rendered for the server HTML and the hydration that matches it, then dropped. Rendering a <script> on a later client navigation is what React warns about. */
export default function ThemeScript() {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  return mounted ? null : <script dangerouslySetInnerHTML={{ __html: CODE }} />;
}
