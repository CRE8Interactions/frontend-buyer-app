import {sectionBadgeLabel} from './section-badge-label.js';
import {createArtLabels} from './art-labels.js';
import {createSectionOverlay} from './section-overlay.js';
import {sectionStateLabels} from './section-availability.js';
import {fitSectionLabel,labelRectangleFits} from './section-label-placement.js';
import * as THREE from 'three';
import {SVGLoader} from './vendor/SVGLoader.js';
import {pinchView} from './flat-navigation.js';
import {createFlatArtwork} from './flat-artwork.js';
import {cameraEase} from './camera-motion.js';
import {createAttributeWriter} from './flat-buffer-updates.js';

// Flat and perspective views share one WebGL renderer and the same inventory UUIDs.
// This scene contains only planar display geometry; it never changes venue elevations.
export async function createFlatWebGL({renderer,map,presentation,artwork,artworkCacheKey,viewport,scale,cx,cy,textures,invalidate,onPick,onHover,canInteractSeat,getSeatUnit,onCameraChange,diagnosticsEnabled=false}){
 /* the highlight on a tapped or hovered section: the team colour a host page passed (view2d.theme.accent), else the brand green; picked seats stay green either way */
 const HL=(()=>{const t=window.maps2d?.venue?.view2d?.theme?.accent;return /^#[0-9a-f]{6}$/i.test(t||'')?t.toLowerCase():'#97dd62';})(),HLRGB=[1,3,5].map(i=>parseInt(HL.slice(i,i+2),16)),hla=a=>`rgba(${HLRGB.join(',')},${a})`,HLD='#'+HLRGB.map(x=>Math.round(x*.8).toString(16).padStart(2,'0')).join(''),hlda=a=>`rgba(${HLRGB.map(x=>Math.round(x*.8)).join(',')},${a})`;
 const scene=new THREE.Scene();scene.background=null;
 const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,1000);camera.up.set(0,0,-1);
 const canvas=renderer.domElement,loader=new SVGLoader(),color=new THREE.Color(),attributeWriter=createAttributeWriter(),matrixValues=new Float32Array(16),colorValues=new Float32Array(3);matrixValues[5]=matrixValues[15]=1;
 const seats=map.seats.filter(s=>!map.sectionById.get(s.sectionId)?.killed&&!map.sectionById.get(s.sectionId)?.convertedGA),index=new Map(seats.map((s,i)=>[s.id,i])),isGA=seat=>!!map.sectionById.get(seat.sectionId)?.ga,sections=new Map(),labels=[],ownedTextures=new Set(),labelTextures=new Map(),seatCells=new Map();
 const pops=new Map(),POP_MS=180 /* 2026-11-29 quicker pick: 280 felt slow */,lastFill=[]; // pops: the movement of a seat that has just been picked; lastFill: the colour each seat was last painted, so a change of colour can be eased
 let active=false,disposed=false,view='overview',sectionId=null,hoveredSeat=null,hoveredSection=null,hoverEnabled=true,hoverUnit=new Set();
 let context={workspace:'buyer',scope:'section',selected:new Set(),focused:new Set(),locked:new Set(),disabled:new Set()},groups=[],linkKey='',linkBadges=[],paint=()=> '#2563eb',sectionPaint=()=> '#fff';
 // `theta` turns the view about the map centre. `current` is the visible box in the turned frame (frame = map rotated by -theta), so panning, zooming
// and pinching need no change; only conversions to and from map space use the angle.
/* the room a host page's overlays take at each edge (CSS px): the whole-venue view and the camera on picked seats fit into what is left, so nothing on top touches the map */
let safe={top:0,right:0,bottom:0,left:0,cut:0},lastSeatsView=null,lastTarget=null; // lastTarget: the last place the map was sent to (picked seats or a tapped section), for "back to my seats" // cut: the part of the canvas the page hides (a tall player under a drawer); the map keeps at least 60% of what is left
const bornAt=performance.now();
let theta=0,homeTheta=0,iconTurn=0,surfaceBounds;const spin=(x,z,a)=>{const c=Math.cos(a),n=Math.sin(a);return [x*c-z*n,x*n+z*c];};
let current,home,tween=null,width=1,height=1,frames=0,lastKey='',pendingHover=null,lastFrameAt=0,diagnosticFrameIndex=0,lastDiagnosticContextEvent=null;
 const diagnosticSamples=diagnosticsEnabled?new Array(600):null,diagnosticContext=diagnosticSamples?renderer.getContext():null;
 const onContextLost=()=>{lastDiagnosticContextEvent={type:'lost',at:new Date().toISOString()};},onContextRestored=()=>{lastDiagnosticContextEvent={type:'restored',at:new Date().toISOString()};};
 if(diagnosticSamples){canvas.addEventListener('webglcontextlost',onContextLost);canvas.addEventListener('webglcontextrestored',onContextRestored);}
 let minimapTarget=null,minimapFrame=0;
 // Seat planes stay in world space. GPU clipping handles the viewport without
 // rebuilding and uploading every instance matrix on each camera frame.
 const seatRenderable=Uint8Array.from(seats,s=>isGA(s)?0:1);
 const bounds=new THREE.Box3(),world=(x,y)=>new THREE.Vector3((x-cx)*scale,0,(y-cy)*scale);
 const alignment=presentation.coordinateAlignment||{a:1,b:0,c:0,d:1,e:0,f:0},alignmentTransform=`matrix(${alignment.a} ${alignment.b} ${alignment.c} ${alignment.d} ${alignment.e} ${alignment.f})`;
 const seatSize=Math.max(.01,seats.length?[...seats].sort((a,b)=>a.w-b.w)[Math.floor(seats.length/2)].w*scale:.3),cellSize=seatSize*4;
 let maxHalf=seatSize;
 for(const s of seats){const p=world(s.x,s.y);bounds.expandByPoint(p);if(isGA(s))continue;const key=Math.floor(p.x/cellSize)+','+Math.floor(p.z/cellSize);if(!seatCells.has(key))seatCells.set(key,[]);seatCells.get(key).push(s);maxHalf=Math.max(maxHalf,s.w*scale/2,s.h*scale/2);}
 // Flat transparent planes need one double-sided draw, not separate back/front passes.
 function basic(parameters={}){return new THREE.MeshBasicMaterial({side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false,...parameters});}
 function shapeMesh(path,fill,y=0){
  const group=new THREE.Group();group.userData.labelPolygons=[];for(const parsed of loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${(typeof path==='string'?path:path.d).replaceAll('"','')}" transform="${typeof path==='string'?alignmentTransform:path.transform||''}"/></svg>`).paths)for(const shape of SVGLoader.createShapes(parsed)){
   const contour=shape.extractPoints(8),toPlan=p=>[(p.x-cx)*scale,(p.y-cy)*scale];group.userData.labelPolygons.push({outer:contour.shape.map(toPlan),holes:contour.holes.map(hole=>hole.map(toPlan))});
   const geometry=new THREE.ShapeGeometry(shape,8);geometry.rotateX(Math.PI/2);geometry.scale(scale,1,scale);geometry.translate(-cx*scale,y,-cy*scale);geometry.computeBoundingBox();bounds.union(geometry.boundingBox);group.add(new THREE.Mesh(geometry,basic({color:fill})));
   const points=shape.getPoints(32).map(p=>new THREE.Vector3((p.x-cx)*scale,y+.005,(p.y-cy)*scale));if(points.length)points.push(points[0].clone());
   group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#b5c2d0',toneMapped:false})));
  }scene.add(group);return group;
 }
 if(presentation.wrapperPath)shapeMesh(presentation.wrapperPath,presentation.wrapperColor||'#ffffff',-.03);
 for(const s of map.sections){
  if(s.killed)continue;
  let group=s.path?shapeMesh(s.path,s.ga?'#397ade':'#ffffff'):new THREE.Group();if(!s.path){const box=new THREE.Box3();for(const id of s.seats){const seat=map.seatById.get(id);box.expandByPoint(world(seat.x,seat.y));}if(!box.isEmpty()){box.expandByScalar(seatSize);const size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3()),mesh=new THREE.Mesh(new THREE.PlaneGeometry(size.x,size.z).rotateX(-Math.PI/2),basic({color:'#ffffff'}));mesh.position.copy(center);group.add(mesh);}scene.add(group);}
  const box=new THREE.Box3().setFromObject(group);if(box.isEmpty())continue;sections.set(s.id,{group,box,section:s});group.traverse(o=>{o.userData.sectionId=s.id;});
 }
 const focus=presentation.focus;if(focus&&!artwork){
  const p=world(focus.cx,focus.cy),field=new THREE.Mesh(new THREE.PlaneGeometry(focus.width*scale,focus.height*scale).rotateX(-Math.PI/2),basic({color:textures.field?'#ffffff':presentation.sport==='hockey'?'#f8fcff':'#b9d6b3',map:textures.field||null,transparent:!!textures.field}));field.position.set(p.x,.015,p.z);scene.add(field);
 }
 const baked=window.maps2d?.venue?.artBaked||null,art=await createFlatArtwork({root:artwork,map,presentation,scene,scale,cx,cy,seatWidth:seatSize/scale,invalidate,cacheRevision:artworkCacheKey,viewport,baked});
 // Section blocks. The artwork carries them in one authored blue, which only marks "this is a section": no theme shows it. Both themes remap it
 // to the library's zinc greys, each the mirror of the other. Dark: sections #3f3f46, sold out #33333a, unavailable #2d2d32.
 // Light: sections in the brand navy #051b35 on a near-white building, sold out #dcdce0 and unavailable #e6e6ea in grey.
 // Each theme has its own map palette. (MAP_ALWAYS_DARK=true would draw the dark map in both; the stylesheets would need the same switch.)
 const MAP_ALWAYS_DARK=false,mapIsDark=()=>MAP_ALWAYS_DARK||document.body.classList.contains('bt-map-dark');
 // Words the artwork draws as glyph outlines (view2d.artLabels in venue.json) are drawn here as WebGL text; see art-labels.js
 const artLabelList=window.maps2d?.venue?.view2d?.artLabels,artLabels=art&&artLabelList?.length?createArtLabels({root:art.element,labels:artLabelList,alignment:alignmentTransform,world,scale,scene,invalidate,dark:mapIsDark(),baked:baked?.labels||null}):null;
 art?.bakeStatic(mapIsDark()); // the rest of the artwork becomes one WebGL mesh and the SVG stays out of the page (flat-artwork.js)
 // A schematic venue's kept artwork parts (a logo on the playing surface) arrive already baked to triangles (scripts/maps/bake-decor.mjs, venue-decor.json):
 // one more WebGL mesh over the drawn plan, in the artwork's own colours in both themes (it sits on the playing surface, which is never recoloured). No SVG is read.
 {const decorData=window.maps2d?.venue?.decorMesh;if(decorData?.meshes?.length){const pos=[],col=[],q=decorData.q||10;
  for(const m of decorData.meshes){const bin=atob(m.xy),bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);const pts=new Int16Array(bytes.buffer),c=new THREE.Color(m.color),a=m.alpha??1;for(let i=0;i<pts.length;i+=2){pos.push((pts[i]/q-cx)*scale,.012,(pts[i+1]/q-cy)*scale);col.push(c.r,c.g,c.b,a);}}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,4));
  const decorMesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,side:THREE.DoubleSide,depthTest:false,depthWrite:false,toneMapped:false}));decorMesh.renderOrder=-9;decorMesh.frustumCulled=false;scene.add(decorMesh);
  if(art){const show=art.setVisible.bind(art),gone=art.destroy.bind(art);art.setVisible=v=>{show(v);decorMesh.visible=!!v;};art.destroy=()=>{gone();scene.remove(decorMesh);geo.dispose();decorMesh.material.dispose();};}}}
 // Team colours. A venue can give the map its own colour family in venue.json (view2d.theme); without one it is the Blocktickets navy. "strong" is the colour of a
 // section and of an open seat (in dark, of an open seat only), "soft" the lighter end used for the cheapest price, "line" the lines between sections;
 // in dark, "cover" is a section with a single price and coverStrong / coverSoft the two ends when prices differ. Each is a six-digit hex colour.
 const TEAM=(()=>{const t=window.maps2d?.venue?.view2d?.theme||{},pick=(v,d)=>/^#[0-9a-f]{6}$/i.test(v||'')?v.toLowerCase():d;return {light:{strong:pick(t.light?.strong,'#051b35'),soft:pick(t.light?.soft,'#4a6fa5'),line:pick(t.light?.line,'#4a6690')},dark:{strong:pick(t.dark?.strong,'#fafafa'),soft:pick(t.dark?.soft,'#8ab0e6'),cover:pick(t.dark?.cover,'#3f3f46'),coverStrong:pick(t.dark?.coverStrong,'#6d82a8'),coverSoft:pick(t.dark?.coverSoft,'#35486a')}};})();
 const slates={dark:new THREE.Color(TEAM.dark.cover),light:new THREE.Color(TEAM.light.strong)},gapInk=new THREE.Color('#141416'),gapNavy=new THREE.Color(TEAM.light.line),themeCovers=dark=>{art?.themeSurface?.(dark);const slate=dark?slates.dark:slates.light;art?.recolor((r,g,b)=>b>.45&&b>r*2&&b>g*1.5?[slate.r,slate.g,slate.b]:r>.8&&g>.8&&b>.8?(dark?[gapInk.r,gapInk.g,gapInk.b]:[gapNavy.r,gapNavy.g,gapNavy.b]):[r,g,b],dark?{'sold-out':'#33333a','killed':'#2d2d32','unavailable':'#33333a'}:{'sold-out':'#dcdce0','killed':'#e6e6ea','unavailable':'#dcdce0'});}; // sold-out blocks sit a step back from the rest, in the same grey
 themeCovers(mapIsDark());
 // the vector artwork and the outline overlay are SVG, drawn in the turned frame: their content turns inside a group about the map centre
 const turnGroups=[];let turnedAs='';
 if(art?.element&&!art.staticDrawn()){const g=document.createElementNS('http://www.w3.org/2000/svg','g');for(const node of [...art.element.childNodes])if(!(node.nodeType===1&&(node.localName==='defs'||node.localName==='style')))g.append(node);art.element.append(g);turnGroups.push(g);canvas.parentElement.prepend(art.element);}
 if(art)for(const object of scene.children)if(object.isGroup)object.visible=false;
 // The section highlight (selected and hover outlines, the wash over the rest) is drawn in the WebGL scene: see section-overlay.js. Its nodes answer to the calls these used to get as SVG elements.
 const veilSeat=map.seatById.values().next().value?.w||10,gl=createSectionOverlay({scene,world,scale,alignment:alignmentTransform,cx,cy,veilReach:veilSeat*18,glowSeat:veilSeat,glowRGB:HLRGB});
 const outline=gl.node('shape','over'),hoverOutlines=[gl.node('shape','over'),gl.node('shape','over')],outlineGhost=gl.node('shape','over'),veil=gl.node('veil','over'),selectedIdentifier={style:{opacity:'0'},replaceChildren(){}};
 outline.setAttribute('fill',hla(.14));outline.setAttribute('stroke',HL);outline.setAttribute('stroke-width','3');for(const o of hoverOutlines){o.setAttribute('stroke',HL);o.setAttribute('stroke-width','2');o.setAttribute('fill',hla(.16));}
 veil.setAttribute('fill','#f4f4f5');veil.style.transition='opacity 520ms';let veiledFor=null,outlinedId=null;
 // Row letters are drawn on the map canvas itself (small sprites in the WebGL scene), not as SVG text on top of it, so they move, turn and zoom
 // in the same frame as the seats. They are generated from the seat data: each row's name at both ends of the row. Only the section in focus has them.
 const authoredLetters=art?.element?.querySelector('.row-lettering')||null,rowGroup=new THREE.Group(),rowSprites=[],rowTextures=new Map();rowGroup.visible=false;scene.add(rowGroup);
 let rowLetterEnds=null,lettersFocus=null;
 // Focus style. Default 'free': one continuous map, the section in the middle of the screen is the one in focus, others keep their colours and stay pickable.
 // ?focus=dim brings back the earlier behaviour: other sections fade out and a click on them switches section first.
 const dimFocus=new URLSearchParams(location.search).get('focus')==='dim',noWash=!dimFocus&&matchMedia('(pointer: coarse), (max-width: 760px)').matches; /* noWash: on phones the faint wash round the section in focus is left out. It is a large masked shape that has to be drawn again on every frame the map moves, which is what made the map crawl after a section was tapped. */if(noWash)veil.style.display='none';let followWant=null,followSince=0;
 function rowTexture(text){/* letters in the muted text grey */let hit=rowTextures.get(text);if(!hit){const font='500 64px Geist, Inter, system-ui, sans-serif',c=document.createElement('canvas'),measure=c.getContext('2d');measure.font=font;c.width=Math.max(48,Math.ceil(measure.measureText(text).width)+16);c.height=88;const ctx=c.getContext('2d');ctx.font=font;ctx.fillStyle='#8b8b93';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,c.width/2,46);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;ownedTextures.add(tex);hit={tex,aspect:c.width/c.height};rowTextures.set(text,hit);}return hit;}
 function showRowLetters(focus){
  if(!rowLetterEnds){rowLetterEnds=[];for(const row of map.rows){const list=row.seats.map(id=>map.seatById.get(id)).filter(Boolean);if(!list.length||!row.number)continue;let a=list[0],b=a;for(const q of list)if(Math.hypot(q.x-a.x,q.y-a.y)>Math.hypot(b.x-a.x,b.y-a.y))b=q;for(const q of list)if(Math.hypot(q.x-b.x,q.y-b.y)>Math.hypot(a.x-b.x,a.y-b.y))a=q;const len=Math.hypot(b.x-a.x,b.y-a.y),gap=a.w*1.1;
    /* each letter continues the line of its own end of the row: out from the end seat, in the direction its nearest neighbour points to it. A bent or curved row runs a different way
       at each end than the straight line between its two ends, which is what the letters used to follow (they sat off to one side of the seats). A straight row comes out the same. */
    const beyond=end=>{let near=null,best=Infinity;for(const q of list){if(q===end)continue;const d=Math.hypot(q.x-end.x,q.y-end.y);if(d>0&&d<best){best=d;near=q;}}return near?[end.x+(end.x-near.x)/best*gap,end.y+(end.y-near.y)/best*gap]:[end.x-gap,end.y];};
    for(const [x,y] of len?[beyond(a),beyond(b)]:[[a.x-gap,a.y]])rowLetterEnds.push([String(row.number),x,y,row.sectionId,a.h]);}}
  for(const sprite of rowSprites){rowGroup.remove(sprite);sprite.material.dispose();}rowSprites.length=0;lettersFocus=focus;
  if(focus)for(const [text,x,y,sid,h] of rowLetterEnds){if(sid!==focus)continue;const {tex,aspect}=rowTexture(text),sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false})),p=world(x,y),tall=h*scale*.6*88/64;sprite.position.set(p.x,.3,p.z);sprite.scale.set(tall*aspect,tall,1);sprite.renderOrder=7;rowGroup.add(sprite);rowSprites.push(sprite);}
  invalidate();
 }
 // the letters use the site font: if it arrives after the first letters were drawn, draw them again
 document.fonts?.load('500 64px Geist').then(()=>{if(!rowTextures.size)return;for(const {tex} of rowTextures.values()){ownedTextures.delete(tex);tex.dispose();}rowTextures.clear();showRowLetters(lettersFocus);}).catch(()=>{});
 void 0;
 // The tint of the section in focus (a grey a step lighter than the floor) sits on its own layer between the venue artwork and the seat canvas, so it colours the floor
 // of the section and never the seats. The layer above the seats keeps only the outline.
 // The tint of the section in focus (a grey a step lighter than the floor) and a soft glow just inside its edge sit under the covers and seats, so they colour the floor of the section and never the seats.
 const underFill=gl.node('shape','under'),underGlow=gl.node('glow','under');underFill.setAttribute('fill','rgba(255,255,255,.07)');underFill.style.transition='opacity 220ms';underGlow.style.transition='opacity 260ms';
 let hoverLayer=0,renderedHoverId=null,renderedIdentifierId=null;
 function selectedIdentifierArtwork(){return null;}
 function texture(draw){const c=document.createElement('canvas');c.width=c.height=64;draw(c.getContext('2d'));const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;ownedTextures.add(t);return t;}
 const seatTexture=texture(c=>{c.fillStyle='#fff';c.fillRect(0,0,64,64);});
 function batch(tex){const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),basic({map:tex,transparent:true,alphaTest:.05,depthWrite:false}),seats.length);mesh.frustumCulled=false;scene.add(mesh);return mesh;}
 const seatMesh=batch(seatTexture),accessibleMesh=batch(textures.accessible),lockMesh=batch(textures.lock),checkMesh=batch(textures.check),starMesh=batch(textures.star);
 // Per-instance rounded corners preserve authored rectangles, round seats and
 // ellipses in the same draw call, with an antialiased GPU edge at every zoom.
 seatMesh.geometry.setAttribute('seatCorners',new THREE.InstancedBufferAttribute(new Float32Array(seats.flatMap(s=>art?.seatShapes.get(s.id)||[.5,.5])),2));
 seatMesh.material.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec2 seatCorners; varying vec2 vSeatCorners;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSeatCorners=seatCorners;');
  shader.fragmentShader='varying vec2 vSeatCorners;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   vec2 corner=(abs(vMapUv-0.5)-(0.5-vSeatCorners))/max(vSeatCorners,vec2(0.0001));
   float edge=length(max(corner,vec2(0.0)));
   float aa=max(fwidth(edge),0.001);
   diffuseColor.a*=1.0-smoothstep(1.0-aa,1.0+aa,edge);`);
 };
 seatMesh.material.customProgramCacheKey=()=> 'authored-seat-corners';
 seatMesh.renderOrder=2;accessibleMesh.renderOrder=3;lockMesh.renderOrder=3;starMesh.renderOrder=3;checkMesh.renderOrder=4;checkMesh.material.color.set('#051b35');
 function matrix(mesh,i,s,visible=true,size=1,lift=.08){const sx=visible?s.w*scale*size:0,sz=visible?s.h*scale*size:0,c=Math.cos(iconTurn),n=Math.sin(iconTurn);matrixValues[0]=c*sx;matrixValues[2]=n*sx;matrixValues[8]=-n*sz;matrixValues[10]=c*sz;matrixValues[12]=(s.x-cx)*scale;matrixValues[13]=lift;matrixValues[14]=(s.y-cy)*scale;attributeWriter.write(mesh.instanceMatrix,i,matrixValues);}
 function tint(mesh,i,value){if(!mesh.instanceColor)mesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(seats.length*3),3);color.set(value).toArray(colorValues);attributeWriter.write(mesh.instanceColor,i,colorValues);}
 const links=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({color:'#ffffff',vertexColors:true,depthTest:false,toneMapped:false,side:THREE.DoubleSide}));links.renderOrder=5;let badgeTurn=0; /* the line that joins picked seats is a bar (a GL line is always one pixel thin); updateLinks fills it */scene.add(links);
 /* 2026-11-29 rows. Between the section covers (the whole venue) and the seats (close up) there is a zoom where a seat is a few pixels across and reads as noise:
    there each row is drawn as one rounded bar through its seats, in the colours of what it has on sale (piece by piece, see paintRows), the way the ticket sites draw a venue's middle zoom. The bars fade out as the seats grow, and a row holding a picked seat leaves its seats showing.
    Built once from the seat positions (no extra file); coloured again only when the seats are repainted. */
 const rowMaterial=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:0,depthWrite:false,depthTest:false,toneMapped:false,side:THREE.DoubleSide});
 const rowBars=new THREE.Mesh(new THREE.BufferGeometry(),rowMaterial);rowBars.renderOrder=2;rowBars.frustumCulled=false;rowBars.visible=false;scene.add(rowBars);
 const rowParts=[],rowRanges=[],seatState=new Uint8Array(seats.length),seatOwnColour=[];let rowsDirty=true; // seatState: 0 nothing to sell, 1 open, 2 locked, 3 picked or focused
 {const pos=[],SEG=10;
  for(const row of map.rowById?.values?.()||[]){
   const ids=(row.seats||[]).filter(id=>index.has(id)&&!isGA(map.seatById.get(id)));if(!ids.length)continue;
   const pts=ids.map(id=>{const t=map.seatById.get(id);return [(t.x-cx)*scale,(t.y-cy)*scale,Math.max(t.w,t.h)*scale/2];}),gaps=[];
   for(let k=1;k<pts.length;k++)gaps.push(Math.hypot(pts[k][0]-pts[k-1][0],pts[k][1]-pts[k-1][1]));
   const step=gaps.length?[...gaps].sort((x,y)=>x-y)[Math.floor(gaps.length/2)]:0,start=pos.length/3;
   const seatIdx=ids.map(id=>index.get(id));
   for(let k=1;k<pts.length;k++){const [x0,z0,r0]=pts[k-1],[x1,z1,r1]=pts[k],d=gaps[k-1];if(!d||d>step*1.8)continue; // an aisle or a gap in the row breaks the bar
    const nx=-(z1-z0)/d,nz=(x1-x0)/d,from=pos.length/3;pos.push(x0+nx*r0,0,z0+nz*r0,x1+nx*r1,0,z1+nz*r1,x1-nx*r1,0,z1-nz*r1,x0+nx*r0,0,z0+nz*r0,x1-nx*r1,0,z1-nz*r1,x0-nx*r0,0,z0-nz*r0);rowParts.push({a:seatIdx[k-1],b:seatIdx[k],start:from,count:6});}
   // the seats' discs go on top of the links, so an open seat at the end of an open stretch is whole even where a grey link meets it
   pts.forEach(([x,z,r],n)=>{const from=pos.length/3;for(let k=0;k<SEG;k++){const a0=k/SEG*Math.PI*2,a1=(k+1)/SEG*Math.PI*2;pos.push(x,0,z,x+Math.cos(a0)*r,0,z+Math.sin(a0)*r,x+Math.cos(a1)*r,0,z+Math.sin(a1)*r);}rowParts.push({a:seatIdx[n],b:seatIdx[n],start:from,count:pos.length/3-from});});
   rowRanges.push({seats:seatIdx,start,count:pos.length/3-start});
  }
  rowBars.geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));rowBars.geometry.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(pos.length/3*4),4));rowBars.position.y=.09;}
 function paintRows(){const attr=rowBars.geometry.getAttribute('color');if(!attr)return;const c=new THREE.Color(),grey=darkSeats?'#5a5a63':'#d4d4d8';
  /* 2026-11-29 piece by piece, as the ticket sites do: only the stretch of a row that is on sale is in the sale colour; the rest of the row stays in the sold-out grey
     (so the row's shape still shows), a locked stretch in the locked colour; a link between two seats takes the sale colour only when both ends are on sale.
     A row holding a picked seat leaves its seats showing (the whole row's bar goes clear). */
  const hoverIdx=new Set([...hoverUnit].map(id=>index.get(id)).filter(i=>i!=null));
  const clearRow=new Set();for(const r of rowRanges)if(r.seats.some(i=>seatState[i]===3))for(const i of r.seats)clearRow.add(i);
  for(const part of rowParts){const sa=seatState[part.a],sb=seatState[part.b],same=sa===sb,state=same?sa:0,alpha=clearRow.has(part.a)?0:1,lit=hoverIdx.has(part.a)&&hoverIdx.has(part.b);
   const own=state===1||state===2?(seatOwnColour[part.a]||grey):grey;c.set(lit&&/^#[0-9a-f]{6}$/i.test(own)?hoverShade(own):own); /* the hovered stretch, open or locked, takes the seats' hover shade */for(let v=part.start;v<part.start+part.count;v++)attr.setXYZW(v,c.r,c.g,c.b,alpha);}
  attr.needsUpdate=true;}
 /** the zoom where rows stand in for seats (buyer view only): seats are too small to read but the section covers have gone */
 /* 2026-11-29 from a distance the thing you point at is a stretch of a row, not the seats a tap would get: the hovered seat's whole run of seats in the same state
    (open, or locked) in its row lights up, like a listing on the ticket sites; the exact seats are a close-up matter */
 /* 2026-11-29 a tap on a row bar zooms to that row, as the ticket sites do: the whole row framed, close enough that its seats are drawn and can be picked */
 let selfApi=null;
 function zoomToRow(id){const s=map.seatById.get(id),row=map.rowById?.get?.(s?.rowId),ids=(row?.seats||[]).filter(x=>index.has(x));if(ids.length)selfApi?.seatsView?.(ids,6);}
 function stretchOf(id){const s=map.seatById.get(id),row=map.rowById?.get?.(s?.rowId);if(!row)return [id];const list=(row.seats||[]).filter(x=>index.has(x)),k=list.indexOf(id);if(k<0)return [id];
  const st=seatState[index.get(id)];let a=k,b=k;while(a>0&&seatState[index.get(list[a-1])]===st)a--;while(b<list.length-1&&seatState[index.get(list[b+1])]===st)b++;return list.slice(a,b+1);}
 const seatPx=()=>seatSize/current[2]*width,rowLevel=()=>context.workspace==='buyer'&&detail()&&seatPx()<PICKABLE_SEAT_PX;
 const pairLinks=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:'#7ea9df',transparent:true,opacity:.34,depthTest:false,toneMapped:false}));pairLinks.renderOrder=3;scene.add(pairLinks);let defaultPairCount=0;
 const ringTexture=texture(c=>{c.strokeStyle='#fff';c.lineWidth=5;c.beginPath();c.arc(32,32,29,0,Math.PI*2);c.stroke();}),haloTexture=texture(c=>{c.fillStyle='#fff';c.beginPath();c.arc(32,32,30,0,Math.PI*2);c.fill();}),rings=batch(ringTexture),hoverHalos=batch(haloTexture);rings.renderOrder=4;hoverHalos.material.opacity=.25;hoverHalos.renderOrder=1;hoverHalos.visible=false;
 // Only defer when every reserved seat section has an authored opaque cover.
 // Other maps keep their visible seat layer on the first frame.
 const deferSeats=!!art&&seats.length>0&&seats.every(s=>isGA(s)||art.coveredSectionIds.has(s.sectionId));
 const seatMeshes=[seatMesh,accessibleMesh,lockMesh,checkMesh,starMesh,rings,hoverHalos];
 let seatLayerOccluded=false,seatDataReady=!deferSeats,seatLayerReady=!deferSeats,seatBuildStarted=false,seatBuildIndex=0;
 if(deferSeats)for(const mesh of seatMeshes)mesh.visible=false;
 function initializeSeat(i){const seat=seats[i];matrix(seatMesh,i,seat,!isGA(seat),1);paintSeat(seat);}
 function prepareSeatSlice(){
  if(seatDataReady)return;
  seatBuildStarted ||= context.workspace==='admin'||current[2]<home[2]*.72;
  if(!seatBuildStarted)return;
  const deadline=performance.now()+3,end=Math.min(seats.length,seatBuildIndex+1024);
  do{initializeSeat(seatBuildIndex++);}while(seatBuildIndex<end&&(seatBuildIndex%64!==0||performance.now()<deadline));
  if(seatBuildIndex===seats.length){seatDataReady=true;for(const mesh of seatMeshes)mesh.visible=mesh!==hoverHalos||!!hoveredSeat;}
 }

 function label(text,position,ga=false){
  const key=String(text)+'/'+ga;let cached=labelTextures.get(key);
  if(!cached){const c=document.createElement('canvas'),measure=c.getContext('2d');measure.font='700 44px system-ui';c.width=Math.max(96,Math.min(1024,Math.ceil(measure.measureText(text).width+28)));c.height=72;const ctx=c.getContext('2d');ctx.fillStyle=ga?'#2563eb':'#fff';ctx.beginPath();ctx.roundRect(1,1,c.width-2,70,12);ctx.fill();ctx.font='700 44px system-ui';ctx.fillStyle=ga?'#fff':'#334a65';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,c.width/2,36,c.width-20);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;ownedTextures.add(tex);cached={tex,width:c.width,refs:0};labelTextures.set(key,cached);}
  cached.refs++;const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:cached.tex,depthTest:false,toneMapped:false}));sprite.userData.labelKey=key;sprite.position.copy(position);sprite.position.y=.2;const w=Math.max(2,Math.min(9,cached.width/45));sprite.scale.set(w,w*72/cached.width,1);sprite.renderOrder=6;scene.add(sprite);return sprite;
 }

 const badgeLayer=document.createElement('div');badgeLayer.className='section-annotation-layer';badgeLayer.style.visibility='hidden';canvas.parentElement.append(badgeLayer);
 const isHoverSurface=target=>target===canvas||target instanceof Node&&badgeLayer.contains(target);
 const leaveHover=event=>{if(isHoverSurface(event.relatedTarget))return;pendingHover=null;hover(null);};
 const badgeResizeObserver=new ResizeObserver(entries=>{let changed=false;for(const entry of entries){const data=entry.target.badgeData,w=entry.target.offsetWidth,h=entry.target.offsetHeight;if(data&&w&&h&&(w!==data.badgePixels.width||h!==data.badgePixels.height)){data.badgePixels={width:w,height:h};changed=true;}}if(changed)invalidate();});
 function badgeName(name){const span=document.createElement('span');span.className='section-badge-name';span.textContent=sectionBadgeLabel(name);return span;}
 function sectionBadge(section,box,polygons,component){
  const button=document.createElement('button');button.type='button';button.className='section-annotation-badge';button.append(badgeName(section.name));button.dataset.sectionId=section.id;button.dataset.component=String(component);button.dataset.full=sectionBadgeLabel(section.name);button.dataset.short=shortSectionLabel(section.name);button.setAttribute('aria-label',`Open section ${section.name}`);badgeLayer.append(button);
  button.addEventListener('click',()=>{onHover?.(null);onPick({sectionId:section.id});});
  button.addEventListener('pointermove',event=>{pendingHover={sectionId:section.id,clientX:event.clientX,clientY:event.clientY};invalidate();});
  button.addEventListener('pointerleave',leaveHover);
  // World-space anchors position the screen-space section badges.
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({transparent:true,opacity:0,depthTest:false,depthWrite:false})),anchor=section.identifier?.center,authored=anchor?world(anchor.x,anchor.y):null,point=authored&&polygons.some(p=>labelRectangleFits(p,{x:authored.x,y:authored.z,width:seatSize*.3,height:seatSize*.3},seatSize*.1))?authored:box.getCenter(new THREE.Vector3());
  // A venue can pin a section's label by hand (view2d.sectionLabels in its venue.json, map coordinates, one point per piece of the section).
  // The pin that falls inside this piece wins over the automatic placement.
  const pinned=(window.maps2d?.venue?.view2d?.sectionLabels?.[section.name]||[]).map(a=>world(a.x,a.y)).find(p=>p.x>=box.min.x&&p.x<=box.max.x&&p.z>=box.min.z&&p.z<=box.max.z);
  const placement=pinned?{x:pinned.x,y:pinned.z,pinned:true}:fitSectionLabel(polygons,{aspect:1,maxWidth:seatSize*.3,anchor:[point.x,point.z],padding:seatSize*.1});
  sprite.material.visible=false;sprite.userData.labelPlacement=placement;sprite.userData.labelFits=!!placement;sprite.userData.badgeElement=button;sprite.userData.sectionHoverSize={width:box.max.x-box.min.x,height:box.max.z-box.min.z};sprite.userData.badgePixels={width:button.offsetWidth,height:button.offsetHeight};button.badgeData=sprite.userData;badgeResizeObserver.observe(button);
  if(placement)sprite.position.set(placement.x,.2,placement.y);sprite.renderOrder=6;scene.add(sprite);return sprite;
 }
 for(const [id,{box,section,group}] of sections){
  const polygons=group.userData.labelPolygons||[{outer:[[box.min.x,box.min.z],[box.max.x,box.min.z],[box.max.x,box.max.z],[box.min.x,box.max.z]],holes:[]}];
  polygons.forEach((polygon,component)=>{const xs=polygon.outer.map(p=>p[0]),ys=polygon.outer.map(p=>p[1]),componentBox=new THREE.Box3(new THREE.Vector3(Math.min(...xs),0,Math.min(...ys)),new THREE.Vector3(Math.max(...xs),0,Math.max(...ys))),sprite=sectionBadge(section,componentBox,[polygon],component);sprite.userData.sectionId=id;labels.push({sprite,id,component,ga:section.ga,dynamic:true,area:(componentBox.max.x-componentBox.min.x)*(componentBox.max.z-componentBox.min.z)});});
 }
// Adaptive section labels. Each pill is sized from the on-screen footprint of its own section (so labels shrink as the map zooms out
// and grow as sections open up) and steps down from the full name to a short code when the section is too tight for it.
const badgeMeasure=document.createElement('canvas').getContext('2d');
function shortSectionLabel(name){
 const text=String(name).trim().replace(/^(section|sec)\s+/i,''),words=text.split(/\s+/).filter(Boolean);
 if(text.length<=4)return text;
 if(words.length<2)return /^\d/.test(text)?text:text[0].toUpperCase(); /* one word is never cut mid-word ("Loun"): its initial stands in, as SR does for Standing Room */
 const letters=words.filter(w=>!/^\d/.test(w)).map(w=>w[0].toUpperCase()).join(''),digits=words.filter(w=>/^\d/.test(w)).join('');
 return (letters+digits).slice(0,4);
}
function pillSize(text,caption){
 badgeMeasure.font='500 14px Geist, ui-sans-serif, system-ui, sans-serif';
 const rows=String(text).split('\n');let w=Math.max(...rows.map(t=>badgeMeasure.measureText(t).width)),h=rows.length*20+10;
 if(caption){badgeMeasure.font='500 12px Geist, ui-sans-serif, system-ui, sans-serif';w=Math.max(w,badgeMeasure.measureText(caption).width);h+=16;}
 return {w:Math.min(188,Math.max(36,Math.ceil(w)+26)),h};
}
function badgeTiers(data){
 const button=data.badgeElement,full=button.dataset.full||'',short=button.dataset.short||'',caption=button.querySelector('.section-stock-caption')?.textContent||'',sig=full+'|'+short+'|'+caption;
 if(data.tierSig===sig)return data.tiers;
 const a=pillSize(full,caption),tiers=[{compact:false,w:a.w,h:a.h}];
 if(short&&short!==full.replace(/\n/g,' ')){const b=pillSize(short,'');tiers.push({compact:true,w:b.w,h:b.h});}
 data.tierSig=sig;data.tiers=tiers;return tiers;
}
function setBadgeCompact(button,compact){
 button.classList.toggle('is-compact',compact);
 const name=button.querySelector('.section-badge-name');
 if(name)name.textContent=compact?button.dataset.short:button.dataset.full;
}
 /* 2026-11-27 section names, the way the big ticket sites draw them: plain text with a soft halo (no pill), the full name and never a cut-down code. The text grows with the
    zoom (12px at the whole venue up to 20px), wraps a long name onto two lines, turns along a long angled section, and is simply not drawn when it does not fit its section or
    would overlap a name already placed (larger sections and the open one are placed first). Availability stays a small dot before the name (none when nothing is for sale). */
 /* where a name goes in its shape, worked out once per shape: the point deepest inside it (the centre of the largest circle that fits, found on a grid and refined), and the
    direction of the longest straight run through that point. A bent band (a lounge, standing room along a curve) gets its name in the middle of its widest stretch,
    running along it, instead of at the average of its corners. major is that run, minor the circle's width. */
 function labelAxis(d0,l){if(d0.axis)return d0.axis;const poly=sections.get(l.id)?.group?.userData?.labelPolygons?.[l.component],pts=poly?.outer||[];if(pts.length<3){d0.axis={angle:0,major:0,minor:0,elong:1};return d0.axis;}
  const inside=(x,z)=>{let c=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const [xi,zi]=pts[i],[xj,zj]=pts[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c;}return c;};
  const edge=(x,z)=>{let m=Infinity;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const [ax,az]=pts[j],[bx,bz]=pts[i],dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));m=Math.min(m,Math.hypot(x-ax-t*dx,z-az-t*dz));}return m;};
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;for(const [x,z] of pts){x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);}
  let best=null,step=Math.max(x1-x0,z1-z0)/36;
  for(let x=x0+step/2;x<x1;x+=step)for(let z=z0+step/2;z<z1;z+=step)if(inside(x,z)){const d=edge(x,z);if(!best||d>best.d)best={x,z,d};}
  if(!best){const c=[(x0+x1)/2,(z0+z1)/2];best={x:c[0],z:c[1],d:0};}
  for(let k=0;k<3;k++){step/=3;for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++){const x=best.x+dx*step,z=best.z+dz*step;if(inside(x,z)){const d=edge(x,z);if(d>best.d)best={x,z,d};}}}
  /* the longest straight run through that point, any direction */
  const run=(a)=>{const ux=Math.cos(a),uz=Math.sin(a),st=best.d/6||.01;let p=0,n=0;while(p<400&&inside(best.x+ux*(p+1)*st,best.z+uz*(p+1)*st))p++;while(n<400&&inside(best.x-ux*(n+1)*st,best.z-uz*(n+1)*st))n++;return {len:(p+n)*st,off:(p-n)*st/2};};
  let top={a:0,len:0,off:0};for(let a=0;a<Math.PI;a+=Math.PI/36){const r=run(a);if(r.len>top.len)top={a,...r};}
  /* the name sits in the middle of that run (not at its deepest point, which can sit at one end of a long band) */
  const cx=best.x+Math.cos(top.a)*top.off,cz=best.z+Math.sin(top.a)*top.off,minor=Math.max(best.d*2,edge(cx,cz)*2);
  const elong=minor>0?top.len/minor:1;
  /* a long thin band takes the middle of its run; any other shape keeps the placement it always had (the authored point or the fitted one) */
  d0.orig=d0.orig||l.sprite.position.clone();d0.pole=new THREE.Vector3(best.x,.2,best.z);
  /* the middle of the shape: the centre of its area (when that falls inside it) */
  {let A=0,gx=0,gz=0;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const f=pts[j][0]*pts[i][1]-pts[i][0]*pts[j][1];A+=f;gx+=(pts[j][0]+pts[i][0])*f;gz+=(pts[j][1]+pts[i][1])*f;}if(Math.abs(A)>1e-9){gx/=3*A;gz/=3*A;if(inside(gx,gz))d0.centre=new THREE.Vector3(gx,.2,gz);}}
  /* a band also gets its centre line (spine), for a name that bends with it: from points along its outline, a ray inward across the band; the middle of each crossing of
     about the band's width is a centre point; the points are chained end to end and smoothed */
  let spine=null;
  if(elong>=2.6){const w=minor,mids=[];let per=0;for(let i=0,j=pts.length-1;i<pts.length;j=i++)per+=Math.hypot(pts[i][0]-pts[j][0],pts[i][1]-pts[j][1]);const stepL=Math.max(w/3,per/240);
   for(let i=0,j=pts.length-1;i<pts.length;j=i++){const [ax,az]=pts[j],[bx,bz]=pts[i],L=Math.hypot(bx-ax,bz-az);if(!L)continue;const tx=(bx-ax)/L,tz=(bz-az)/L;
    for(let t=stepL/2;t<L;t+=stepL){const x=ax+tx*t,z=az+tz*t;for(const sgn of [1,-1]){const nx=-tz*sgn,nz=tx*sgn;let k=1;const ds=w/12;if(!inside(x+nx*ds,z+nz*ds))continue;while(k<60&&inside(x+nx*ds*(k+1),z+nz*ds*(k+1)))k++;const span=k*ds;if(span>w*.55&&span<w*1.6)mids.push([x+nx*span/2,z+nz*span/2]);}}}
   if(mids.length>6){/* chain: start at the point farthest from the rest's middle, then nearest neighbour */let mx=0,mz=0;for(const p of mids){mx+=p[0];mz+=p[1];}mx/=mids.length;mz/=mids.length;
    let cur=mids.reduce((a,b)=>Math.hypot(b[0]-mx,b[1]-mz)>Math.hypot(a[0]-mx,a[1]-mz)?b:a);const left=new Set(mids),chain=[];
    while(cur){chain.push(cur);left.delete(cur);let nb=null,nd=Infinity;for(const q of left){const d=Math.hypot(q[0]-cur[0],q[1]-cur[1]);if(d<nd){nd=d;nb=q;}}if(!nb||nd>w*1.5)break;cur=nb;}
    /* drop the near-duplicates from the two sides, smooth, keep it only if it covers most of the band */
    const sm=chain.map((p,i)=>{let sx=0,sz=0,n=0;for(let k=Math.max(0,i-3);k<=Math.min(chain.length-1,i+3);k++){sx+=chain[k][0];sz+=chain[k][1];n++;}return [sx/n,sz/n];});
    let len=0;for(let i=1;i<sm.length;i++)len+=Math.hypot(sm[i][0]-sm[i-1][0],sm[i][1]-sm[i-1][1]);if(len>top.len*.9)spine=sm;}}
  /* a long band's name sits halfway along its centre line (not at a bend, where the band is widest) */
  if(spine){let tot=0;const seg=[0];for(let i=1;i<spine.length;i++){tot+=Math.hypot(spine[i][0]-spine[i-1][0],spine[i][1]-spine[i-1][1]);seg.push(tot);}
   const half=tot/2;for(let i=1;i<spine.length;i++)if(seg[i]>=half){const t=(half-seg[i-1])/((seg[i]-seg[i-1])||1),x=spine[i-1][0]+(spine[i][0]-spine[i-1][0])*t,z=spine[i-1][1]+(spine[i][1]-spine[i-1][1])*t;if(inside(x,z))d0.mid=new THREE.Vector3(x,.2,z);break;}}
  d0.axis={angle:top.a,major:top.len,minor,elong,inside,spine};return d0.axis;}
 function textLines(name){const t=String(name).replace(/\s*\n\s*/g,' ').trim();if(t.length<8||!t.includes(' '))return [t];const words=t.split(' ');let best=[t],score=Infinity;for(let i=1;i<words.length;i++){const a=words.slice(0,i).join(' '),b=words.slice(i).join(' '),sc=Math.max(a.length,b.length);if(sc<score){score=sc;best=[a,b];}}return best;}
 function textBox(lines,fs,dot){badgeMeasure.font=`600 ${fs}px Geist, ui-sans-serif, system-ui, sans-serif`;const w=Math.max(...lines.map(t=>badgeMeasure.measureText(t).width))+(dot?fs*.5+6:0);return {w:Math.ceil(w)+4,h:Math.ceil(lines.length*fs*1.18)+2};}
 function updateSectionBadges(detailed){
  const seatPixels=seatSize/current[2]*width,badgeDetail=1-(art?art.state().authoredIdentifierOpacity:(detailed?0:1)),occupied=[],focusId=context.workspace==='buyer'&&detailed&&map.sectionById.get(context.sectionId)?.path?context.sectionId:null,priority=label=>label.id===context.sectionId?2:label.id===hoveredSection?1:0,
   zoom=Math.max(1,home[2]/current[2]),fsWant=Math.max(12,Math.min(20,12*Math.pow(zoom,.55)));
  for(const l of [...labels].sort((a,b)=>priority(b)-priority(a)||b.area-a.area)){
   const beside=dimFocus&&focusId&&l.id!==focusId,leave=Math.max(0,Math.min(1,(12-seatPixels)/4)),opacity=beside?1:!detailed?1:l.ga?1 /* 2026-11-29 a GA area keeps its name inside its shape when it is the one focused: it has no seats to take the name's place */:l.id===focusId?0:leave*leave*(3-2*leave);
   labelAxis(l.sprite.userData,l); // places the name in its shape (first time only) before it is projected
   const d0=l.sprite.userData,button=d0.badgeElement,p=l.sprite.position.clone().project(camera),onScreen=p.x>=-1.05&&p.x<=1.05&&p.y>=-1.05&&p.y<=1.05,px0=(p.x+1)*width/2,py0=(1-p.y)*height/2,
    ax=labelAxis(d0,l),k=width/current[2],major=ax.major*k,minor=ax.minor*k,secW=d0.sectionHoverSize.width/current[2]*width,secH=d0.sectionHoverSize.height/current[3]*height,
    state=button.dataset.availability||'available',dot=false, /* no availability dot: a section's colour already says it (coloured on sale, grey when nothing is) */full=String(button.dataset.full||'').replace(/\s*\n\s*/g,' ');
   let px=px0,py=py0;
   /* along the section when it is long and angled; kept upright */
   let rot=ax.angle-theta;rot=Math.atan2(Math.sin(rot),Math.cos(rot));if(rot>Math.PI/2)rot-=Math.PI;if(rot<-Math.PI/2)rot+=Math.PI;
   const turn=ax.elong>=2.6&&Math.abs(rot)>.14; /* only long thin bands turn: in a squarish section the longest run is a diagonal, and its name stays level */ /* upright sections (rot near ±90°) read bottom to top, like the ticket sites */
   /* 2026-11-27 one rule for every section: the name is always level. From the largest size down it tries the full name, the full name on two lines, then the short code,
      each at the name's usual spot and at the shape's deepest point; the first whose whole box lies inside the section is drawn. Nothing fits yet: no name until zoomed in. */
   let pick=null,curve=null,rect=null,overlap=false,at=null;
   const shortTxt=String(button.dataset.short||'').trim(),variants=[[full],textLines(full)].filter((v,i)=>i===0||v.length>1);if(shortTxt&&shortTxt!==full)variants.push([shortTxt]);
   const spots=(d0.labelPlacement?.pinned?[l.sprite.position]:[d0.mid,d0.centre,d0.pole]).filter(Boolean) /* the middle of each shape (a section in two pieces names each piece); a venue's pinned label wins */,wk=current[2]/width,c=Math.cos(theta),n=Math.sin(theta);
   const fitsAt=(o,b)=>{if(!ax.inside)return true;const hw=b.w*wk/2,hh=b.h*wk/2;for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1],[0,-1],[0,1],[-1,0],[1,0],[0,0]]){const lx=u*hw,lz=v*hh;if(!ax.inside(o.x+lx*c-lz*n,o.z+lx*n+lz*c))return false;}return true;};
   /* names scale with the map like SeatGeek's: zoomed out a name may shrink to 9px; zoomed in it never drops below 12px (it would read as a smudge), so it takes the short
      code or waits. The spot comes first (the middle of the band or shape), then the wording, then the size. */
   /* 2026-11-27 one size for every name at a given zoom (it grows with the map); a name that does not fit at that size takes two lines, then its short code, else waits */
   outer:for(const o of spots)for(const lines of variants){const fs=fsWant,b=textBox(lines,fs,dot);if(fitsAt(o,b)||beside){pick={lines,fs,b};at=o;break outer;}}
   if(pick){const v=at.clone().project(camera),x=(v.x+1)*width/2,y=(1-v.y)*height/2;px=x;py=y;
    rect={left:x-pick.b.w/2,right:x+pick.b.w/2,top:y-pick.b.h/2,bottom:y+pick.b.h/2};overlap=occupied.some(o=>rect.left<o.right+3&&rect.right>o.left-3&&rect.top<o.bottom+2&&rect.bottom>o.top-2);
    l.sprite.scale.set(pick.b.w*wk,pick.b.h*current[3]/height,1);d0.badgeBounds=rect;}
   const contained=!!pick;
   const inFrame=!rect||(rect.left>=safe.left+2&&rect.right<=width-safe.right-2&&rect.top>=safe.top+2&&rect.bottom<=height-safe.bottom-2); /* never under the page's overlays (offer chips, seat key, a cropped bottom) */
   l.sprite.visible=!!pick&&l.sprite.userData.labelFits!==false&&opacity>.01&&onScreen&&!overlap&&inFrame&&(contained||beside);
   const hidden=!l.sprite.visible;
   if(button.hidden!==hidden)button.hidden=hidden;
   if(!button.classList.contains('is-text'))button.classList.add('is-text');
   if(button.classList.contains('is-pill'))button.classList.remove('is-pill');
   const size=d0.sectionHoverSize,mode=!detailed&&Math.min(size.width/current[2]*width,size.height/current[3]*height)<44?'badge':'polygon';
   if(d0.hoverMode!==mode){d0.hoverMode=mode;button.dataset.hoverTarget=mode;button.style.pointerEvents=mode==='badge'?'auto':'none';}
   if(!hidden){
    let svg=button.querySelector('svg.badge-curve');
    if(curve){if(!svg){svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','badge-curve');svg.setAttribute('aria-hidden','true');const id='bc'+Math.random().toString(36).slice(2,8);svg.innerHTML=`<path id="${id}" fill="none"/><text><textPath href="#${id}" startOffset="50%" text-anchor="middle"></textPath></text>`;button.append(svg);}
     const d='M'+curve.pts.map(([x,y])=>(x-px).toFixed(1)+' '+(y-py).toFixed(1)).join('L');svg.firstChild.setAttribute('d',d);const tp=svg.querySelector('textPath');if(tp.textContent!==full)tp.textContent=full;svg.style.fontSize=curve.fs+'px';button.classList.add('is-curved');}
    else if(svg){svg.remove();button.classList.remove('is-curved');}
    const text=pick.lines.join('\n'),name=button.querySelector('.section-badge-name');
    if(name&&d0.textShown!==text){d0.textShown=text;name.textContent=text;}
    if(d0.textFs!==pick.fs){d0.textFs=pick.fs;button.style.setProperty('--badge-fs',pick.fs+'px');}
    const r=0;if(d0.textRot!==r){d0.textRot=r;button.style.setProperty('--badge-rot',r+'rad');}
    if(d0.badgeX!==px){d0.badgeX=px;button.style.setProperty('--badge-x',px+'px');}
    if(d0.badgeY!==py){d0.badgeY=py;button.style.setProperty('--badge-y',py+'px');}
    if(d0.badgeOpacity!==opacity){d0.badgeOpacity=opacity;button.style.opacity=String(opacity);}
    const detailMix=l.ga?0:badgeDetail;
    if(d0.badgeDetail!==detailMix){d0.badgeDetail=detailMix;button.style.setProperty('--badge-detail',(detailMix*100)+'%');}
    if(button.classList.contains('is-beside')!==!!beside)button.classList.toggle('is-beside',!!beside);
    /* the name's colour follows the surface under it: grey when the section's cover is greyed (nothing to sell), else the coloured section */
    const coversOff=!l.ga&&(badgeDetail>.5||coversHidden()),surface=coversOff?'floor':(l.ga?!['available','nearly-sold-out','locked'].includes(lastAvailability[l.id]?.state):(state==='sold-out'||state==='killed'||state==='unavailable')&&(art?.hasCover?.(l.id)??true))?'grey':'team'; /* one rule for a GA area, the same test that colours its tile (paintGA): tickets to sell = the section colour and its ink, anything else (none, sold out, disabled, not sent by the page) = grey tile and the muted ink */ /* a standing (GA) area with nothing to sell is drawn grey like a reserved section, so its name takes the same muted ink */ /* covers faded out (zoomed in): the name sits on the bare floor, so it takes the floor's ink */if(button.dataset.surface!==surface)button.dataset.surface=surface;
    const selected=l.id===context.sectionId;
    if(button.classList.contains('is-selected')!==selected)button.classList.toggle('is-selected',selected);
    occupied.push(rect);
   }
  }
 }
 // At full-venue zoom the sections carry the same price shades as their seats, so the dear end of the building can be told from the cheap end before opening anything.
 let tierKey='';
 function tierCovers(){if(!art?.setSectionTints)return;const tiers=context.workspace==='buyer'?context.sectionTier||{}:{},dark=mapIsDark(),key=(dark?'d':'l')+JSON.stringify(tiers);if(key===tierKey)return;tierKey=key;
  art.setSectionTints(Object.fromEntries(Object.entries(tiers).map(([id,rank])=>[id,mixHex(...PRICE_COVERS[dark?'dark':'light'],rank)])),dark);}
 const gaIds=new Set(map.sections.filter(s=>s.ga&&!s.killed).map(s=>s.id));let lastAvailability={};
 const paintGA=()=>art?.paintGA?.(lastAvailability,darkSeats,gaIds,darkSeats?TEAM.dark.cover:TEAM.light.strong,darkSeats?'#33333a':'#dcdce0'); // GA areas: the reserved sections' colours (see flat-artwork paintGA)
 function updateAvailability(states){
  art?.setAvailability(states);lastAvailability=states||{};paintGA();
  for(const l of labels){const data=l.sprite.userData,button=data.badgeElement,state=states[l.id]?.state||'available';if(!button||data.availabilityState===state)continue;data.availabilityState=state;button.dataset.availability=state;
   const section=map.sectionById.get(l.id),label=sectionStateLabels[state],notice=state==='nearly-sold-out'||state==='sold-out'||state==='killed';
   button.replaceChildren(badgeName(section.name));data.compact=null;data.tierSig=null;data.textShown=null;
   if(notice){const caption=document.createElement('small');caption.className='section-stock-caption';caption.textContent=label;button.append(caption);}
   button.setAttribute('aria-label',`Open section ${section.name}${notice?', '+label:''}`);
  }
  invalidate();
 }
 const gaCounts=new Map();
 function removeLabel(sprite){scene.remove(sprite);sprite.material.dispose();const key=sprite.userData.labelKey,cached=labelTextures.get(key);if(cached&&--cached.refs===0){ownedTextures.delete(cached.tex);cached.tex.dispose();labelTextures.delete(key);}}
 function updateGA(allocated={}){for(const [id,s] of sections){if(!s.section.ga)continue;const value=allocated[id],old=gaCounts.get(id);if(old?.value===value)continue;if(old){removeLabel(old.sprite);gaCounts.delete(id);}if(Number.isInteger(value)){const p=s.box.getCenter(new THREE.Vector3());p.z+=seatSize*3;const sprite=label(String(value),p,true);sprite.scale.multiplyScalar(.6);gaCounts.set(id,{value,sprite});}}}
 if(bounds.isEmpty())bounds.set(new THREE.Vector3(-45,0,-30),new THREE.Vector3(45,0,30));bounds.expandByScalar(seatSize*2);
 const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
 let cameraDirty=true;
 function setCamera(){cameraDirty=true;}
 function syncCamera(){if(!cameraDirty)return;cameraDirty=false;const [x,z,w,h]=current;camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2;const [px,pz]=spin(x+w/2,z+h/2,theta);camera.up.set(Math.sin(theta),0,-Math.cos(theta));camera.position.set(px,100,pz);camera.lookAt(px,0,pz);camera.updateProjectionMatrix();camera.updateMatrixWorld();}
 function resize(){const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;const prevHome=home?[...home]:null,prevTheta=homeTheta;width=canvas.clientWidth;height=canvas.clientHeight;const size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
  /* A map that is wider than it is tall is shown turned a quarter turn when that makes it fill the room the page leaves better (a phone held upright), so it does not sit
     as a thin strip across it. A venue can decide for itself in venue.json: view2d.portrait is "auto" (the default), "turn" (always on a tall screen) or "keep" (never),
     and view2d.portraitTurn is "left" (the default) or "right". Only the full-venue view is affected; sections still turn to face the playing surface as before. */
  {const rule=window.maps2d?.venue?.view2d?.portrait||'auto',tall=(height-safe.top-safe.bottom)>(width-safe.left-safe.right)*1.15,iw0=Math.max(width*.6,width-safe.left-safe.right),ih0=Math.max((height-safe.cut)*.3,Math.max(40,height-safe.top-safe.bottom)),bigger=Math.max(size.z/iw0,size.x/ih0)<Math.max(size.x/iw0,size.z/ih0)*.94 /* 2026-12-09 auto turns whenever the turned venue fills the room the page leaves better (6% or more); it used to need that room to be 15% taller than wide, so a phone whose deck and header left a nearly square room kept a wide map as a thin strip */,turned=context.workspace==='buyer'&&rule!=='keep'&&(rule==='turn'?tall:bigger);homeTheta=turned?(window.maps2d?.venue?.view2d?.portraitTurn==='right'?-1:1)*Math.PI/2:0;}
  const across=homeTheta?size.z:size.x,down=homeTheta?size.x:size.z,iw=Math.max(width*.6,width-safe.left-safe.right),room=Math.max(40,height-safe.top-safe.bottom),ih=Math.max((height-safe.cut)*.3,room),k=Math.max(across/iw,down/ih)*(safe.fit>0?safe.fit:(homeTheta?1.06:1.15)) /* 2026-11-29 a host page can set the whole-venue margin (fit 1: the venue fills the room it leaves) */,w=k*width,[hx,hz]=spin(center.x,center.z,-homeTheta);home=[hx-(safe.left+iw/2)*k,hz-(safe.top+(ih>room?room:ih)/2)*k,w,w*height/width]; /* 2026-11-30 the whole venue is centred in the room the page really leaves (a phone's open drawer leaves little) and is sized for at least 30% of the screen's height, not 60%, so it can shrink to fit what is left */
  const turnBy=a=>Math.abs(Math.atan2(Math.sin(a),Math.cos(a)));
  /* the whole venue: when the frame's shape crosses between tall and wide the view turns a quarter, and it turns as one glide (a tween towards the new home that each further resize only re-aims), never as a jump */
  if(!current){current=[...home];theta=homeTheta;if(iconTurn!==theta){iconTurn=theta;if(seatDataReady)for(let i=0;i<seats.length;i++)initializeSeat(i);}tween=null;}
  else if(view==='overview'&&prevHome&&!tween&&!(Math.abs((current[0]+current[2]/2)-(prevHome[0]+prevHome[2]/2))<prevHome[2]*.05&&Math.abs((current[1]+current[3]/2)-(prevHome[1]+prevHome[3]/2))<prevHome[3]*.05&&Math.abs(current[2]-prevHome[2])<prevHome[2]*.08&&turnBy(theta-prevTheta)<.02)){
   /* the buyer zoomed or panned off the whole venue (still "overview" in name): a resize keeps their view, only its shape follows the frame */
   view='free';const h=current[2]*height/width;current=[current[0],current[1]+(current[3]-h)/2,current[2],h];tween=null;}
  else if(view==='overview'){
   /* the frame turned between tall and wide: while the map is first being revealed (page load) it takes the new orientation at once, so the reveal shows no turn;
      after that the whole venue turns as one ease-out glide that further resizes only re-aim */
   const revealing=performance.now()-bornAt<2500;
   if(turnBy(theta-homeTheta)>1e-3&&revealing){current=[...home];theta=homeTheta;tween=null;if(iconTurn!==theta){iconTurn=theta;if(seatDataReady)for(let i=0;i<seats.length;i++)initializeSeat(i);}}
   else if(turnBy(theta-homeTheta)>1e-3||(tween&&turnBy(tween.th1-homeTheta)<1e-3)){if(tween&&turnBy(tween.th1-homeTheta)<1e-3){tween.to=limit(home);tween.c1=spin(tween.to[0]+tween.to[2]/2,tween.to[1]+tween.to[3]/2,tween.th1);}else{flyTo(home,homeTheta,720);if(tween)tween.inOut=true;}}
   else{current=[...home];tween=null;}}
  else{const h=current[2]*height/width;current=[current[0],current[1]+(current[3]-h)/2,current[2],h];tween=null;}
  setCamera();invalidate();}
 function limit(v){const w=THREE.MathUtils.clamp(v[2],seatSize*12,home[2]);return [v[0],v[1],w,w*height/width];}
 function move(v,animate=false,duration=450){minimapTarget=null;const target=limit(v);if(animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)tween={from:[...current],to:target,start:performance.now(),duration};else{current=target;tween=null;setCamera();}invalidate();}
 function zoomBy(factor,px=width/2,py=height/2,animate=true){const base=tween?.to||current,w=THREE.MathUtils.clamp(base[2]*factor,seatSize*12,home[2]),h=w*height/width;move([base[0]+px/width*(base[2]-w),base[1]+py/height*(base[3]-h),w,h],animate,240);}
 // Move and turn in one motion: the centre travels in map space while the angle and the size ease together.
 function flyTo(box,angle,duration){minimapTarget=null;const to=limit(box),turn=((angle-theta+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI,end=theta+turn;if(matchMedia('(prefers-reduced-motion: reduce)').matches){theta=Math.atan2(Math.sin(end),Math.cos(end));current=to;tween=null;setCamera();if(iconTurn!==theta){iconTurn=theta;if(seatDataReady)for(let i=0;i<seats.length;i++)initializeSeat(i);}}else tween={from:[...current],to,start:performance.now(),duration,th0:theta,th1:end,c0:spin(current[0]+current[2]/2,current[1]+current[3]/2,theta),c1:spin(to[0]+to[2]/2,to[1]+to[3]/2,end)};invalidate();}
 // The angle that puts the playing surface straight above a point: toward the nearest edge of the surface, so side sections square up to the boards and corners sit on the diagonal.
 function facingAngle(c){
  if(surfaceBounds===undefined){surfaceBounds=null;let best=0;for(const shape of Object.values(map.raw?.shapes||{})){const ring=shape.boundary?.[0];if(!(ring?.length>2)||!shape.groupPath?.some(name=>/^surface_type_/i.test(name)))continue;const box=new THREE.Box3();for(const p of ring)box.expandByPoint(world(p.x,p.y));const size=box.getSize(new THREE.Vector3());if(size.x*size.z>best){best=size.x*size.z;surfaceBounds=box;}}}
  if(!surfaceBounds)return 0;const dx=THREE.MathUtils.clamp(c.x,surfaceBounds.min.x,surfaceBounds.max.x)-c.x,dz=THREE.MathUtils.clamp(c.z,surfaceBounds.min.z,surfaceBounds.max.z)-c.z;return Math.hypot(dx,dz)<1e-6?0:Math.atan2(dz,dx)+Math.PI/2;
 }
 function sectionView(id,instant=false){lastSeatsView=null;const s=sections.get(id);if(!s)return;view='section';sectionId=id;const c=s.box.getCenter(new THREE.Vector3()),angle=context.workspace==='buyer'?facingAngle(c):0,ring=(map.sectionById.get(id)?.boundary||[]).filter(r=>r?.length>2).flat(),points=ring.length>2?ring.map(p=>world(p.x,p.y)):[s.box.min,s.box.max,new THREE.Vector3(s.box.min.x,0,s.box.max.z),new THREE.Vector3(s.box.max.x,0,s.box.min.z)];let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;for(const p of points){const [x,z]=spin(p.x,p.z,-angle);x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);}/* fitted into the part of the map that can be seen (what a host page's overlays and cropped bottom leave), centred there, as large as fits with a slim margin */const iw=Math.max(width*.6,width-safe.left-safe.right),ih=Math.max((height-safe.cut)*.6,height-safe.top-safe.bottom),pad=seatSize*1.6,k=Math.max((x1-x0+pad)/iw,(z1-z0+pad)/ih)*1.03,w=k*width,box=[(x0+x1)/2-(safe.left+iw/2)*k,(z0+z1)/2-(safe.top+ih/2)*k,w,w*height/width];lastTarget={box:limit(box),angle};if(instant&&Math.abs(angle-theta)<1e-3){tween=null;current=limit(box);setCamera();invalidate();}else flyTo(box,angle,760);}
 function detail(){return seatLayerReady&&(context.workspace==='admin'||current[2]<home[2]*.5);}
 // Seats can be picked only once they are big enough to aim at (about 11px across for buyers). From further out the pointer works on
 // the section: hovering highlights it and a click flies in to it, where the seats can then be picked.
 const PICKABLE_SEAT_PX=9.5,OPEN_SECTION_SEAT_PX=5; /* 2026-11-29 one switch point with the row bars (rowLevel): below it the bars are the tap targets, above it the seats; 11 left a band where neither was */ /* seats drawn smaller than 11 px are not picked from a free zoom (the section is tapped first); once a section has been opened its seats can be picked at whatever size it was fitted to the screen, which on a phone is often under 11 px */
 function canPickSeats(){return detail()&&(!art||art.seatsExposed())&&(context.workspace!=='buyer'||seatSize/current[2]*width>=((view==='section'&&sectionId)||rowLevel()?OPEN_SECTION_SEAT_PX:PICKABLE_SEAT_PX));} /* 2026-11-29 the row bars are tap targets of their own: while they show, an open stretch is picked straight from them */
 function coversHidden(){return detail();}
 function hit(clientX,clientY){
  syncCamera();
  const rect=canvas.getBoundingClientRect(),u=(clientX-rect.left)/rect.width,v=(clientY-rect.top)/rect.height,[x,z]=spin(current[0]+u*current[2],current[1]+v*current[3],theta);
  if(canPickSeats()){
   let best=null,distance=Infinity;const pad=Math.min(seatSize*.6,current[2]/width*11),reach=maxHalf+pad;
   for(let gx=Math.floor((x-reach)/cellSize);gx<=Math.floor((x+reach)/cellSize);gx++)for(let gz=Math.floor((z-reach)/cellSize);gz<=Math.floor((z+reach)/cellSize);gz++)for(const s of seatCells.get(gx+','+gz)||[]){const p=world(s.x,s.y),dx=Math.abs(x-p.x),dz=Math.abs(z-p.z),d=dx*dx+dz*dz;if(dx<=s.w*scale/2+pad&&dz<=s.h*scale/2+pad&&d<distance){best=s;distance=d;}}
   if(dimFocus&&best&&context.workspace==='buyer'&&view==='section'&&context.sectionId&&best.sectionId!==context.sectionId)return {sectionId:best.sectionId};
   if(best&&context.workspace==='buyer'&&context.sectionAvailability?.[best.sectionId]?.state==='sold-out')return {sectionId:best.sectionId};
   if(best)return context.workspace==='admin'&&context.scope==='section'?{sectionId:best.sectionId}:{seatId:best.id,sectionId:best.sectionId};
  }
  pointer.set(u*2-1,1-v*2);ray.setFromCamera(pointer,camera);const targets=[...sections.values()].flatMap(s=>s.group.children.filter(o=>o.isMesh));const h=ray.intersectObjects(targets,false)[0];return h?{sectionId:h.object.userData.sectionId}:null;
 }
 // Seat states. Picked and focused seats use the brand green and amber, wheelchair spaces are yellow, exclusive seats a rich purple with a star.
 // Open seats are one colour whatever their offer. Locked seats (2026-11-28): light, a dark grey (#3f3f46) with a white lock; dark, an off-white (#ecebe8) with a black lock (as --seat-locked in the key). Dark: open seats white, #52525b outside the chosen offer,
 // #3f3f46 sold or unavailable. Light: open seats in the brand navy (the same navy as the section block they open out of), #b4b4bb outside the chosen offer, #d4d4d8 sold or unavailable. The seat canvas is not colour-inverted, so these are the colours as seen.
 const SEAT={picked:'#97dd62',focused:'#f5a524',wheelchair:'#facc15',exclusive:'#7c3aed',locked:{light:'#3f3f46',dark:'#ecebe8'}};
 let darkSeats=mapIsDark();
 // Price shades. A seat whose colour is one of the price ramp's (context.priceRamp, shade -> rank 0..1) is drawn in this theme's shade for that rank:
 // light runs from a soft blue up to the brand navy, dark from a soft blue up to white, so in both the dearest seats are the strongest.
 const mixHex=(a,b,t)=>'#'+[1,3,5].map(n=>Math.round(parseInt(a.slice(n,n+2),16)+(parseInt(b.slice(n,n+2),16)-parseInt(a.slice(n,n+2),16))*t).toString(16).padStart(2,'0')).join(''),
  PRICE_SEATS={light:[TEAM.light.soft,TEAM.light.strong],dark:[TEAM.dark.soft,TEAM.dark.strong]},PRICE_COVERS={light:[TEAM.light.soft,TEAM.light.strong],dark:[TEAM.dark.coverSoft,TEAM.dark.coverStrong]};
 const darkSeatFill=c=>{const k=String(c).toLowerCase(),rank=context.priceRamp?.[k];if(rank!==undefined)return mixHex(...PRICE_SEATS[darkSeats?'dark':'light'],rank);return k===SEAT.picked||k===SEAT.focused?c:k==='#334155'?SEAT.locked[darkSeats?'dark':'light']:k==='#d4dde8'?(darkSeats?'#5a5a63':'#d4d4d8'):k==='#cbd3dd'?(darkSeats?'#7c7c86':'#b4b4bb'):darkSeats?TEAM.dark.strong:TEAM.light.strong;};
 /* 2026-11-29 the hover shade: a step lighter on the dark map and darker on the light one, except for a colour already near that end (the locked off-white on
    the dark map, the locked dark grey on the light one), which steps the other way, so a hovered seat or stretch always visibly changes */
 const hoverShade=hex=>{const n=parseInt(hex.slice(1),16),l=(.2126*(n>>16&255)+.7152*(n>>8&255)+.0722*(n&255))/255,up=l<.3?true:l>.75?false:darkSeats;return mixHex(hex,up?'#ffffff':'#000000',up?.28:.22);};
 const themeSeats=dark=>{darkSeats=!!dark;lockMesh.material.color.set(darkSeats?'#18181b':'#ffffff');};themeSeats(darkSeats);
 function paintSeat(s){if(!index.has(s.id))return;const i=index.get(s.id),selected=context.selected.has(s.id),focused=context.focused.has(s.id),accessible=s.accessible||s.da,disabled=context.disabled.has(s.id),raw=paint(s.id),key=String(raw).toLowerCase(),open=!selected&&!focused&&!disabled&&!context.locked.has(s.id)&&key!=='#d4dde8'&&key!=='#cbd3dd'&&key!=='#334155',exclusive=!!s.exclusive&&open&&!accessible,seatColor=exclusive?SEAT.exclusive:darkSeatFill(raw),fill=accessible&&!disabled&&!selected&&!focused?SEAT.wheelchair:seatColor;matrix(starMesh,i,s,exclusive&&!!seatRenderable[i],.7,.1);/* a seat that is moving into its new state (see pops) keeps the colour and size the movement gives it: a repaint in the middle of it must not snap the seat to its final look */
  /* 2026-11-29 a hovered seat, and every seat of the group a tap would pick with it, steps a shade lighter on the dark map and darker on the light one, so the whole pick reads at a glance */const lit=context.workspace==='buyer'&&(s.id===hoveredSeat||hoverUnit.has(s.id))&&(open||context.locked.has(s.id))&&/^#[0-9a-f]{6}$/i.test(fill)?hoverShade(fill):fill; /* 2026-11-29 locked seats too, the same as open ones */seatState[i]=selected||focused?3:open?1:context.locked.has(s.id)?2:0;seatOwnColour[i]=accessible&&!disabled?SEAT.wheelchair:seatColor;/* an accessible row's bar is the accessible seats' own yellow, so the row reads the same from afar as its seats do close up */rowsDirty=true;const popping=pops.get(s.id),before=lastFill[i];lastFill[i]=fill;if(popping&&popping.from===undefined&&before&&before!==fill)popping.from=before;if(!popping?.from)tint(seatMesh,i,lit);matrix(accessibleMesh,i,s,accessible&&!disabled&&!selected&&!!seatRenderable[i],1.14,.09);matrix(lockMesh,i,s,context.locked.has(s.id)&&!accessible&&!selected&&!!seatRenderable[i],.78,.1);if(!popping)matrix(checkMesh,i,s,context.workspace==='buyer'&&selected&&!!seatRenderable[i],.68,.12);const hover=s.id===hoveredSeat||hoverUnit.has(s.id)||context.workspace==='admin'&&context.scope==='row'&&map.seatById.get(hoveredSeat)?.rowId===s.rowId;if(!popping)matrix(rings,i,s,focused&&!selected,1.2,.11); /* 2026-11-29 no inner ring on a picked seat (the user prefers the plain seat with the dark gap inside the page's outer ring) */tint(rings,i,selected?SEAT.picked:SEAT.focused);matrix(hoverHalos,i,s,hover,accessible&&!selected?1.14*1.5:1.5,.07);tint(hoverHalos,i,seatColor);}
 function colorSeats(getColor,ids=null){paint=getColor;if(!seatDataReady){seatBuildIndex=0;invalidate();return;}const list=ids?[...ids].map(id=>map.seatById.get(id)).filter(Boolean):seats;for(const s of list)paintSeat(s);hoverHalos.visible=!!hoveredSeat;invalidate();}
 function colorSections(getColor){sectionPaint=getColor;for(const [id,s] of sections)for(const mesh of s.group.children)if(mesh.isMesh){mesh.material.color.set(getColor(id));if(id===hoveredSection)mesh.material.color.lerp(darkSeats?HOVER_LIFT:HOVER_SINK,darkSeats?.2:.14);}art?.setHover?.(hoveredSection,darkSeats);invalidate();} /* hover: the section's own colour, a step lighter on a dark map and a step darker on a light one (no other colour, no outline) */
 const HOVER_LIFT=new THREE.Color('#ffffff'),HOVER_SINK=new THREE.Color('#000000');
 /* the line takes the colour of the seats it joins (their own fill, so a price tier, a pick or a focus each give their own), pushed toward dark on a light map and toward light on a dark one so it always reads against the floor */
 function linkTone(picked){const fills=picked.map(s=>lastFill[index.get(s.id)]).filter(f=>typeof f==='string'&&/^#[0-9a-f]{6}$/i.test(f)),base=fills[0]||'#10ac92';return new THREE.Color(darkSeats?mixHex(base,'#ffffff',.55):mixHex(base,'#000000',.45)).toArray();}
 /* 2026-11-29 a link joins only seats that sit side by side in one row: picks with a gap (a sold seat between) are drawn as separate stretches, never one line across */
 function sideBySide(ids){const runs=[];const byRow=new Map();for(const id of ids){const s=map.seatById.get(id);if(!s)continue;const list=byRow.get(s.rowId)||[];list.push(id);byRow.set(s.rowId,list);}
  for(const [rowId,list] of byRow){const order=map.rowById?.get?.(rowId)?.seats||[],at=id=>order.indexOf(id);list.sort((x,y)=>at(x)-at(y));let run=[list[0]];for(let k=1;k<list.length;k++){const p=String(map.seatById.get(list[k-1])?.number??''),q=String(map.seatById.get(list[k])?.number??'');if(at(list[k])-at(list[k-1])===1&&(!/^\d+$/.test(p)||!/^\d+$/.test(q)||Math.abs(p-q)===1))run.push(list[k]);else{runs.push(run);run=[list[k]];}}runs.push(run);}
  return runs;}
 function updateLinks(){const units=context.workspace==='buyer'?[...groups]:[];if(context.workspace==='buyer'&&context.focused.size>1)units.push([...context.focused]);if(context.workspace==='buyer'&&hoveredSeat&&!rowLevel())units.push(getSeatUnit(hoveredSeat)); /* 2026-11-29 not from a distance: the lit stretch of the row bar is the hover there, with no link or count tag */const nextKey=JSON.stringify([units,hoveredSeat,rowLevel(),context.focused.size,Math.round(theta*50),units.map(u=>linkTone(u.map(id=>map.seatById.get(id)).filter(Boolean)))]);if(nextKey===linkKey)return;linkKey=nextKey;for(const badge of linkBadges)removeLabel(badge);linkBadges=[];const bars=[],tints=[],half=seatSize*.035;badgeTurn=Math.round(theta*50);for(const ids of units.flatMap(sideBySide)){const picked=ids.map(id=>map.seatById.get(id)).filter(Boolean),tone=linkTone(picked),positions=picked.map(s=>{const p=world(s.x,s.y);p.y=.15;return p;});
  /* the bar runs from the edge of one seat to the edge of the next, so it never lies across a seat's tick */
  for(let i=1;i<positions.length;i++){const p=positions[i-1],q=positions[i],d=q.clone().sub(p),len=d.length();if(len<1e-6)continue;d.multiplyScalar(1/len);const e=seatSize*.5;if(len<=e*2)continue;const a=p.clone().addScaledVector(d,e),b=q.clone().addScaledVector(d,-e),n=new THREE.Vector3(-d.z,0,d.x).multiplyScalar(half);bars.push(a.clone().add(n),a.clone().sub(n),b.clone().add(n),a.clone().sub(n),b.clone().sub(n),b.clone().add(n));for(let k=0;k<6;k++)tints.push(tone);}
  } /* 2026-11-29 no count tag ("2×", "4×"): the pick bar says how many; the lit seats say which */
  links.geometry.dispose();const geometry=new THREE.BufferGeometry().setFromPoints(bars);geometry.setAttribute('color',new THREE.Float32BufferAttribute(tints.flatMap(t=>t),3));links.geometry=geometry;links.visible=bars.length>0;invalidate();}
 function updatePairLinks(){const seen=new Set(),points=[];for(const seat of seats){const unit=getSeatUnit(seat.id);if(unit?.length!==2||unit.some(id=>!map.seatById.has(id)))continue;const key=[...unit].sort().join('|');if(seen.has(key))continue;seen.add(key);const first=map.seatById.get(unit[0]),second=map.seatById.get(unit[1]),a=world(first.x,first.y),b=world(second.x,second.y),direction=b.clone().sub(a),length=direction.length();if(length<=1e-6)continue;direction.multiplyScalar(1/length);a.addScaledVector(direction,Math.max(first.w,first.h)*scale*.52);b.addScaledVector(direction,-Math.max(second.w,second.h)*scale*.52);a.y=b.y=.13;points.push(a,b);}defaultPairCount=seen.size;pairLinks.geometry.dispose();pairLinks.geometry=new THREE.BufferGeometry().setFromPoints(points);pairLinks.visible=context.workspace==='buyer'&&points.length>0&&!document.body.classList.contains('host-mode');invalidate();} /* 2026-11-29 not under a host page: there the unit is the party size, so a party of 2 drew a line under every seat pair */
 /* a GA area with nothing on sale is not worth pointing at: no hover, no hand cursor, no card (and a tap does nothing, see buyer-navigation showSection) */
 const deadGA=id=>gaIds.has(id)&&!['available','nearly-sold-out','locked'].includes(lastAvailability[id]?.state);
 /* 2026-11-29 inside a host page any section with nothing on sale (sold out, or left out by a ticket type the page picked) takes no hover and no cursor, like a dead GA area */
 const deadSection=id=>!!id&&!!window.maps2d?.host?.active&&!gaIds.has(id)&&!!lastAvailability[id]&&!['available','nearly-sold-out','locked'].includes(lastAvailability[id]?.state);
 function hover(e){let h0=e&&hoverEnabled?(e.sectionId?{sectionId:e.sectionId}:hit(e.clientX,e.clientY)):null;if(h0&&!h0.seatId&&deadGA(h0.sectionId))h0=null;if(h0&&deadSection(h0.sectionId))h0=null;const h=h0,id=h?.seatId&&canInteractSeat(h.seatId)?h.seatId:null;const old=hoveredSeat;if(old!==id){hoveredSeat=id;const ids=new Set([old,id,...hoverUnit]);hoverUnit=new Set(id&&context.workspace==='buyer'?(rowLevel()?stretchOf(id):(getSeatUnit?.(id)||[id])):[]);for(const u of hoverUnit)ids.add(u);rowsDirty=true;if(context.workspace==='admin'&&context.scope==='row')for(const seatId of [old,id]){const s=map.seatById.get(seatId);if(s)for(const rid of map.rowById.get(s.rowId).seats)ids.add(rid);}colorSeats(paint,ids);updateLinks();}if(hoveredSection!==h?.sectionId){hoveredSection=h?.sectionId||null;colorSections(sectionPaint);}canvas.style.cursor=h?'pointer':'grab';onHover?.(h?{...h,seatId:id||undefined,clientX:e.clientX,clientY:e.clientY}:null);}
 const abort=new AbortController(),on=(name,fn,opts={})=>canvas.addEventListener(name,e=>{if(active)fn(e);},{signal:abort.signal,...opts}),pointers=new Map();let dragged=false,origin=null;
 // Drift. When a finger (or the mouse) lets go of the map mid-pan, the map keeps going the way it was moving and eases to a stop; a pinch does the same for zoom. The speed at
 // the moment of letting go is read from the last tenth of a second of movement. Touching the map again, the wheel, or any move the player makes itself stops it.
 let drift=null,pinchEnded=null,lastTap=null;const trail=[],pinchTrail=[],recent=(list,t)=>{while(list.length&&t-list[0].t>120)list.shift();return list;};
 const local=e=>{const b=canvas.getBoundingClientRect();return {x:(e.clientX-b.left)*width/b.width,y:(e.clientY-b.top)*height/b.height};};
 function handleWheel(e){if(!active||document.body.classList.contains('host-static'))return;drift=null;e.preventDefault();const p=local(e),delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?height:1);zoomBy(Math.exp(THREE.MathUtils.clamp(delta,-600,600)*.0013),p.x,p.y,false);onHover?.(null);}
 on('wheel',handleWheel,{passive:false});
 badgeLayer.addEventListener('wheel',handleWheel,{passive:false,signal:abort.signal});
 on('pointerdown',e=>{if(e.button!==0)return;drift=null;if(!pointers.size){dragged=false;origin=local(e);tween=null;minimapTarget=null;pendingHover=null;trail.length=0;pinchTrail.length=0;pinchEnded=null;}pointers.set(e.pointerId,local(e));canvas.setPointerCapture(e.pointerId);if(pointers.size>1)dragged=true;});
 on('pointermove',e=>{if(!pointers.has(e.pointerId)){if(e.pointerType==='mouse'){pendingHover={clientX:e.clientX,clientY:e.clientY};invalidate();}return;}if(document.body.classList.contains('host-static')){const q=local(e);if(Math.hypot(q.x-origin.x,q.y-origin.y)>8)dragged=true;return;} /* 2026-11-30 a phone page: no panning, a drag only means this is not a tap (the browser scrolls the page) */
  const before=[...pointers.values()],prev=pointers.get(e.pointerId),p=local(e);pointers.set(e.pointerId,p);if(pointers.size===2){move(pinchView(current,before,[...pointers.values()],width,height,seatSize*12,home[2]));dragged=true;trail.length=0;const [a,b]=[...pointers.values()];recent(pinchTrail,e.timeStamp).push({t:e.timeStamp,z:Math.log(current[2]),x:(a.x+b.x)/2,y:(a.y+b.y)/2});}else if(pointers.size===1){if(!dragged&&Math.hypot(p.x-origin.x,p.y-origin.y)<=4)return;const from=dragged?prev:origin;dragged=true;move([current[0]-(p.x-from.x)*current[2]/width,current[1]-(p.y-from.y)*current[3]/height,...current.slice(2)]);recent(trail,e.timeStamp).push({t:e.timeStamp,x:p.x,y:p.y});}onHover?.(null);});
 function finish(e,cancel=false){if(!pointers.has(e.pointerId))return;const pick=!cancel&&!dragged&&pointers.size===1;
  if(!cancel&&dragged&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   if(pointers.size===2){const z=recent(pinchTrail,e.timeStamp);if(z.length>1&&z[z.length-1].t>z[0].t){const last=z[z.length-1];pinchEnded={t:e.timeStamp,zv:THREE.MathUtils.clamp((last.z-z[0].z)/(last.t-z[0].t),-.006,.006),x:last.x,y:last.y};}}
   else if(pointers.size===1){
    if(pinchEnded&&e.timeStamp-pinchEnded.t<180){if(Math.abs(pinchEnded.zv)>.0002)drift={zv:pinchEnded.zv*.35,x:pinchEnded.x,y:pinchEnded.y,vx:0,vy:0,at:0};}
    else{const m=recent(trail,e.timeStamp);if(m.length>1&&m[m.length-1].t>m[0].t){const last=m[m.length-1],dt=last.t-m[0].t,vx=THREE.MathUtils.clamp((last.x-m[0].x)/dt,-4,4),vy=THREE.MathUtils.clamp((last.y-m[0].y)/dt,-4,4);if(Math.hypot(vx,vy)>.08)drift={vx,vy,zv:0,x:0,y:0,at:0};}}
    if(drift)invalidate();}}
  pointers.delete(e.pointerId);if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);if(cancel)dragged=true;if(pick){const at=local(e),twice=e.pointerType!=='mouse'&&lastTap&&e.timeStamp-lastTap.t<320&&Math.hypot(at.x-lastTap.x,at.y-lastTap.y)<32; /* a second tap in the same place, straight after the first, zooms in on that spot (the first tap has already done what a tap does) */
   if(twice){lastTap=null;zoomBy(.5,at.x,at.y,true);}else{lastTap={t:e.timeStamp,x:at.x,y:at.y};const h=hit(e.clientX,e.clientY);if(h?.seatId&&rowLevel()){onHover?.(null);zoomToRow(h.seatId);}else if(!h?.seatId||canInteractSeat(h.seatId)){onHover?.(null);onPick(h||{view});}}}origin=pointers.size?[...pointers.values()][0]:null;}
 on('pointerup',e=>finish(e));on('pointercancel',e=>finish(e,true));on('lostpointercapture',e=>finish(e,true));on('pointerleave',leaveHover);
 window.addEventListener('blur',()=>{pointers.clear();dragged=true;},{signal:abort.signal});
 function setAttributeIfChanged(node,name,value){if(node.getAttribute(name)!==value)node.setAttribute(name,value);}
 function setOpacity(node,value){if(node.style.opacity!==value)node.style.opacity=value;}
 function render(now){if(!active||disposed)return false;
  if(drift){if(pointers.size||tween||minimapTarget)drift=null;else{const dt=drift.at?Math.min(40,Math.max(1,now-drift.at)):16;drift.at=now;
    if(drift.zv){const w=THREE.MathUtils.clamp(current[2]*Math.exp(drift.zv*dt),seatSize*12,home[2]),h=w*height/width,stuck=w===current[2];current=[current[0]+drift.x/width*(current[2]-w),current[1]+drift.y/height*(current[3]-h),w,h];drift.zv*=Math.exp(-dt/170); /* a pinch carries on only a little: about a third of its speed, gone in a fifth of a second */if(stuck||Math.abs(drift.zv)<.00006)drift=null;}
    else{current=[current[0]-drift.vx*dt*current[2]/width,current[1]-drift.vy*dt*current[3]/height,current[2],current[3]];const fade=Math.exp(-dt/320);drift.vx*=fade;drift.vy*=fade;
     const [mx,mz]=spin(current[0]+current[2]/2,current[1]+current[3]/2,theta),out=mx<bounds.min.x||mx>bounds.max.x||mz<bounds.min.z||mz>bounds.max.z; /* it does not carry the map off the screen: once the middle of the view leaves the venue it stops */
     if(out||Math.hypot(drift.vx,drift.vy)<.012)drift=null;}
    setCamera();invalidate();}}const frameStarted=diagnosticSamples?performance.now():0,previousFrame=lastFrameAt;lastFrameAt=now;if(minimapTarget){const dt=Math.min(40,Math.max(1,now-minimapFrame||16)),k=1-Math.exp(-dt/65);minimapFrame=now;current[0]+=(minimapTarget[0]-current[0])*k;current[1]+=(minimapTarget[1]-current[1])*k;if(Math.hypot(minimapTarget[0]-current[0],minimapTarget[1]-current[1])<current[2]/Math.max(width,1)*.1){current[0]=minimapTarget[0];current[1]=minimapTarget[1];minimapTarget=null;}setCamera();}if(tween){const t=Math.min(1,(now-tween.start)/tween.duration),k=tween.inOut?1-Math.pow(1-t,3):cameraEase(t);if(tween.c0){theta=tween.th0+(tween.th1-tween.th0)*k;if(context.workspace==='buyer'&&context.selected.size&&seatDataReady){const keep=iconTurn;iconTurn=theta;for(const id of context.selected){const i=index.get(id),q=map.seatById.get(id);if(i!==undefined&&q)matrix(checkMesh,i,q,!!seatRenderable[i],.68,.12);}iconTurn=keep;}/* 2026-12-08 a picked seat's tick stays upright all through a turn of the map (the other icons wait for the end of it); it used to turn with the map and snap upright once the turn was over */const w=tween.from[2]+(tween.to[2]-tween.from[2])*k,h=w*height/width,[mx,mz]=spin(tween.c0[0]+(tween.c1[0]-tween.c0[0])*k,tween.c0[1]+(tween.c1[1]-tween.c0[1])*k,-theta);current=[mx-w/2,mz-h/2,w,h];if(t===1){const tt=tween.to,th=tt[2]*height/width;current=[tt[0],tt[1]+(tt[3]-th)/2,tt[2],th];theta=Math.atan2(Math.sin(tween.th1),Math.cos(tween.th1));if(Math.abs(theta)<1e-6)theta=0;if(iconTurn!==theta){iconTurn=theta;if(seatDataReady){for(let i=0;i<seats.length;i++)initializeSeat(i);hoverHalos.visible=!!hoveredSeat;}}}}else{const c=tween.from.map((n,i)=>n+(tween.to[i]-n)*k),ch=c[2]*height/width;current=[c[0],c[1]+(c[3]-ch)/2,c[2],ch];}setCamera();if(t===1)tween=null;}prepareSeatSlice();syncCamera();if(pendingHover){const e=pendingHover;pendingHover=null;hover(e);}const detailed=detail(),hideCovers=coversHidden();for(const {sprite} of gaCounts.values())sprite.visible=context.workspace==='admin';const mapBox=[cx+current[0]/scale,cy+current[1]/scale,current[2]/scale,current[3]/scale],artAnimating=art?.update(mapBox,width,height,hideCovers,now);updateSectionBadges(detailed);{const turned=theta?`rotate(${(-theta*180/Math.PI).toFixed(3)} ${cx} ${cy})`:'';if(turned!==turnedAs){turnedAs=turned;for(const g of turnGroups){if(turned)g.setAttribute('transform',turned);else g.removeAttribute('transform');}}// Row letters are one thing, drawn one way: text placed at each end of every row, upright whichever way the map is turned, shown whenever seats are
  // shown. They are sprites in the scene, so they stay upright and in place while the map turns.
  const show=detailed&&context.workspace==='buyer'&&view==='section'&&context.sectionId?'':'none'; // letters only for the section in focus: the rest of the map is faded, and letters on faded rows are noise
  if(rowGroup.visible!==(show===''))rowGroup.visible=show==='';if(authoredLetters&&authoredLetters.style.display!=='none')authoredLetters.style.display='none';}const picked=map.sectionById.get(context.sectionId),selected=map.sectionById.get(picked?.parent)||picked; /* a section inside a section (a wheelchair platform sold as WCW inside W) has no cover of its own: the outline and focus are its parent's, never the small hull around its seats */if(selected?.path&&selected.id!==outlinedId){ /* moving from one section to another: the old outline fades away where it was while the new one fades in, both eased, so the green does not jump */
   const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;if(outlinedId&&outline.getAttribute('d')&&!reduce){outlineGhost.setAttribute('d',outline.getAttribute('d'));for(const a of ['fill','stroke','stroke-width'])outlineGhost.setAttribute(a,outline.getAttribute(a)||'');outlineGhost.animate([{opacity:1},{opacity:0}],{duration:320,easing:'ease-in-out',fill:'forwards'});}
   if(!reduce)for(const node of [outline,underFill,underGlow])node.animate([{opacity:0},{opacity:1}],{duration:360,easing:'ease-in-out'});outlinedId=selected.id;}else if(!selected?.path)outlinedId=null;
  if(selected?.path){setAttributeIfChanged(outline,'d',selected.path);setAttributeIfChanged(underFill,'d',selected.path);setAttributeIfChanged(underGlow,'d',selected.path);}setOpacity(outline,selected?.path?'1':'0');setOpacity(underFill,selected?.path&&detailed?'1':'0');setOpacity(underGlow,selected?.path&&detailed&&!selected.ga?'1':'0');{const focus=context.workspace==='buyer'&&view==='section'&&selected?.path&&detailed?selected.id:null;if(!dimFocus&&focus&&!tween&&!pointers.size){const [mx,mz]=spin(current[0]+current[2]/2,current[1]+current[3]/2,theta),inside=b=>mx>=b.min.x&&mx<=b.max.x&&mz>=b.min.z&&mz<=b.max.z;let want=null;if(!inside(sections.get(focus).box)){let near=Infinity;for(const [id,{box,section}] of sections){if(section.ga||section.killed||!section.seats?.length||!inside(box))continue;const d=(mx-(box.min.x+box.max.x)/2)**2+(mz-(box.min.z+box.max.z)/2)**2;if(d<near){near=d;want=id;}}}if(want!==followWant){followWant=want;followSince=now;}if(want){if(now-followSince>220){followWant=null;sectionId=want;onPick({sectionId:want,follow:true});}else invalidate();}}else followWant=null;if(focus!==veiledFor){veiledFor=focus;if(focus)veil.setAttribute('d',selected.path);veil.style.opacity=focus?(dimFocus?'1':'.22'):'0';if(noWash)veil.style.display='none'; // neighbours stay readable right beside the section and fade out with distance
   showRowLetters(focus);}}/* 2026-12-04 a tapped GA area wears a light wash and a white edge: the team accent is the area's own colour, so its old fill showed nothing */setAttributeIfChanged(outline,'fill',selected?.ga?'rgba(255,255,255,.3)':detailed?'none':HL);setAttributeIfChanged(outline,'stroke',selected?.ga?'#fff':detailed?(darkSeats?hla(.7):HLD):'transparent');setAttributeIfChanged(veil,'fill',darkSeats?'#0b0b0d':'#f4f4f5');setAttributeIfChanged(underFill,'fill',darkSeats?'rgba(255,255,255,.07)':'rgba(5,27,53,.045)');setAttributeIfChanged(outline,'stroke-width',selected?.ga?'3':detailed?'2':'3');if((selected?.id||null)!==renderedIdentifierId){const label=selectedIdentifierArtwork(selected?.id);selectedIdentifier.replaceChildren(...(label?[label]:[]));renderedIdentifierId=selected?.id||null;}setOpacity(selectedIdentifier,selected?.path&&!detailed?'1':'0');const hoverPicked=map.sectionById.get(hoveredSection),hovering=map.sectionById.get(hoverPicked?.parent)||hoverPicked,nextHoverId=hovering?.path&&hovering.id!==selected?.id?hovering.id:null;if(nextHoverId!==renderedHoverId){setOpacity(hoverOutlines[hoverLayer],'0');if(nextHoverId){hoverLayer=1-hoverLayer;const incoming=hoverOutlines[hoverLayer];setAttributeIfChanged(incoming,'d',hovering.path);setAttributeIfChanged(incoming,'fill',detailed?'rgba(147,197,253,.14)':'rgba(255,255,255,.16)');setAttributeIfChanged(incoming,'stroke',detailed?'#93c5fd':'rgba(255,255,255,.62)');setAttributeIfChanged(incoming,'stroke-width',detailed?'2':'2.5');setOpacity(incoming,'1');}renderedHoverId=nextHoverId;}for(const hoverOutline of hoverOutlines){const flatHover=detailed&&!hovering?.ga;setAttributeIfChanged(hoverOutline,'fill','none');setAttributeIfChanged(hoverOutline,'stroke',flatHover?(darkSeats?hla(.45):hlda(.65)):'transparent');setAttributeIfChanged(hoverOutline,'stroke-width',flatHover?'2':'2.5');}
  // Picking a seat is acknowledged quietly: the seat settles up to its size from a touch smaller, on a spring with no bounce in it, its ring draws in a little, and a chosen seat's tick grows in. Letting a seat go has no movement.
  if(pops.size){for(const [id,pop] of pops){const s=map.seatById.get(id),i=index.get(id),q=Math.min(1,Math.max(0,(now-pop.at)/POP_MS));if(!s||i===undefined){pops.delete(id);continue;}
    if(q>=1||matchMedia('(prefers-reduced-motion: reduce)').matches){pops.delete(id);matrix(seatMesh,i,s,!isGA(s),1);paintSeat(s);continue;}
    // Quick and smooth: about a quarter of a second, eased at both ends, nothing overshoots. The seat settles up from a touch smaller while its colour fades over to the new one; the tick and the ring grow in with it.
    const soft=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);},left=1-soft(q),size=1-.04*left,tick=soft((q-.1)/.9),shown=!!seatRenderable[i],to=lastFill[i];
    if(pop.from&&to&&/^#[0-9a-f]{6}$/i.test(pop.from)&&/^#[0-9a-f]{6}$/i.test(to))tint(seatMesh,i,mixHex(pop.from,to,soft(q*1.4)));
    matrix(seatMesh,i,s,!isGA(s),size);matrix(checkMesh,i,s,context.workspace==='buyer'&&context.selected.has(id)&&shown,.68*(.5+.5*tick),.12);matrix(rings,i,s,context.focused.has(id)&&!context.selected.has(id),1.2+.1*left,.11);}
   if(pops.size)invalidate();}
  attributeWriter.flush();
 // Preserve the initial GPU upload; afterward opaque covers can occlude whole seat batches.
 seatLayerOccluded=deferSeats&&seatLayerReady&&!!art?.coversSeats();
 for(const mesh of seatMeshes)mesh.visible=seatDataReady&&!seatLayerOccluded&&(mesh!==hoverHalos||!!hoveredSeat);
 {const alpha=context.workspace==='buyer'&&seatDataReady&&(detail()||(!!art&&!art.coversSeats()))?Math.max(0,Math.min(1,(PICKABLE_SEAT_PX+.5-seatPx()))):0;rowMaterial.opacity=alpha;rowBars.visible=alpha>.01;if(rowBars.visible&&rowsDirty){paintRows();rowsDirty=false;}} // rows: solid below 9px seats, gone by 10px, so what shows and what a tap does switch together at 9.5px; they stay up while the section covers fade back in on a zoom out (else the bare single seats flashed under the half-faded covers)
 const glMoving=gl.update(width/current[2]);renderer.render(scene,camera);const seatsJustUploaded=seatDataReady&&!seatLayerReady;if(seatsJustUploaded)seatLayerReady=true;frames++;if(diagnosticSamples){diagnosticSamples[diagnosticFrameIndex++%diagnosticSamples.length]={time:performance.now(),gapMs:previousFrame&&now-previousFrame<1000?now-previousFrame:0,frameWorkMs:performance.now()-frameStarted};}const key=current.join('/')+'/'+theta;if(key!==lastKey){lastKey=key;onCameraChange?.();if(context.focused.size>1&&Math.round(theta*50)!==badgeTurn)updateLinks();}return !!minimapTarget||!!tween||!!artAnimating||glMoving||seatsJustUploaded||(seatBuildStarted&&!seatLayerReady);}
 resize();if(!deferSeats){for(let i=0;i<seats.length;i++)initializeSeat(i);seatBuildIndex=seats.length;}
 return selfApi={
  setActive(value){active=value;badgeLayer.style.visibility=value?'':'hidden';minimapTarget=null;gl.setVisible(value);art?.setVisible(value);pointers.clear();pendingHover=null;hoveredSeat=null;hoverUnit=new Set();hoveredSection=null;lastKey='';if(value){resize();invalidate();}},render,resize,sectionView,zoomBy,hit,
  /* the camera on a few seats (a host's picked seats): they sit in the middle of the screen, close enough to read the row, turned the way their section view turns, so the move from section to seats is a zoom, not a spin */
  seatsView(ids,span=16,instant=false,centre=false){lastSeatsView=ids;const list=(ids||[]).map(id=>seats[index.get(id)]).filter(Boolean);if(!list.length)return false;const sid=list[0].sectionId,s=sections.get(sid),angle=theta; /* 2026-12-08 picking seats never turns the map (it spun fast on seats in the opposite section); only a section tap turns it, in sectionView */view='section';sectionId=sid;
  /* 2026-11-29 a calm camera, as the ticket sites have it: when the picked seats can already be picked where they are (drawn big enough) the map does not
     re-centre, turn or zoom for them. Seats fully in the free part of the screen (clear of the page's bars and drawer): no movement at all. Partly outside: the
     least slide that brings them in, at the same zoom and angle. Only seats too small to pick, or too far to fit, get the full flight and framing below. (Tapping
     seats one by one used to re-centre the map on every tap, and a close zoom was pulled back out to the standard framing.) */
  if(!instant&&!centre&&context.workspace==='buyer'&&current&&seatSize/current[2]*width>=PICKABLE_SEAT_PX){const k0=current[2]/width,m=12;let a0=Infinity,a1=-Infinity,b0=Infinity,b1=-Infinity;
   for(const q of list){const p=world(q.x,q.y),[x,z]=spin(p.x,p.z,-theta),sx=(x-current[0])/k0,sy=(z-current[1])/k0,r=Math.max(q.w,q.h)*scale/k0*.8;a0=Math.min(a0,sx-r);a1=Math.max(a1,sx+r);b0=Math.min(b0,sy-r);b1=Math.max(b1,sy+r);}
   const L=safe.left+m,R=width-safe.right-m,T=safe.top+m,B=height-safe.bottom-m;
   if(a1-a0<=R-L&&b1-b0<=B-T){const dx=a0<L?a0-L:a1>R?a1-R:0,dy=b0<T?b0-T:b1>B?b1-B:0;
    if(!dx&&!dy){tween=null;lastTarget={box:limit([...current]),angle:theta};invalidate();return true;} /* tween=null: a section flight the bridge may have just started for these seats stops where it is */
    const to=[current[0]+dx*k0,current[1]+dy*k0,current[2],current[3]];lastTarget={box:limit(to),angle:theta};flyTo(to,theta,600);return true;}} /* 2026-12-08 the small slide to a tapped seat eases in and out over 600ms; the 320ms ease-out start read as a sudden jerk */
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;for(const q of list){const p=world(q.x,q.y),[x,z]=spin(p.x,p.z,-angle);x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);}const pad=seatSize*span,iw=Math.max(width*.6,width-safe.left-safe.right),ih=Math.max((height-safe.cut)*.6,height-safe.top-safe.bottom),k=Math.max((x1-x0+pad)/iw,(z1-z0+pad)/ih),w=k*width;const box=[(x0+x1)/2-(safe.left+iw/2)*k,(z0+z1)/2-(safe.top+ih/2)*k,w,w*height/width];lastTarget={box:limit(box),angle};if(instant&&Math.abs(angle-theta)<1e-3){tween=null;current=limit(box);setCamera();invalidate();}else flyTo(box,angle,550);return true;}, /* 2026-12-08 centring on picked seats eases in and out over 550ms; the 420ms ease-out start felt snappy */ /* 2026-11-29 a tap's flight to its seats starts at once and lands softly (ease-out, 420ms); the slow-start curve made a tap feel unanswered for its first tenth of a second */
  /** where the camera is against home and against the last place it was sent: atHome (the whole venue as it opened), away (moved off the seats or section it was sent to) */
  viewState(){if(tween)return {atHome:view==='overview',away:false,moving:true};const near=(a,b,t)=>Math.abs((a[0]+a[2]/2)-(b[0]+b[2]/2))<b[2]*.08&&Math.abs((a[1]+a[3]/2)-(b[1]+b[3]/2))<b[3]*.08&&Math.abs(a[2]-b[2])<b[2]*.12&&Math.abs(Math.atan2(Math.sin(theta-t),Math.cos(theta-t)))<.02;return {atHome:near(current,home,homeTheta),away:!!lastTarget&&!near(current,lastTarget.box,lastTarget.angle)};},
  /** the sections with any seat in the part of the map that can be seen (what a host page's overlays leave); empty while the map shows the whole venue */
  sectionsInView(){const k=current[2]/Math.max(width,1),vx0=current[0]+safe.left*k,vx1=current[0]+(width-safe.right)*k,vz0=current[1]+safe.top*k,vz1=current[1]+(height-safe.bottom)*k,inside=(x,z)=>{const [a,b]=spin(x,z,-theta);return a>=vx0&&a<=vx1&&b>=vz0&&b<=vz1;},out=new Set();for(const q of seats){if(out.has(q.sectionId))continue;const p=world(q.x,q.y);if(inside(p.x,p.z))out.add(q.sectionId);}for(const [id,{box}] of sections){if(out.has(id))continue;const c=box.getCenter(new THREE.Vector3());if(inside(c.x,c.z))out.add(id);}return [...out];}, /* a section counts as soon as any of its seats can be seen (or, with no seats, its middle) */
  /** back to the last seats or section the map was sent to */
  returnToTarget(){if(!lastTarget)return false;flyTo(lastTarget.box,lastTarget.angle,520);return true;},
  /** the room overlays take at each edge, in CSS px; the whole-venue view is fitted again into what is left */
  /* 2026-11-30 price pins: a host page can put a short text (the cheapest price) in each section's badge in place of its name; null puts the names back */
  setSectionLabels(map,tries=0){if(!labels.length){if(map&&tries<60)setTimeout(()=>this.setSectionLabels(map,tries+1),150);return;}for(const l of labels){const b=l.sprite.userData.badgeElement;if(!b)continue;if(b.dataset.origFull===undefined){b.dataset.origFull=b.dataset.full||'';b.dataset.origShort=b.dataset.short||'';}const t=map?.get?.(l.id);b.dataset.full=t||b.dataset.origFull;b.dataset.short=t||b.dataset.origShort;b.classList.toggle('is-priced',!!t);}lastKey='';invalidate();},
  setSafeArea(next){const n={top:+next?.top||0,right:+next?.right||0,bottom:+next?.bottom||0,left:+next?.left||0,cut:Math.min(+next?.cut||0,height*.9),fit:Math.max(0,Math.min(1.5,+next?.fit||0))};if(n.top===safe.top&&n.right===safe.right&&n.bottom===safe.bottom&&n.left===safe.left&&n.cut===safe.cut&&n.fit===safe.fit)return;const was=safe,mid=q=>q.top+(height-q.top-q.bottom)/2,aim=tween?[...tween.to]:null;safe=n;resize(); /* resize() drops a slide still gliding: the next one carries on from where that was headed, so a run of changes adds up */
   /* 2026-11-30 the room the page leaves changed (the phone drawer was dragged): a view of seats or a section keeps its zoom and only slides, so what was in focus stays in the middle of the room left; re-framing it re-zoomed the map and, with several changes in a row, made it jump about. The whole venue still re-fits its room. */
   if(view!=='overview'&&(lastSeatsView||(sectionId&&lastTarget))){if(n.left===was.left&&n.right===was.right&&n.fit===was.fit){const list=view==='section'&&lastSeatsView?lastSeatsView.map(id=>seats[index.get(id)]).filter(Boolean):[];
    if(list.length){/* the picked seats go to the middle of the room left, at the zoom they have: a slide to an absolute place, so a run of changes cannot add up wrong */
     let ax=0,az=0;for(const q of list){const p=world(q.x,q.y);ax+=p.x;az+=p.z;}ax/=list.length;az/=list.length;
     const [sx,sz]=spin(ax,az,-(tween&&Number.isFinite(tween.th1)?tween.th1:theta)),base=aim||current,k=base[2]/width,fx=n.left+(width-n.left-n.right)/2,fy=mid(n);
     move([sx-fx*k,sz-fy*k,base[2],base[3]],true,320);if(tween)tween.quiet=true;}
    else{const d=mid(was)-mid(n);if(Math.abs(d)>.5){const base=aim||current;move([base[0],base[1]+d*base[3]/height,base[2],base[3]],true,320);if(tween)tween.quiet=true;}}}else if(!tween){if(lastSeatsView)this.seatsView(lastSeatsView,16,true);else sectionView(sectionId,true);}}},
  captureView:()=>({values:[...current],view,sectionId,theta}),
  /* slide the map up or down the screen by a number of pixels, as one glide; it is not reported as camera travel, so cards on top stay put while it runs */ shift(dy,duration=380){const base=tween?.to||current;move([base[0],base[1]+dy*base[3]/height,base[2],base[3]],true,duration);if(tween)tween.quiet=true;},
   restoreView(saved){view=saved.view;sectionId=saved.sectionId;flyTo(saved.values,saved.theta||0,450);},
  reset(){lastSeatsView=null;lastTarget=null;view='overview';sectionId=null;flyTo(home,homeTheta,theta!==homeTheta?720:540);},
  setContext(next){if(!seatDataReady)seatBuildIndex=0;if(context.workspace!==next.workspace||context.scope!==next.scope){hoveredSeat=null;hoverUnit=new Set();hoveredSection=null;}const hadSelected=context.selected,hadFocused=context.focused;context={...context,...next,selected:new Set(next.selected),focused:new Set(next.focused),locked:new Set(next.locked),disabled:new Set(next.disabled||[])};
   /* a seat that has just been picked, chosen or let go gets a moment of movement (see the render loop) */
   if(seatDataReady&&context.workspace==='buyer'){const at=performance.now();for(const id of context.focused)if(!hadFocused.has(id)&&index.has(id))pops.set(id,{at,dir:1});for(const id of context.selected)if(!hadSelected.has(id)&&index.has(id))pops.set(id,{at,dir:1});if(pops.size)invalidate();}updateGA(next.allocated);updateAvailability(next.sectionAvailability||{});tierCovers();pairLinks.visible=context.workspace==='buyer'&&defaultPairCount>0;updateLinks();},
  colorSeats,colorSections,setGroupedSeats(units){groups=units||[];updatePairLinks();updateLinks();},setActiveSeat(){},setHoverEnabled(value){hoverEnabled=value;if(!value)hover(null);},
  // Show exactly this much of the map, centred here, at the current turn, with no easing and no zoom limit: the 3D flight drives the 2D map with this while the two are cross-fading.
  follow(mapX,mapY,mapWidth){const [sx,sz]=spin((mapX-cx)*scale,(mapY-cy)*scale,-theta),w=mapWidth*scale,h=w*height/width;if(![sx,sz,w,h].every(Number.isFinite)||w<=0)return;current=[sx-w/2,sz-h/2,w,h];tween=null;minimapTarget=null;setCamera();invalidate();},
  setTheme(dark){const d=MAP_ALWAYS_DARK||!!dark;themeCovers(d);artLabels?.setTheme(d);themeSeats(d);paintGA();linkKey='';updateLinks();tierKey='';tierCovers();colorSeats(paint);invalidate();},
  panScreen(dx,dy){move([current[0]-dx*current[2]/width,current[1]-dy*current[3]/height,...current.slice(2)],true);},
  panToMap(x,y,animate=true){const at=world(x,y),[tx,tz]=spin(at.x,at.z,-theta),p={x:tx,z:tz},target=[p.x-current[2]/2,p.z-current[3]/2,...current.slice(2)];if(!animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){if(!minimapTarget)minimapFrame=performance.now();minimapTarget=target;tween=null;invalidate();}else move(target,animate);},
  mapView:()=>{const [mx,mz]=spin((minimapTarget?.[0]??current[0])+current[2]/2,(minimapTarget?.[1]??current[1])+current[3]/2,theta);return {x:cx+mx/scale,y:cy+mz/scale,rotation:theta,ratio:current[2]/home[2],width:current[2]/scale,height:current[3]/scale,view,sectionId};},
  /** true while rows stand in for seats (the middle zoom): the page's seat card then shows the view and the price only */
  rowLevel:()=>rowLevel(),
  /** the seats lit by the hover now (close up: the seats a tap would pick; from a distance: the whole stretch), so the seat card can keep clear of all of them */
  hoveredUnit:()=>[...hoverUnit],
  projectSeat(id){syncCamera();const s=map.seatById.get(id);if(!s||(map.sectionById.get(s.sectionId)?.killed||map.sectionById.get(s.sectionId)?.convertedGA))return null;const p=world(s.x,s.y).project(camera),b=canvas.getBoundingClientRect();const x=b.left+(p.x+1)*b.width/2,y=b.top+(1-p.y)*b.height/2,radius=Math.max(s.w,s.h)*scale/current[2]*b.width/2;return {x,y,radius,inViewport:x+radius>=b.left&&x-radius<=b.right&&y+radius>=b.top&&y-radius<=b.bottom};},
  diagnostics:()=>{if(!diagnosticSamples)return null;const now=performance.now(),samples=diagnosticSamples.filter(sample=>sample&&now-sample.time<=5000),percentile=values=>{if(!values.length)return 0;const sorted=[...values].sort((a,b)=>a-b);return sorted[Math.min(sorted.length-1,Math.floor((sorted.length-1)*.95))];},gaps=samples.map(sample=>sample.gapMs).filter(value=>value>0),work=samples.map(sample=>sample.frameWorkMs),avg=values=>values.length?values.reduce((sum,value)=>sum+value,0)/values.length:0;return {windowSeconds:5,sampleCount:samples.length,fps:gaps.length?1000/avg(gaps):0,frameGapMs:{p95:percentile(gaps),max:Math.max(0,...gaps),over50:gaps.filter(value=>value>50).length,over100:gaps.filter(value=>value>100).length},frameWorkMs:{avg:avg(work),p95:percentile(work),max:Math.max(0,...work)},drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,canvas:{width:canvas.width,height:canvas.height,cssWidth:canvas.clientWidth,cssHeight:canvas.clientHeight,pixelRatio:renderer.getPixelRatio()},contextLost:diagnosticContext.isContextLost(),lastContextEvent:lastDiagnosticContextEvent,view,sectionId};},
  state:()=>({renderMode:'2d',sectionLabelStyle:'blue-badges',projection:'orthographic',rotationLocked:false,rotation:theta,view,sectionId,camera:camera.position.toArray(),target:[camera.position.x,0,camera.position.z],cameraMotion:tween&&!tween.quiet?{kind:'flat'}:null,seatInteraction:canPickSeats(),seatLayerReady,seatLayerOccluded,seatLayerDeferred:deferSeats,preparedSeatCount:seatBuildIndex,seatInstances:seats.length,seatSymbolScale:1,seatHoverHaloFilled:true,seatHoverRingScale:1.5,seatHoverRingOpacity:.25,defaultPairCount,dynamicSectionLabels:labels.filter(l=>l.dynamic).map(l=>({id:l.id,component:l.component,name:map.sectionById.get(l.id).name,visible:l.sprite.visible,placement:l.sprite.userData.labelPlacement,badgePixels:l.sprite.userData.badgePixels,bounds:l.sprite.userData.badgeBounds})),rowLabelCount:rowSprites.length,rowLabelsVisible:rowGroup.visible&&rowSprites.length>0,frames,drawCalls:renderer.info.render.calls,bufferPixels:canvas.width*canvas.height,...art?.state(),selectedSectionId:context.sectionId||null,hoveredSeatId:hoveredSeat,hoveredSection}),
  destroy(){disposed=true;abort.abort();if(diagnosticSamples){canvas.removeEventListener('webglcontextlost',onContextLost);canvas.removeEventListener('webglcontextrestored',onContextRestored);}gl.destroy();badgeResizeObserver.disconnect();badgeLayer.remove();artLabels?.destroy();art?.destroy();scene.traverse(o=>{o.geometry?.dispose();for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[])m.dispose();});for(const t of ownedTextures)t.dispose();}
 };
}
