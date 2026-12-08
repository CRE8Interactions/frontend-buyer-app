"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

/* Range slider: two round thumbs choose a range. Each thumb follows its value on a spring, and the value bubble above it leans with the thumb's speed.
   Closer than a bubble's width, the two bubbles melt into one centred bubble that shows the whole range. Ported from the "Range slider" motion
   component with the same springs: thumbs 260 stiffness / 24 damping, the merge 300 / 26, sub-stepped four times a frame, a frame never longer than 1/30 s.
   Only transform and opacity animate (written straight to the elements, no React state per frame) and the loop sleeps once everything has settled.
   Reduced motion keeps the springs but critically damps them (no overshoot). The thumbs are real sliders: arrows step, PageUp/PageDown by ten,
   Home/End jump to the bounds. Colours are the foreground on the background, so it reads in light and dark. */

type Spring = { x: number; v: number; t: number; k: number; c: number }
const spring = (x: number, k: number, c: number): Spring => ({ x, v: 0, t: x, k, c })
const stepSpring = (s: Spring, dt: number) => { const a = -s.k * (s.x - s.t) - s.c * s.v; s.v += a * dt; s.x += s.v * dt }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** the thumbs never get closer than this many pixels, whatever the track width */
const MIN_GAP_PX = 34

type RangeSliderProps = Omit<React.ComponentProps<"div">, "onChange" | "defaultValue"> & {
  min: number
  max: number
  step?: number
  /** the range, [low, high] */
  value: [number, number]
  /** called while a thumb moves, with the snapped values it is heading for */
  onValueChange?: (value: [number, number]) => void
  /** how a value reads in the bubbles */
  format?: (value: number) => string
  /** names for the two thumbs, spoken by screen readers */
  labels?: [string, string]
  disabled?: boolean
}

function RangeSlider({ min, max, step = 1, value, onValueChange, format = (v) => String(v), labels = ["Lowest", "Highest"], disabled = false, className, ...props }: RangeSliderProps) {
  const area = React.useRef<HTMLDivElement>(null)
  const fill = React.useRef<HTMLSpanElement>(null)
  const thumbA = React.useRef<HTMLDivElement>(null)
  const thumbB = React.useRef<HTMLDivElement>(null)
  const tipA = React.useRef<HTMLSpanElement>(null)
  const tipB = React.useRef<HTMLSpanElement>(null)
  const tipM = React.useRef<HTMLSpanElement>(null)
  const reduce = React.useRef(false)
  const springs = React.useRef({ a: spring(value[0], 260, 24), b: spring(value[1], 260, 24), m: spring(0, 300, 26) })
  const drag = React.useRef<"a" | "b" | null>(null)
  const raf = React.useRef(0)
  const last = React.useRef(0)
  const live = React.useRef({ min, max, step, format, onValueChange })
  live.current = { min, max, step, format, onValueChange }
  const range = Math.max(1e-9, max - min)

  const snap = (v: number) => clamp(Math.round((v - live.current.min) / live.current.step) * live.current.step + live.current.min, live.current.min, live.current.max)
  const gapV = () => Math.max(live.current.step, (MIN_GAP_PX / Math.max(1, area.current?.clientWidth ?? 1)) * (live.current.max - live.current.min))

  const render = () => {
    const el = area.current
    if (!el) return
    const { a, b, m } = springs.current
    const { min: lo, max: hi, format: fmt } = live.current
    const w = el.clientWidth, span = Math.max(1e-9, hi - lo)
    const xa = ((a.x - lo) / span) * w, xb = ((b.x - lo) / span) * w
    if (thumbA.current) { thumbA.current.style.transform = `translateX(${xa.toFixed(2)}px)`; thumbA.current.setAttribute("aria-valuenow", String(Math.round(a.x))) }
    if (thumbB.current) { thumbB.current.style.transform = `translateX(${xb.toFixed(2)}px)`; thumbB.current.setAttribute("aria-valuenow", String(Math.round(b.x))) }
    if (fill.current) { fill.current.style.left = `${xa.toFixed(2)}px`; fill.current.style.width = `${Math.max(0, xb - xa).toFixed(2)}px` }
    const ta = tipA.current, tb = tipB.current, tm = tipM.current
    if (!ta || !tb || !tm) return
    const va = fmt(snap(a.x)), vb = fmt(snap(b.x))
    if (ta.textContent !== va) ta.textContent = va
    if (tb.textContent !== vb) tb.textContent = vb
    const both = `${va} – ${vb}`
    if (tm.textContent !== both) tm.textContent = both
    // the two bubbles become one when the thumbs are closer than their widths
    m.t = xb - xa < (ta.offsetWidth + tb.offsetWidth) / 2 + 8 ? 1 : 0
    const mm = clamp(m.x, 0, 1), mid = (xa + xb) / 2
    const tipAt = (tip: HTMLElement, x: number, vel: number, o: number, sc: number) => {
      const tilt = clamp(((vel / span) * w) * -0.02, -12, 12)
      tip.style.opacity = o.toFixed(3)
      const tw = tip.offsetWidth, at = clamp(x - tw / 2, -14, w + 14 - tw) // a bubble at the end of the bar leans inward, so the panel never cuts it
      tip.style.transform = `translateX(${at.toFixed(2)}px) rotate(${tilt.toFixed(2)}deg) scale(${sc.toFixed(3)})`
    }
    tipAt(ta, xa + (mid - xa) * mm, a.v, 1 - mm, 1 - 0.2 * mm)
    tipAt(tb, xb + (mid - xb) * mm, b.v, 1 - mm, 1 - 0.2 * mm)
    tipAt(tm, mid, (a.v + b.v) / 2, mm, 0.8 + 0.2 * mm)
  }

  const settled = () => Object.values(springs.current).every((s) => Math.abs(s.x - s.t) < 0.005 * (s === springs.current.m ? 1 : range / 1000) && Math.abs(s.v) < 0.01 * (s === springs.current.m ? 1 : range / 1000))
  const tick = (now: number) => {
    const dt = Math.min((now - (last.current || now)) / 1000, 1 / 30)
    last.current = now
    for (let i = 0; i < 4; i++) { stepSpring(springs.current.a, dt / 4); stepSpring(springs.current.b, dt / 4); stepSpring(springs.current.m, dt / 4) }
    render()
    if (drag.current || !settled()) raf.current = requestAnimationFrame(tick)
    else { raf.current = 0; last.current = 0; for (const s of Object.values(springs.current)) { s.x = s.t; s.v = 0 } render() }
  }
  const kick = () => { if (!raf.current) { last.current = 0; raf.current = requestAnimationFrame(tick) } }

  React.useEffect(() => {
    reduce.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const sp = springs.current
    for (const s of [sp.a, sp.b]) s.c = reduce.current ? 2 * Math.sqrt(s.k) : 24
    sp.m.c = reduce.current ? 2 * Math.sqrt(sp.m.k) : 26
    const el = area.current
    const ro = el && typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { render(); kick() }) : null
    if (el && ro) ro.observe(el)
    render(); kick()
    return () => { ro?.disconnect(); cancelAnimationFrame(raf.current); raf.current = 0 }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // the page changed the range (a clear, a preset): the thumbs glide there
  React.useEffect(() => {
    if (drag.current) return
    springs.current.a.t = clamp(value[0], min, max)
    springs.current.b.t = clamp(value[1], min, max)
    kick()
  }, [value[0], value[1], min, max]) // eslint-disable-line react-hooks/exhaustive-deps

  const emit = () => live.current.onValueChange?.([snap(springs.current.a.t), snap(springs.current.b.t)])
  const setThumb = (which: "a" | "b", v: number) => {
    const { a, b } = springs.current
    const g = gapV()
    const next = which === "a" ? snap(Math.min(v, b.t - g)) : snap(Math.max(v, a.t + g))
    const s = which === "a" ? a : b
    if (next === s.t) return
    s.t = next
    emit(); kick()
  }
  const valueAt = (clientX: number) => {
    const r = area.current!.getBoundingClientRect()
    return live.current.min + clamp((clientX - r.left) / r.width, 0, 1) * (live.current.max - live.current.min)
  }
  const start = (which: "a" | "b", el: HTMLElement, e: React.PointerEvent) => { if (disabled) return; drag.current = which; el.setPointerCapture(e.pointerId); kick() }
  const move = (which: "a" | "b", e: React.PointerEvent) => { if (drag.current === which) setThumb(which, valueAt(e.clientX)) }
  const end = (which: "a" | "b") => { if (drag.current === which) { drag.current = null; kick() } }
  const key = (which: "a" | "b", e: React.KeyboardEvent) => {
    if (disabled) return
    const { step: st, min: lo, max: hi } = live.current
    const cur = (which === "a" ? springs.current.a : springs.current.b).t
    const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? st : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -st : e.key === "PageUp" ? st * 10 : e.key === "PageDown" ? -st * 10 : 0
    if (e.key === "Home") { e.preventDefault(); setThumb(which, which === "a" ? lo : (springs.current.a.t + gapV())); return }
    if (e.key === "End") { e.preventDefault(); setThumb(which, which === "b" ? hi : (springs.current.b.t - gapV())); return }
    if (!d) return
    e.preventDefault()
    setThumb(which, cur + d)
  }
  // a press on the bar moves the nearer thumb there and carries on as a drag
  const barDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.bar) return
    const v = valueAt(e.clientX), { a, b } = springs.current
    const which = Math.abs(v - a.t) <= Math.abs(v - b.t) ? "a" : "b"
    const el = (which === "a" ? thumbA : thumbB).current!
    start(which, el, e); setThumb(which, v)
  }

  const thumbClass = "absolute left-0 top-0 -ml-3.5 size-7 cursor-grab touch-none rounded-full border-0 bg-h-foreground p-0 outline-none will-change-transform active:cursor-grabbing focus-visible:h-focus-ring data-[disabled=true]:cursor-default"
  const tipClass = "pointer-events-none absolute bottom-10 left-0 origin-[50%_100%] whitespace-nowrap rounded-[10px] bg-h-foreground px-2.5 py-1 text-sm font-bold text-h-background tabular-nums will-change-[transform,opacity]"
  return (
    <div data-slot="range-slider" data-disabled={disabled || undefined} className={cn("w-full px-3.5 pt-12 data-[disabled]:h-status-disabled", className)} {...props}>
      <div ref={area} className="relative h-7 touch-none" onPointerDown={barDown}>
        <span ref={tipA} aria-hidden className={tipClass} />
        <span ref={tipB} aria-hidden className={tipClass} />
        <span ref={tipM} aria-hidden className={cn(tipClass, "opacity-0")} />
        <div data-bar className="absolute inset-x-0 top-3 h-1 rounded-sm bg-h-foreground/15"><span ref={fill} data-bar className="absolute top-0 h-1 rounded-sm bg-h-foreground" /></div>
        <div ref={thumbA} role="slider" tabIndex={disabled ? -1 : 0} aria-label={labels[0]} aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.round(value[0])} aria-orientation="horizontal" aria-disabled={disabled || undefined} data-disabled={disabled || undefined} className={thumbClass}
          onPointerDown={(e) => start("a", e.currentTarget, e)} onPointerMove={(e) => move("a", e)} onPointerUp={() => end("a")} onPointerCancel={() => end("a")} onKeyDown={(e) => key("a", e)} />
        <div ref={thumbB} role="slider" tabIndex={disabled ? -1 : 0} aria-label={labels[1]} aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.round(value[1])} aria-orientation="horizontal" aria-disabled={disabled || undefined} data-disabled={disabled || undefined} className={thumbClass}
          onPointerDown={(e) => start("b", e.currentTarget, e)} onPointerMove={(e) => move("b", e)} onPointerUp={() => end("b")} onPointerCancel={() => end("b")} onKeyDown={(e) => key("b", e)} />
      </div>
    </div>
  )
}

export { RangeSlider }
export type { RangeSliderProps }
