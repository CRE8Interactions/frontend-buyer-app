import type { ReactNode } from "react";
import { preload } from "react-dom";

/* The /concept loader lives here, not in the page, so it is the first thing in the HTML: a plain cover (theme
   colour, inline CSS) with only the Lottie on it. A plain script starts the Lottie as soon as the animation
   file and the "light" player (from /public, no bundler) arrive, without waiting for hydration. The page's
   <Intro /> decides when to fade the cover out (hero video really playing + the animation has played a beat);
   a timer here is the safety net if scripts never run. The animation host is dangerouslySetInnerHTML so React
   treats what the script draws in it as opaque and never prunes it during hydration. */
const CSS = `
#n-intro{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:#fff;transition:opacity .6s cubic-bezier(.22,1,.36,1),visibility 0s linear .6s}
@media(prefers-color-scheme:dark){:root:not([data-nt="light"]) #n-intro{background:#0B0B0C}}
:root[data-nt="dark"] #n-intro{background:#0B0B0C}
#n-intro[data-s="out"]{opacity:0;visibility:hidden;pointer-events:none}
/* if no script ever runs (blocked, crashed, a bad connection) the cover still lifts by itself: a plain black screen must never be the whole page */
@keyframes n-intro-fail{to{opacity:0;visibility:hidden}}
#n-intro[data-s="on"]{animation:n-intro-fail .6s cubic-bezier(.22,1,.36,1) 18s forwards;touch-action:none}
#n-intro[data-s="off"]{display:none}
#n-intro .n-intro-anim{width:150px;height:187px;max-width:40vw}
@media(prefers-reduced-motion:reduce){#n-intro{transition:opacity .2s}}`;

const BOOT = `(function(){
try{var t=localStorage.getItem('concept-theme');if(t==='light'||t==='dark')document.documentElement.dataset.nt=t}catch(e){}
if(!document.getElementById('n-intro'))return;
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var data=null,lib=null,drawn=null;
function cur(){return document.getElementById('n-intro')}
/* the cover is looked up every time: if the page rebuilds it after hydration, the animation is drawn again on the new one */
function go(){
  var el=cur();if(!el||!data||!lib)return;
  var box=el.querySelector('.n-intro-anim');if(!box)return;
  if(box.childElementCount&&drawn===box)return;
  box.innerHTML='';
  var a=lib.loadAnimation({container:box,renderer:'svg',loop:!reduce,autoplay:!reduce,animationData:data,rendererSettings:{preserveAspectRatio:'xMidYMid meet'}});
  if(reduce)a.goToAndStop(279,true);
  drawn=box;window.__ntShown=window.__ntShown||performance.now();el.dataset.lottie='1';
}
window.__ntGo=go;
setTimeout(function(){var el=cur();if(el&&el.dataset.s==='on')el.dataset.s='out'},17000);
var n=0,iv=setInterval(function(){go();if(++n>40)clearInterval(iv)},150);
fetch('/animations/blocktickets-loader.json').then(function(r){return r.json()}).then(function(d){data=d;go()}).catch(function(){});
var s=document.createElement('script');s.src='/vendor/lottie_light.min.js';s.async=true;s.onload=function(){lib=window.lottie;go()};document.head.appendChild(s);
})();`;

export default function ConceptLayout({ children }: { children: ReactNode }) {
  preload("/animations/blocktickets-loader.json", { as: "fetch", crossOrigin: "anonymous" });
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div id="n-intro" data-s="on" suppressHydrationWarning role="img" aria-label="Loading blocktickets">
        <div className="n-intro-anim" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: "" }} />
      </div>
      <script dangerouslySetInnerHTML={{ __html: BOOT }} />
      {children}
    </>
  );
}
