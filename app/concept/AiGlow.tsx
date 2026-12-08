"use client";

import { useEffect, useRef } from "react";
import { Mesh, Program, Renderer, Triangle } from "ogl";

/* Edge light for "the AI is working", adapted from the 21st.dev "AI Glow Border" (honestui, ogl shader).
   Trimmed to what the pricing card needs: a comet of light circling the edge of its parent box while `active`,
   fading out when it turns false. The parent must be position:relative. The loop stops once the light has faded,
   and while off screen or in a hidden tab. */
const COLORS = ["#5b8cff", "#8b6bff", "#d46bff", "#ff6fae"].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
const FADE = 0.45; // seconds to fade in or out

const vertex = `#version 300 es
in vec2 position;
void main(){gl_Position=vec4(position,0.0,1.0);}`;

const fragment = `#version 300 es
precision highp float;
#define TAU 6.28318530718
uniform vec2 uResolution;
uniform vec2 uBoxHalf;
uniform float uRadius, uThickness, uBloom, uMargin, uTime, uWeight;
uniform vec3 uColors[4];
out vec4 fragColor;

float roundedBox(vec2 p, vec2 b, float r){vec2 q=abs(p)-b+r;return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r;}

// distance walked clockwise along one quadrant of the outline, from the top centre
float quadrantArc(vec2 q, vec2 b, float r){
  vec2 c=b-r; vec2 v=q-c; float corner=0.25*TAU*r;
  if(v.x<=0.0&&v.y<=0.0) return (b.y-q.y)<=(b.x-q.x)?q.x:c.x+corner+(c.y-q.y);
  if(v.x<=0.0) return q.x;
  if(v.y<=0.0) return c.x+corner+(c.y-q.y);
  return c.x+atan(v.x,v.y)*r;
}

vec3 palette(float t){
  float x=fract(t)*4.0; float i=floor(x); float f=smoothstep(0.0,1.0,fract(x));
  return mix(uColors[int(mod(i,4.0))],uColors[int(mod(i+1.0,4.0))],f);
}

float cometAt(float u,float head,float decay){
  float x=fract(head-u); if(x>0.5) x-=1.0;
  if(x<0.0) return exp(-(x*x)/(0.022*0.022));
  float fl=exp(-0.5*decay);
  return (exp(-x*decay)-fl)/(1.0-fl);
}

void main(){
  vec2 p=gl_FragCoord.xy-uResolution*0.5;
  vec2 b=max(uBoxHalf,vec2(1.0));
  float r=clamp(uRadius,0.0,min(b.x,b.y));
  float d=roundedBox(p,b,r);
  float quarter=(b.x-r)+0.25*TAU*r+(b.y-r);
  float s=quadrantArc(abs(p),b,r);
  float arc;
  if(p.x>=0.0&&p.y>=0.0) arc=s; else if(p.x>=0.0) arc=2.0*quarter-s; else if(p.y<0.0) arc=2.0*quarter+s; else arc=4.0*quarter-s;
  float u=arc/(4.0*quarter);
  float head=fract(uTime*0.11);
  float comet=cometAt(u,head,6.5)+0.35*cometAt(u,fract(head+0.5),9.0);
  vec3 color=palette(u+uTime*0.03);
  float energy=clamp(comet*uWeight,0.0,1.2);
  float halfLine=max(uThickness,0.5)*0.5;
  float line=1.0-smoothstep(halfLine,halfLine+1.2,abs(d));
  float outside=max(d,0.0), inside=max(-d,0.0);
  float outer=exp(-outside/max(uBloom*0.4,0.5))*(1.0-smoothstep(uMargin*0.7,uMargin,outside));
  float inner=exp(-inside/max(uBloom*0.12,0.5));
  float glow=(d>0.0?outer:inner)*0.9;
  float alpha=clamp((line*0.3+glow)*energy,0.0,1.0);
  vec3 tint=mix(color,vec3(1.0),0.22*line*clamp(energy,0.0,1.0));
  fragColor=vec4(tint*alpha,alpha);
}`;

export default function AiGlow({ active, radius = 28, bloom = 130, thickness = 2, speed = 1.6 }: { active: boolean; radius?: number; bloom?: number; thickness?: number; speed?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const activeRef = useRef(active);
  const kick = useRef<() => void>(() => {});
  const margin = Math.ceil(bloom * 1.4 + thickness + 2);

  useEffect(() => {
    activeRef.current = active;
    kick.current();
  }, [active]);

  useEffect(() => {
    const host = box.current;
    if (!host) return;
    let renderer: Renderer;
    try {
      renderer = new Renderer({ webgl: 2, alpha: true, premultipliedAlpha: true, antialias: false, depth: false, dpr: Math.min(window.devicePixelRatio || 1, 2) });
    } catch {
      return; // no WebGL2: the card simply has no glow
    }
    const gl = renderer.gl;
    gl.clearColor(0, 0, 0, 0);
    const canvas = gl.canvas as HTMLCanvasElement;
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "width:100%;height:100%;display:block";
    host.appendChild(canvas);

    const dpr = renderer.dpr;
    const geometry = new Triangle(gl);
    const program = new Program(gl, {
      vertex, fragment, transparent: true, depthTest: false, depthWrite: false,
      uniforms: {
        uResolution: { value: new Float32Array([1, 1]) },
        uBoxHalf: { value: new Float32Array([1, 1]) },
        uRadius: { value: radius * dpr },
        uThickness: { value: thickness * dpr },
        uBloom: { value: bloom * dpr },
        uMargin: { value: margin * dpr },
        uTime: { value: 0 },
        uWeight: { value: 0 },
        uColors: { value: COLORS.flat() },
      },
    });
    const mesh = new Mesh(gl, { geometry, program });
    const u = program.uniforms as Record<string, { value: number | Float32Array }>;
    const draw = () => renderer.render({ scene: mesh });
    const setSize = () => {
      const r = host.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      renderer.setSize(w, h);
      (u.uResolution.value as Float32Array).set([gl.drawingBufferWidth, gl.drawingBufferHeight]);
      (u.uBoxHalf.value as Float32Array).set([Math.max(1, (w / 2 - margin) * dpr), Math.max(1, (h / 2 - margin) * dpr)]);
      draw();
    };
    const ro = new ResizeObserver(setSize);
    ro.observe(host);
    setSize();

    let raf = 0, onScreen = true, last = performance.now(), time = 0, weight = 0;
    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      time += dt * speed;
      weight += ((activeRef.current ? 1 : 0) - weight) * Math.min(1, (dt / FADE) * 2.2);
      u.uTime.value = time;
      u.uWeight.value = weight;
      draw();
      if (!activeRef.current && weight < 0.002) { u.uWeight.value = 0; draw(); raf = 0; return; }
      raf = requestAnimationFrame(step);
    };
    const start = () => {
      if (raf || !onScreen || document.hidden || (!activeRef.current && weight < 0.002)) return;
      last = performance.now();
      raf = requestAnimationFrame(step);
    };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    kick.current = start;
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; onScreen ? start() : stop(); });
    io.observe(host);
    const vis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", vis);
    start();

    return () => {
      stop();
      kick.current = () => {};
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", vis);
      program.remove();
      geometry.remove();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    };
  }, [radius, bloom, thickness, speed, margin]);

  // sits exactly over the card; the canvas extends `margin` px beyond it so the bloom can fade (the card clips it)
  return <div ref={box} aria-hidden="true" style={{ position: "absolute", inset: -margin, pointerEvents: "none", zIndex: 2 }} />;
}
