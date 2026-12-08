import {sectionLevelsFromSVG} from './svg-levels.js';
import {normalizeMap} from './model.js';
import {prepareSVG,svgFromJSON,presentationFromSVG,readSVGArtwork} from './svg.js'; // 2026-11-29 the same path as published-presentation.js, so svg.js loads once
import {visualRevisionKey} from './visual-cache.js';
import {readPublishedPresentation} from './published-presentation.js';
// At most two imported revisions; never share mutable inventory or scene objects.
const revisions=[];
async function normalize(text) {
  if(typeof Worker==='undefined')return normalizeMap(JSON.parse(text));
  return new Promise((resolve,reject)=>{
    let worker;
    try { worker=new Worker(new URL('./map-data-worker.js',import.meta.url),{type:'module'}); }
    catch { resolve(normalizeMap(JSON.parse(text)));return; }
    worker.onmessage=({data})=>{worker.terminate();data.error?reject(Error(data.error)):resolve(data.map);};
    worker.onerror=()=>{worker.terminate();reject(Error('Could not read map data.'));};
    worker.postMessage(text);
  });
}
export async function prepareMapRevision(json,svg,{seatSource='auto'}={}) {
  if(!['auto','svg','json'].includes(seatSource))throw Error('svgSeatSource must be auto, svg or json.');
  if(seatSource==='svg'&&!svg)throw Error('svgSeatSource: svg requires SVG artwork with seat shapes.');
  let cached=revisions.find(entry=>entry.json===json&&entry.svg===svg&&entry.seatSource===seatSource);
  if(!cached){
    const map=await normalize(json);let published=null;
    try{if(seatSource==='auto')published=await readPublishedPresentation(map,svg);}catch{/* Invalid derived data uses the legacy import path. */}
    // a baked venue (bake-art.mjs) has no SVG: the presentation and the few things the SVG settled in the map come from the bake, and the root is an empty svg
    const bake=window.maps2d?.venue?.artBaked;let info,presentation;
    if(bake){info={root:readSVGArtwork('<svg xmlns="http://www.w3.org/2000/svg"/>'),uuidMatches:0,classMatches:0};for(const [k,v] of Object.entries(bake.rootAttrs||{}))if(k!=='xmlns'&&k!=='style')info.root.setAttribute(k,v);
     for(const [id,da,accessible] of bake.seatFlags||[])Object.assign(map.seatById.get(id),{da,accessible});for(const [id,width] of bake.sectionStrokes||[])map.sectionById.get(id).boundaryStroke={width};
     presentation=structuredClone({...bake.presentation,sectionLevels:bake.sectionLevels});}
    else{info=published?.info||prepareSVG(svg||svgFromJSON(map),map,{seatSource:!svg&&seatSource==='auto'?'json':seatSource});
     presentation={...(published?.presentation||presentationFromSVG(info.root)),sectionLevels:sectionLevelsFromSVG(info.root)};}
    // a level the map itself names (read from the SVG's level groups at import) fills in wherever the artwork gave none
    for(const s of map.sections)if(s.level)(presentation.sectionLevels||={})[s.id]=String(s.level);
    cached={json,svg,seatSource,map,info,presentation,preparationSource:bake?'baked':published?'published':'runtime-svg',visualRevision:visualRevisionKey(json,svg)+'-'+seatSource};revisions.push(cached);if(revisions.length>2)revisions.shift();
  }
  return {map:structuredClone(cached.map),info:{...cached.info,root:cached.info.root.cloneNode(true)},presentation:structuredClone(cached.presentation),preparationSource:cached.preparationSource,visualRevision:cached.visualRevision};
}
