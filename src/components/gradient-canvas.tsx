import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { ASPECTS, MAX_POINTS, type MeshPoint, type MeshState } from "@/lib/mesh"
import { animatedPoints, render } from "@/lib/renderer"
import { cn } from "@/lib/utils"

type Props = {
  state: MeshState
  selectedId: string | null
  showHandles: boolean
  onSelect: (id: string | null) => void
  onDragStart: () => void
  onMove: (id: string, x: number, y: number) => void
  onAdd: (x: number, y: number) => void
  timeRef: React.RefObject<number>
}

export function GradientCanvas({ state, selectedId, showHandles, onSelect, onDragStart, onMove, onAdd, timeRef }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [error, setError] = useState<string | null>(null)
  const [, setTick] = useState(0)
  const stateRef = useRef(state)
  stateRef.current = state

  // fit the canvas into the available area while keeping the aspect ratio
  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const { w: aw, h: ah } = ASPECTS[state.aspect]
    const fit = () => {
      const r = el.getBoundingClientRect()
      const ratio = aw / ah
      let w = r.width
      let h = w / ratio
      if (h > r.height) {
        h = r.height
        w = h * ratio
      }
      setBox({ w: Math.floor(w), h: Math.floor(h) })
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [state.aspect])

  // size the backing store
  useEffect(() => {
    const c = canvasRef.current
    if (!c || !box.w) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    c.width = Math.round(box.w * dpr)
    c.height = Math.round(box.h * dpr)
  }, [box])

  // static render
  useEffect(() => {
    const c = canvasRef.current
    if (!c || !box.w || state.animate) return
    try {
      render(c, state, timeRef.current)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [state, box, timeRef])

  // animation loop
  useEffect(() => {
    if (!state.animate) {
      return
    }
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      const s = stateRef.current
      timeRef.current += dt * (0.1 + s.speed * 1.4)
      const c = canvasRef.current
      if (c && c.width) render(c, s, timeRef.current)
      setTick((t) => (t + 1) % 1e6) // keeps handles in sync with drifting points
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [state.animate, timeRef])

  const toRel = (e: { clientX: number; clientY: number }) => {
    const r = boxRef.current!.getBoundingClientRect()
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    }
  }

  const startDrag = (e: React.PointerEvent, p: MeshPoint) => {
    e.stopPropagation()
    e.preventDefault()
    onSelect(p.id)
    onDragStart()
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const { x, y } = toRel(ev)
      onMove(p.id, x, y)
    }
    const up = () => {
      target.removeEventListener("pointermove", move)
      target.removeEventListener("pointerup", up)
      target.removeEventListener("pointercancel", up)
    }
    target.addEventListener("pointermove", move)
    target.addEventListener("pointerup", up)
    target.addEventListener("pointercancel", up)
  }

  const shown = animatedPoints(state, state.animate ? timeRef.current : 0)

  return (
    <div ref={wrapRef} className="flex size-full items-center justify-center">
      <div
        ref={boxRef}
        className="relative overflow-hidden rounded-xl shadow-2xl ring-1 ring-black/10 dark:ring-white/10"
        style={{ width: box.w, height: box.h, background: state.background }}
        onPointerDown={() => onSelect(null)}
        onDoubleClick={(e) => {
          if (state.points.length >= MAX_POINTS) return
          const { x, y } = toRel(e)
          onAdd(x, y)
        }}
      >
        <canvas ref={canvasRef} className="absolute inset-0 size-full" />
        {error && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80 p-6 text-center text-sm">
            {error}
          </div>
        )}
        {showHandles &&
          shown.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-label={`Color point ${p.color}`}
              onPointerDown={(e) => startDrag(e, state.points.find((q) => q.id === p.id)!)}
              onDoubleClick={(e) => e.stopPropagation()}
              className={cn(
                "absolute size-6 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-full border-[3px] border-white shadow-[0_2px_10px_rgba(0,0,0,0.35)] transition-[box-shadow,transform] active:cursor-grabbing",
                selectedId === p.id && "scale-125 ring-2 ring-black/60 ring-offset-2 ring-offset-white"
              )}
              style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, background: p.color }}
            />
          ))}
      </div>
    </div>
  )
}
