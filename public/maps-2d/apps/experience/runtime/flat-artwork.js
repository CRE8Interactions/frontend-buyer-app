import {sectionStateColors} from './section-availability.js';
import {rewriteSVGReferences} from './svg-references.js';
let generateBenchRuns=null; // ga-bench-runs.js (and the 200 KB polygon clipper it needs) loads only when standing-area benches are drawn from the SVG: never for a baked venue
import {cameraEase} from './camera-motion.js';
import * as THREE from 'three';
import {SVGLoader} from './vendor/SVGLoader.js';
import {darkOf} from './art-labels.js';

const NS='http://www.w3.org/2000/svg';

// Immutable authored artwork stays vector while seats remain one WebGL
// instanced layer. Removing every seat node keeps this overlay inexpensive.
/* baked: the artwork already tessellated offline (scripts/maps/bake-art.mjs, venue-art.json + .bin). With it there is no SVG to read: root is an empty svg and
    the cover and artwork meshes are rebuilt from the stored arrays. Positions are in the map's own units, colours 8-bit sRGB (see snapshot() below). */
export async function createFlatArtwork({root,map,presentation,scene,scale,cx,cy,seatWidth,invalidate,cacheRevision='map',baked=null}){
 if(!root)return null;
 const source=root.cloneNode(true),loader=new SVGLoader(),seatShapes=new Map();
 // Limit decorative filters on mobile, but retain authored inner shadows and
 // playing-surface filters: these define the field and seating artwork.
 // The dark theme's filter on the artwork is invert(1) hue-rotate(180deg) saturate(1.15): each colour c becomes M(1-c), M being the hue turn followed by the saturation.
 // beforeDarkFilter gives the colour that comes out as c: 1 - inverse(M) c, kept within range.
 const beforeDarkFilter=(()=>{const H=[[-.574,1.43,.144],[.426,.43,.144],[.426,1.43,-.856]],k=1.15,S=[[.213+.787*k,.715-.715*k,.072-.072*k],[.213-.213*k,.715+.285*k,.072-.072*k],[.213-.213*k,.715-.715*k,.072+.928*k]],
   M=S.map(r=>[0,1,2].map(c=>r[0]*H[0][c]+r[1]*H[1][c]+r[2]*H[2][c])),[a,b,c]=M[0],[d,e,f]=M[1],[g,h,i]=M[2],det=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g),
   inv=[[(e*i-f*h)/det,(c*h-b*i)/det,(b*f-c*e)/det],[(f*g-d*i)/det,(a*i-c*g)/det,(c*d-a*f)/det],[(d*h-e*g)/det,(b*g-a*h)/det,(a*e-b*d)/det]];
  return hex=>{const v=hex.length===4?[1,2,3].map(n=>parseInt(hex[n]+hex[n],16)/255):[1,3,5].map(n=>parseInt(hex.slice(n,n+2),16)/255);return '#'+inv.map(r=>Math.round(Math.max(0,Math.min(1,1-(r[0]*v[0]+r[1]*v[1]+r[2]*v[2])))*255).toString(16).padStart(2,'0')).join('');};})();
 const mobileFilterFallback=matchMedia('(max-width: 760px), (pointer: coarse)').matches;
 if(mobileFilterFallback){
  const retained=new Set(),innerShadows=new Set([...source.querySelectorAll('filter')].filter(filter=>[...filter.querySelectorAll('feComposite')].some(node=>node.getAttribute('operator')==='arithmetic'&&Number(node.getAttribute('k2'))===-1&&Number(node.getAttribute('k3'))===1)).map(filter=>filter.id));
  for(const el of source.querySelectorAll('[filter]')){
   let field=false;for(let parent=el;parent&&parent!==source;parent=parent.parentElement)if((parent.getAttribute('class')||'').split(/\s+/).some(name=>name.startsWith('surface_type_')||name==='surface_player')||parent.id==='surface_player'){field=true;break;}
   const id=el.getAttribute('filter').match(/^url\(\s*['"]?#([^\s)'" ]+)['"]?\s*\)$/)?.[1];
   if(id&&(field||innerShadows.has(id)))retained.add(id);else el.removeAttribute('filter');
  }
  for(const el of source.querySelectorAll('filter'))if(!retained.has(el.id))el.remove();
 }
 const alignment=presentation.coordinateAlignment||{a:1,b:0,c:0,d:1,e:0,f:0},alignmentTransform=`matrix(${alignment.a} ${alignment.b} ${alignment.c} ${alignment.d} ${alignment.e} ${alignment.f})`;
 for(const el of source.querySelectorAll('[data-seat-id]')){
  const w=Number(el.getAttribute('width')),h=Number(el.getAttribute('height')),rx=Number(el.getAttribute('rx')||el.getAttribute('ry')||0),ry=Number(el.getAttribute('ry')||el.getAttribute('rx')||0);
  seatShapes.set(el.dataset.seatId,w&&h?[Math.min(.5,rx/w),Math.min(.5,ry/h)]:[.5,.5]);el.remove();
 }
 const identifiers=source.cloneNode(true);
 for(const el of [...identifiers.querySelectorAll('*')].reverse())if(el.localName!=='defs'&&!el.closest('defs')&&!el.closest('[data-flat-identifier]')&&!el.querySelector('[data-flat-identifier]'))el.remove();
 for(const el of source.querySelectorAll('[data-flat-identifier]'))el.remove();
 let defs=source.querySelector(':scope>defs');if(!defs){defs=document.createElementNS(NS,'defs');source.prepend(defs);}
 let benchCount=0;
 const benchGroups=map.raw?.version===3?map.sections.filter(s=>s.ga&&s.gaConfig?.benches).map(s=>({...(presentation.gaBenches||[]).find(g=>g.sectionNumber===s.number),sectionNumber:s.number})):presentation.gaBenches||[];
 if(!baked&&benchGroups.length)generateBenchRuns||=(await import('./ga-bench-runs.js')).generateBenchRuns;
 for(const entry of baked?[]:benchGroups){
  const section=map.sections.find(s=>s.ga&&s.number===entry.sectionNumber);if(!section?.path||section.killed)continue;
  const parsed=loader.parse(`<svg xmlns="${NS}"><path d="${section.path}" transform="${alignmentTransform}"/></svg>`).paths,points=parsed.flatMap(p=>p.subPaths.flatMap(s=>s.getPoints(40)));if(!points.length)continue;
  const box=new THREE.Box2().setFromPoints(points),center=box.getCenter(new THREE.Vector2()),clip=document.createElementNS(NS,'clipPath');clip.id='flat-ga-bench-'+benchCount;const boundary=document.createElementNS(NS,'path');boundary.setAttribute('d',section.path);boundary.setAttribute('transform',alignmentTransform);clip.append(boundary);defs.append(clip);
  const g=document.createElementNS(NS,'g');g.setAttribute('clip-path',`url(#${clip.id})`);
  if(entry.authored&&section.gaConfig?.benchSource==='svg'){for(const item of entry.paths||[]){const p=document.createElementNS(NS,'path');p.setAttribute('d',item.d);if(item.transform)p.setAttribute('transform',item.transform);p.setAttribute('fill','none');p.setAttribute('stroke','#fff');p.setAttribute('stroke-opacity','.24');p.setAttribute('stroke-width','2');g.append(p);}}
  else{const polygons=parsed.flatMap(p=>SVGLoader.createShapes(p).map(shape=>{const e=shape.extractPoints(40);return {outer:e.shape.map(p=>[p.x,p.y]),holes:e.holes.map(h=>h.map(p=>[p.x,p.y]))};})),fallback=box.max.x-box.min.x>=box.max.y-box.min.y?[[box.min.x,box.min.y],[box.max.x,box.min.y]]:[[box.min.x,box.min.y],[box.min.x,box.max.y]],reference=presentation.authoredDecks?.[section.number]?.line||presentation.playingSurface?.ring||fallback;for(const run of (section.gaConfig?.benchRows?.map(row=>row.points.map(p=>[p.x,p.y]))||generateBenchRuns(polygons,reference,seatWidth,[center.x,center.y],{...section.gaConfig,rowShape:section.gaConfig?.rowShape||'blend'}))){const p=document.createElementNS(NS,'path');p.setAttribute('d','M'+run.map(p=>p.join(',')).join('L'));p.setAttribute('fill','none');p.setAttribute('stroke','#fff');p.setAttribute('stroke-opacity','.24');p.setAttribute('stroke-width',String(seatWidth*.45));g.append(p);}}
  source.append(g);
  const original=[...root.querySelectorAll('[data-section-id]')].find(e=>e.dataset.sectionId===section.id&&!e.hasAttribute('data-seat-id'))?.querySelector('g.identifier');
  if(original){let copy=original.cloneNode(true);copy.querySelector('path')?.remove();let parent=original.parentElement;while(parent&&parent!==root){const wrapper=parent.cloneNode(false);wrapper.removeAttribute('id');wrapper.append(copy);copy=wrapper;parent=parent.parentElement;}source.append(copy);}
  benchCount++;
 }

 // Legacy SVGs can leave row lettering outside their section groups.
 // Blank the exact section footprint after all static artwork is assembled.
 for(const section of baked?[]:map.sections){
  if((!section.killed&&!section.convertedGA)||!section.path)continue;
  const blank=document.createElementNS(NS,'path');blank.setAttribute('d',section.path);blank.setAttribute('transform',alignmentTransform);blank.setAttribute('fill',section.killed?'#e2e8f0':'#2563eb');blank.setAttribute('stroke','none');blank.dataset.killedSection=section.id;source.append(blank);
 }

 // Namespace definitions so the hidden SVG fallback cannot capture references.
 const prefix='flat-vector-'+String(cacheRevision).replace(/[^a-z0-9_-]/gi,'')+'-',ids=new Map();
 for(const el of source.querySelectorAll('[id]')){const old=el.id,next=prefix+old;ids.set(old,next);el.id=next;}
 for(const el of source.querySelectorAll('*'))for(const attr of [...el.attributes]){const value=rewriteSVGReferences(attr.value,ids,{href:attr.name==='href'||attr.name==='xlink:href'});if(value!==attr.value)el.setAttribute(attr.name,value);}
 for(const style of source.querySelectorAll('style'))style.textContent=rewriteSVGReferences(style.textContent,ids,{selectors:true});
 source.classList.remove('admin-svg');source.classList.add('flat-vector-artwork');source.removeAttribute('width');source.removeAttribute('height');source.setAttribute('preserveAspectRatio','none');source.setAttribute('aria-hidden','true');source.style.display='none';

 // Section identifiers stay batched WebGL geometry so their overview fade and
 // selected-section treatment remain unchanged.
 // Availability tints fill vertices only; authored strokes retain their original colors.
 const positions=[],colors=[],coverRanges=new Map(),gaRanges=new Map() /* standing areas: drawn as covers but not tagged as one; kept only so hover can reach them */,coveredSectionIds=new Set();let z=0,hoverId=null,hoverDark=false,hoverRaf=0;const hoverAmt=new Map();
 const hv=new THREE.Color(),WHITE=new THREE.Color(1,1,1),BLACK=new THREE.Color(0,0,0);
 function append(geometry,fill,sectionId,gaId){const start=colors.length,g=geometry.index?geometry.toNonIndexed():geometry,attr=g.getAttribute('position'),c=new THREE.Color(fill);for(let i=0;i<attr.count;i++){positions.push((attr.getX(i)-cx)*scale,.05+z,(attr.getY(i)-cy)*scale);colors.push(c.r,c.g,c.b);}if(sectionId){if(!coverRanges.has(sectionId))coverRanges.set(sectionId,[]);coverRanges.get(sectionId).push([start,colors.length]);}else if(gaId){if(!gaRanges.has(gaId))gaRanges.set(gaId,[]);gaRanges.get(gaId).push([start,colors.length]);}if(g!==geometry)g.dispose();geometry.dispose();}
 for(const path of loader.parse(new XMLSerializer().serializeToString(identifiers)).paths){const s=path.userData.style;if(s.visibility==='hidden'||s.display==='none')continue;const coveredId=path.userData.node?.getAttribute('data-admin-section-cover');if(coveredId&&s.fill&&s.fill!=='none'&&(s.opacity??1)>=1&&s.fillOpacity>=1)coveredSectionIds.add(coveredId);z+=.000001;if(s.fill&&s.fill!=='none')for(const shape of SVGLoader.createShapes(path))append(new THREE.ShapeGeometry(shape,12),s.fill,coveredId,coveredId?null:path.userData.node?.getAttribute('data-section-boundary')||path.userData.node?.closest?.('[data-section-id]')?.getAttribute('data-section-id'));if(s.stroke&&s.stroke!=='none')for(const sub of path.subPaths){const geometry=SVGLoader.pointsToStroke(sub.getPoints(24),s);if(geometry)append(geometry,s.stroke);}}
 if(baked?.covers){const c=baked.covers,col=new THREE.Color();for(let i=0;i<c.n;i++){positions.push((c.pos[2*i]-cx)*scale,.05,(c.pos[2*i+1]-cy)*scale);col.setRGB(c.col[3*i]/255,c.col[3*i+1]/255,c.col[3*i+2]/255).convertSRGBToLinear();colors.push(col.r,col.g,col.b);}
  for(const [id,r] of c.ranges)coverRanges.set(id,r.map(x=>[x[0],x[1]]));for(const [id,r] of c.ga)gaRanges.set(id,r.map(x=>[x[0],x[1]]));for(const id of c.covered)coveredSectionIds.add(id);}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 const covers=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,side:THREE.DoubleSide,forceSinglePass:true,depthTest:false,depthWrite:false,toneMapped:false}));covers.renderOrder=5;scene.add(covers);
 /* Everything else the SVG drew (building base, section plates, the playing surface with its markings, the logo, standing areas) is tessellated once into one more WebGL
    mesh, drawn first, and the SVG is no longer shown: the whole map is one renderer. It is baked by bakeStatic() once the artwork's words have been taken out (art-labels.js).
    Light is the artwork as authored. Dark is what the old CSS filter (map-dark.css) made of each colour; the playing surface stays as authored. */
 let stat=null,darkNow=false;const statGA=new Map(),statSurface=[],CURVE=8; // statSurface: the runs of vertices that belong to the playing surface (the 3D view's minimap paints them) // curve detail of the baked art: 8 stays smooth at full zoom and bakes in about 0.6 s here (24 took 2.9 s)

 const SCHEMATIC_DARK={'schematic-ground':'#d8d8da','schematic-bay':'#e3e3e5','schematic-room':'#e3e3e5'}; // the light value that the dark filter turned into the wanted dark grey (was in map-dark.css)
 const DARK_AS={'#2563eb':'#3f3f46','#f9fafa':'#27272a','#373d47':'#323236','#fcfcfd':'#e4e4e7','#e6e8ec':'#363639'}; // dark map, set directly in the site's neutral greys: the building's floor, a dark name plate (press box) and the light words on it
 const darkColor=(c,node,stroke)=>{if(node?.closest?.('[class*="surface_type_"]'))return c;const own=[...node?.classList||[]].find(n=>SCHEMATIC_DARK[n]),hex='#'+c.getHexString();return new THREE.Color(own?darkOf(SCHEMATIC_DARK[own]):stroke&&hex==='#ffffff'?'#3f3f46':DARK_AS[hex]||darkOf(hex));}; // a white outline would turn black: a grey a step lighter than the floor instead
 const surfaceColors=dark=>{for(const g of source.querySelectorAll('[class*="surface_type_"]'))for(const el of [g,...g.querySelectorAll('*')]){if(el.closest('mask,clipPath'))continue;for(const a of ['fill','stroke']){const key=a==='fill'?'btFill':'btStroke';if(el.dataset[key]===undefined){const now=el.getAttribute(a);if(!now||!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(now))continue;el.dataset[key]=now;}el.setAttribute(a,dark?beforeDarkFilter(el.dataset[key]):el.dataset[key]);}}};
 // standing areas: their colour by availability (gaFill, set by paintGA) and the hover step, written straight into the baked colours
 const paintStaticGA=()=>{if(!stat||!statGA.size)return;const arr=stat.attr.array,base=darkNow?stat.dark:stat.light;for(const [id,ranges] of statGA){const lift=hoverAmt.get(id)?.v||0,own=gaFill[id]?new THREE.Color(gaFill[id]):null;for(const [a,b] of ranges)for(let i=a;i<b;i++){let r=own?own.r:base[i*4],g=own?own.g:base[i*4+1],bl=own?own.b:base[i*4+2];if(lift){hv.setRGB(r,g,bl).convertLinearToSRGB().lerp(hoverDark?WHITE:BLACK,(hoverDark?.14:.16)*lift).convertSRGBToLinear();r=hv.r;g=hv.g;bl=hv.b;}arr[i*4]=r;arr[i*4+1]=g;arr[i*4+2]=bl;}}stat.attr.needsUpdate=true;invalidate();};
 // On a schematic map a standing (GA) area is a plain tile, not a cover, and carries no data-section-boundary: its tile is found by its section group instead, so
 // paintGA can colour it by availability like any other GA area (without this it stayed the baked grey whatever the inventory said).
 const schematicGA=node=>{if(!node?.classList?.contains('schematic-tile'))return null;const id=node.closest?.('[data-section-id]')?.getAttribute('data-section-id');return id&&!coverRanges.has(id)?id:null;};
 const bakeStatic=dark=>{if(stat)return;surfaceColors(false); // the surface's own colours back to as authored, then read them
  darkNow=!!dark;const clone=source.cloneNode(true);for(const el of clone.querySelectorAll('defs,mask,clipPath,style,.row-lettering'))el.remove();clone.removeAttribute('style');
  const pos=[],lightCols=[],darkCols=[];
  if(baked?.stat){const b=baked.stat,col=new THREE.Color();for(let i=0;i<b.n;i++){pos.push((b.pos[2*i]-cx)*scale,.01,(b.pos[2*i+1]-cy)*scale);for(const [from,to] of [[b.light,lightCols],[b.dark,darkCols]]){col.setRGB(from[4*i]/255,from[4*i+1]/255,from[4*i+2]/255).convertSRGBToLinear();to.push(col.r,col.g,col.b,from[4*i+3]/255);}}for(const [id,r] of b.ga)statGA.set(id,r.map(x=>[x[0],x[1]]));}
  else{const add=(geo,fill,alpha,node,gaId,stroke)=>{const g=geo.index?geo.toNonIndexed():geo,a=g.getAttribute('position'),start=pos.length/3,c=new THREE.Color(fill),d=darkColor(c,node,stroke);for(let i=0;i<a.count;i++){pos.push((a.getX(i)-cx)*scale,.01,(a.getY(i)-cy)*scale);lightCols.push(c.r,c.g,c.b,alpha);darkCols.push(d.r,d.g,d.b,alpha);}if(gaId){if(!statGA.has(gaId))statGA.set(gaId,[]);statGA.get(gaId).push([start,pos.length/3]);}if(node?.closest?.('[class*="surface_type_"]')){const last=statSurface[statSurface.length-1];if(last&&last[1]===start)last[1]=pos.length/3;else statSurface.push([start,pos.length/3]);}if(g!==geo)g.dispose();geo.dispose();};
  for(const path of loader.parse(new XMLSerializer().serializeToString(clone)).paths){const s=path.userData.style,node=path.userData.node;if(s.visibility==='hidden'||s.display==='none')continue;const op=s.opacity??1;
   if(s.fill&&s.fill!=='none')for(const shape of SVGLoader.createShapes(path))add(new THREE.ShapeGeometry(shape,CURVE),s.fill,(s.fillOpacity??1)*op,node,node?.getAttribute?.('data-section-boundary')||schematicGA(node));
   if(s.stroke&&s.stroke!=='none')for(const sub of path.subPaths){const geo=SVGLoader.pointsToStroke(sub.getPoints(CURVE),s);if(geo)add(geo,s.stroke,(s.strokeOpacity??1)*op,node,null,true);}}
  }
  const geo=new THREE.BufferGeometry(),attr=new THREE.Float32BufferAttribute(darkNow?darkCols:lightCols,4);geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',attr);
  const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,side:THREE.DoubleSide,depthTest:false,depthWrite:false,toneMapped:false}));mesh.renderOrder=-10;mesh.frustumCulled=false;mesh.visible=source.style.display!=='none';scene.add(mesh);
  stat={mesh,attr,light:Float32Array.from(lightCols),dark:Float32Array.from(darkCols)};paintStaticGA();};
 let authored=null,lastStates=null,stateTints=null,sectionTints={},gaFill={}; /* gaFill: a GA area's colour by its availability (paintGA) */
 let identifierOpacity=1,identifierTarget=1,identifierFrom=1,identifierStarted=performance.now();
 return {
  seatShapes,benchCount,element:source,coveredSectionIds,
  // Theme hook: remap the authored cover colours (linear r,g,b in, [r,g,b] out) and re-apply availability tints on top.
  recolor(remap,tints=null){stateTints=tints;authored||=colors.slice();for(let i=0;i<authored.length;i+=3){const c=remap?remap(authored[i],authored[i+1],authored[i+2]):[authored[i],authored[i+1],authored[i+2]];colors[i]=c[0];colors[i+1]=c[1];colors[i+2]=c[2];}const attr=geometry.getAttribute('color');attr.array.set(colors);attr.needsUpdate=true;for(const ranges of [...coverRanges.values(),...gaRanges.values()])ranges.state=undefined;if(lastStates)this.setAvailability(lastStates);invalidate();},
  setSectionTints(tints,dark=false){sectionTints=tints||{};
   // standing areas are drawn in the artwork itself, not as covers: their tile takes the shade directly (in dark, the colour the dark filter turns into that shade)
   for(const tile of source.querySelectorAll('[data-section-id] .schematic-tile')){const id=tile.closest('[data-section-id]').dataset.sectionId;if(coverRanges.has(id))continue;const own=sectionTints[id];if(own)tile.style.fill=dark?beforeDarkFilter(own):own;else tile.style.removeProperty('fill');}
   for(const ranges of coverRanges.values())ranges.state=undefined;if(lastStates)this.setAvailability(lastStates);else this.setAvailability({});},
  /** 2026-11-28 general-admission areas take the same colours as the reserved sections: on sale (open, few left, behind a code) the section colour, nothing to sell the
      grey. They are drawn as plain SVG paths (no cover), so the fill is set on the path; the dark map's layer is colour-inverted, so the colour is given before that filter. */
  paintGA(states,dark,ids,onSale,off){gaFill={};for(const id of ids){const st=states?.[id]?.state||'unavailable';gaFill[id]=st==='available'||st==='nearly-sold-out'||st==='locked'?onSale:off;const r=gaRanges.get(id);if(r)r.state=undefined;}
   this.setAvailability(lastStates||{});},
  /** does this section have a cover the availability greys (else its colour comes from the artwork itself) */
  hasCover(id){return coverRanges.has(id);},
  /** hover: the section's own colour a step lighter on a dark map, a step darker on a light one */
  /* hover fades in (140ms) and out (220ms) with an ease-out, so moving across sections reads as one soft wave, not a flicker */
  setHover(id,dark){id=id&&(coverRanges.has(id)||gaRanges.has(id)||statGA.has(id))?id:null;hoverDark=!!dark;if(id===hoverId)return;const now=performance.now(),to=(k,v,dur)=>{const a=hoverAmt.get(k);hoverAmt.set(k,{from:a?.v||0,v:a?.v||0,to:v,t0:now,dur});};if(hoverId)to(hoverId,0,220);if(id)to(id,1,140);hoverId=id;if(!hoverRaf){const self=this,tick=()=>{const t=performance.now();let more=false;for(const [k,a] of hoverAmt){const q=Math.min(1,(t-a.t0)/a.dur),e=1-Math.pow(1-q,3);a.v=a.from+(a.to-a.from)*e;if(q<1)more=true;else if(!a.to)a.v=0;}self.setAvailability(lastStates||{});for(const [k,a] of hoverAmt)if(!a.v&&!a.to)hoverAmt.delete(k);hoverRaf=more?requestAnimationFrame(tick):0;};hoverRaf=requestAnimationFrame(tick);}},
  setAvailability(states){lastStates=states;
   const attr=geometry.getAttribute('color');let changed=false;
   for(const [id,ranges] of coverRanges){const state=states[id]?.state||'available',own=state==='available'||state==='nearly-sold-out'?sectionTints[id]||'':'',lift=hoverAmt.get(id)?.v||0,mark=state+own+(lift?'|'+lift.toFixed(3)+hoverDark:'');if(ranges.state===mark)continue;ranges.state=mark;const tintColor=stateTints?.[state]||sectionStateColors[state]||own,tint=tintColor?new THREE.Color(tintColor):null,base=own?new THREE.Color(own):null; /* own: this section's price shade, used while it has seats to sell */
    for(const [start,end] of ranges){
     // Mix the authored fill with 25% white in display color space, preserving its hue.
     const fill=state==='nearly-sold-out'?(base?base.clone():new THREE.Color(colors[start],colors[start+1],colors[start+2])).convertLinearToSRGB().lerp(new THREE.Color(1,1,1),.25).convertSRGBToLinear():tint;
     for(let i=start;i<end;i+=3){let r=fill?fill.r:colors[i],g=fill?fill.g:colors[i+1],b=fill?fill.b:colors[i+2];if(lift){hv.setRGB(r,g,b).convertLinearToSRGB().lerp(hoverDark?WHITE:BLACK,(hoverDark?.14:.16)*lift).convertSRGBToLinear();r=hv.r;g=hv.g;b=hv.b;}attr.array[i]=r;attr.array[i+1]=g;attr.array[i+2]=b;}
    }changed=true;
   }
   /* standing areas: only the hover step on their own drawn colour */
   for(const [id,ranges] of gaRanges){const lift=hoverAmt.get(id)?.v||0,fillHex=gaFill[id],mark=(fillHex||'')+(lift?lift.toFixed(3)+hoverDark:'');if(ranges.state===mark)continue;ranges.state=mark;const own=fillHex?new THREE.Color(fillHex):null;for(const [start,end] of ranges)for(let i=start;i<end;i+=3){let r=own?own.r:colors[i],g=own?own.g:colors[i+1],b=own?own.b:colors[i+2];if(lift){hv.setRGB(r,g,b).convertLinearToSRGB().lerp(hoverDark?WHITE:BLACK,(hoverDark?.14:.16)*lift).convertSRGBToLinear();r=hv.r;g=hv.g;b=hv.b;}attr.array[i]=r;attr.array[i+1]=g;attr.array[i+2]=b;}changed=true;}
   if(changed){attr.needsUpdate=true;invalidate();}
   paintStaticGA();
  },
  // Dark theme. The whole artwork layer is colour-inverted by one CSS filter (map-dark.css). The playing surface must come out as it was drawn (white ice, true logo
  // colours), so in dark its fills and strokes are replaced by the colours that filter turns back into the originals. Light puts the originals back.
  themeSurface(dark){darkNow=!!dark;if(!stat){surfaceColors(dark);return;}stat.attr.array.set(dark?stat.dark:stat.light);stat.attr.needsUpdate=true;paintStaticGA();invalidate();},
  bakeStatic,staticDrawn:()=>!!stat,
  /** what bake-art.mjs stores: both meshes as plain arrays (map units, 8-bit sRGB), after bakeStatic(); createFlatArtwork({baked}) rebuilds them with no SVG */
  snapshot(){if(!stat)throw Error('bakeStatic first');const u8=v=>Math.round(Math.max(0,Math.min(1,v))*255),c=new THREE.Color(),sp=stat.mesh.geometry.getAttribute('position'),n=sp.count,spos=new Float32Array(n*2),L=new Uint8Array(n*4),D=new Uint8Array(n*4);
   for(let i=0;i<n;i++){spos[2*i]=sp.getX(i)/scale+cx;spos[2*i+1]=sp.getZ(i)/scale+cy;for(const [from,to] of [[stat.light,L],[stat.dark,D]]){c.setRGB(from[4*i],from[4*i+1],from[4*i+2]).convertLinearToSRGB();to[4*i]=u8(c.r);to[4*i+1]=u8(c.g);to[4*i+2]=u8(c.b);to[4*i+3]=u8(from[4*i+3]);}}
   const base=authored||colors,m=positions.length/3,cpos=new Float32Array(m*2),ccol=new Uint8Array(m*3),ranges=map=>[...map].map(([id,r])=>[id,r.map(x=>[x[0],x[1]])]);
   for(let i=0;i<m;i++){cpos[2*i]=positions[3*i]/scale+cx;cpos[2*i+1]=positions[3*i+2]/scale+cy;c.setRGB(base[3*i],base[3*i+1],base[3*i+2]).convertLinearToSRGB();ccol[3*i]=u8(c.r);ccol[3*i+1]=u8(c.g);ccol[3*i+2]=u8(c.b);}
   return {stat:{n,pos:spos,light:L,dark:D,ga:ranges(statGA),surface:statSurface.map(x=>[x[0],x[1]])},covers:{n:m,pos:cpos,col:ccol,ranges:ranges(coverRanges),ga:ranges(gaRanges),covered:[...coveredSectionIds]}};},
  seatsExposed:()=>identifierOpacity<.01,
  coversSeats:()=>covers.visible&&identifierOpacity>=.999,
  setVisible(value){source.style.display=value?'':'none';if(stat)stat.mesh.visible=!!value;},
  update(box,width,height,detailed,now=performance.now()){const viewBox=box.join(' ');if(source.getAttribute('viewBox')!==viewBox)source.setAttribute('viewBox',viewBox);const desired=detailed?0:1;if(desired!==identifierTarget){identifierTarget=desired;identifierFrom=identifierOpacity;identifierStarted=now;}const progress=Math.min(1,Math.max(0,(now-identifierStarted)/320));identifierOpacity=identifierFrom+(identifierTarget-identifierFrom)*cameraEase(progress);covers.material.opacity=identifierOpacity;covers.visible=identifierOpacity>.001;return progress<1;},
  state:()=>({artwork:true,artworkRenderMode:'svg-vector',artworkTileReady:true,artworkCacheRevision:cacheRevision,artworkCacheHits:0,artworkCacheMisses:0,artworkTexturePixels:0,mobileSvgFiltersDisabled:mobileFilterFallback,gaBenchSections:benchCount,authoredIdentifierVertices:positions.length/3,authoredIdentifiersVisible:covers.visible,authoredIdentifierOpacity:identifierOpacity}),
  destroy(){source.remove();if(stat){scene.remove(stat.mesh);stat.mesh.geometry.dispose();stat.mesh.material.dispose();}scene.remove(covers);covers.geometry.dispose();covers.material.dispose();}
 };
}
