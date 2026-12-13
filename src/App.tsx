import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Check, Monitor, Moon, Redo2, RefreshCcw, Sun, Undo2 } from "lucide-react"
import { type ExportFormat, PropertiesPanel } from "@/components/properties-panel"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useHistory } from "@/hooks/use-history"
import { useTheme } from "@/hooks/use-theme"
import { MAX_COLORS, type MeshState, decodeState, defaultState, encodeState, moveShape, shapeCenter, shuffleShapes, withStyle } from "@/lib/mesh"
import { StyleToolbar } from "@/components/style-toolbar"
import { buildSVG } from "@/lib/render"

const MIN_SCALE = 0.02
const MAX_SCALE = 4
/** Shader style preview: rendered at most this large on the long side, then scaled by the browser. */
const PREVIEW_SHADER_MAX = 2048

function initialState(): MeshState {
  const fromHash = window.location.hash.slice(1)
  return (fromHash && decodeState(fromHash)) || defaultState()
}

export default function App() {
  const { state, set, checkpoint, undo, redo, canUndo, canRedo } = useHistory<MeshState>(initialState)
  const [adjust, setAdjust] = useState(false)
  const [format, setFormat] = useState<ExportFormat>("png")
  const [helpOpen, setHelpOpen] = useState(false)
  // zoom: null = "zoom to fit", otherwise the absolute display scale (1 = 100 %)
  const [zoom, setZoom] = useState<number | null>(null)
  const [fitScale, setFitScale] = useState(0.3)
  const scale = zoom ?? fitScale
  const patch = useCallback((p: Partial<MeshState>, record = true) => set((s) => ({ ...s, ...p }), record), [set])

  const zoomBy = useCallback(
    (factor: number) => setZoom((z) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, (z ?? fitScale) * factor))),
    [fitScale]
  )
  const zoomTo = useCallback((pct: number | "fit") => setZoom(pct === "fit" ? null : pct / 100), [])

  // a new canvas size starts fitted again, like selecting a frame in Figma
  useEffect(() => setZoom(null), [state.width, state.height])

  // share link: the URL always holds the current gradient
  useEffect(() => {
    const t = setTimeout(() => {
      history.replaceState(null, "", `#${encodeState(state)}`)
    }, 250)
    return () => clearTimeout(t)
  }, [state])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea")) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault()
        redo()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [undo, redo])

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <Header undo={undo} redo={redo} canUndo={canUndo} canRedo={canRedo} />
      {/* canvas background runs behind the floating panel, like in Figma */}
      <div className="flex min-h-0 flex-1 flex-col bg-muted/60 bg-[radial-gradient(circle,color-mix(in_oklab,var(--muted-foreground)_35%,transparent)_1px,transparent_1px)] [background-size:16px_16px] md:flex-row">
        <div className="relative flex min-h-0 min-w-0 flex-1">
          <Workspace
            state={state}
            adjust={adjust}
            scale={scale}
            onFitScale={setFitScale}
            zoomBy={zoomBy}
            onRandom={() => set((s) => shuffleShapes(s))}
            onDragStart={checkpoint}
            onMove={(id, x, y) => set((s) => ({ ...s, shapes: s.shapes.map((sh) => (sh.id === id ? moveShape(sh, x, y) : sh)) }), false)}
          />
          <StyleToolbar value={state.style} onChange={(style) => set((s) => withStyle(s, style))} className="absolute bottom-4 left-1/2 -translate-x-1/2" />
        </div>
        <div className="h-[46dvh] shrink-0 p-3 pt-0 md:h-auto md:w-[332px] md:pt-3 md:pl-0">
          <PropertiesPanel
            state={state}
            set={set}
            patch={patch}
            checkpoint={checkpoint}
            adjust={adjust}
            setAdjust={setAdjust}
            zoomPct={scale * 100}
            zoomBy={zoomBy}
            zoomTo={zoomTo}
            format={format}
            setFormat={setFormat}
            onHelp={() => setHelpOpen(true)}
          />
        </div>
      </div>
      <InfoDialog open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------

function Header({ undo, redo, canUndo, canRedo }: { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean }) {
  const { theme, setTheme } = useTheme()
  const themes = [
    { value: "light", label: "Light", Icon: Sun },
    { value: "dark", label: "Dark", Icon: Moon },
    { value: "system", label: "System", Icon: Monitor },
  ] as const
  return (
    <header className="flex h-16 shrink-0 items-center gap-1.5 border-b px-3 sm:gap-2 sm:px-5">
      <a href="./" className="mr-1 flex items-center gap-2" aria-label="Mesh Gradient Generator">
        <img src="./favicon.svg" alt="" className="size-9 rounded-xl" />
        <span className="hidden text-sm font-semibold tracking-tight sm:inline">Mesh Gradient</span>
      </a>

      <div className="ml-auto flex items-center gap-1">
        <IconButton label="Undo (⌘Z)" onClick={undo} disabled={!canUndo}>
          <Undo2 />
        </IconButton>
        <IconButton label="Redo (⇧⌘Z)" onClick={redo} disabled={!canRedo}>
          <Redo2 />
        </IconButton>
        <div className="mx-1 h-6 w-px bg-border" />
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Theme" className="relative">
                  {/* sun in light mode, moon in dark mode (also when "system" resolves to it) */}
                  <Sun className="scale-100 rotate-0 transition-transform dark:scale-0 dark:-rotate-90" />
                  <Moon className="absolute scale-0 rotate-90 transition-transform dark:scale-100 dark:rotate-0" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>Theme</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="w-36">
            {themes.map(({ value, label, Icon }) => (
              <DropdownMenuItem key={value} onClick={() => setTheme(value)}>
                <Icon /> {label}
                {theme === value && <Check className="ml-auto" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}

function InfoDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mesh Gradient Generator</DialogTitle>
          <DialogDescription>
            Create unique mesh &amp; fluid gradients, add noise and customise their colors in seconds. Free, open source, no
            login and no watermark.
          </DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>
            Pick <b className="text-foreground">Mesh</b>, <b className="text-foreground">Flow</b> or <b className="text-foreground">Shader</b> in the
            toolbar under the canvas; <b className="text-foreground">Random</b> shuffles the color positions (a new frame for the Shader).
          </li>
          <li>Fill: pick presets, randomize, add up to {MAX_COLORS} colors, hide them with the eye or change their opacity.</li>
          <li>
            Tick <b className="text-foreground">Adjust color position</b> and drag the points on the canvas.
          </li>
          <li>Drag a field's label (W, H, Intensity, Blur …) left or right to scrub its value; arrow keys step, Shift ×10.</li>
          <li>
            Zoom with <b className="text-foreground">⌘ / ⇧ + scroll wheel</b> (or pinch), or from the zoom menu at the top of the panel.
          </li>
          <li>The URL is a share link: it holds the current gradient.</li>
        </ul>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Workspace / canvas
// ---------------------------------------------------------------------------

const PAD_X = 96
const PAD_Y = 220 // room for the Random button and the style toolbar below the canvas

function Workspace({
  state,
  adjust,
  scale,
  onFitScale,
  zoomBy,
  onRandom,
  onDragStart,
  onMove,
}: {
  state: MeshState
  adjust: boolean
  scale: number
  onFitScale: (s: number) => void
  zoomBy: (factor: number) => void
  onRandom: () => void
  onDragStart: () => void
  onMove: (id: string, x: number, y: number) => void
}) {
  const areaRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const anchor = useRef<{ mx: number; my: number; fx: number; fy: number } | null>(null)
  // screen pixels per canvas unit: keeps the preview's grain at least ~1 screen pixel
  const pxPerUnit = scale * (window.devicePixelRatio || 1)
  const svg = useMemo(() => {
    const k = Math.min(1, PREVIEW_SHADER_MAX / Math.max(state.width, state.height))
    return buildSVG(state, "pv", state.width, state.height, { w: state.width * k, h: state.height * k }, pxPerUnit)
  }, [state, pxPerUnit])
  const w = state.width * scale
  const h = state.height * scale

  // fit-to-screen scale
  useLayoutEffect(() => {
    const el = areaRef.current
    if (!el) return
    const calc = () => {
      const r = el.getBoundingClientRect()
      onFitScale(Math.max(MIN_SCALE, Math.min((r.width - PAD_X) / state.width, (r.height - PAD_Y) / state.height)))
    }
    calc()
    const ro = new ResizeObserver(calc)
    ro.observe(el)
    return () => ro.disconnect()
  }, [state.width, state.height, onFitScale])

  // ⌘ / Ctrl / Shift + wheel (and trackpad pinch, which sends ctrlKey) zooms the canvas
  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!(e.metaKey || e.ctrlKey || e.shiftKey)) return
      e.preventDefault()
      // Shift turns vertical wheel movement into deltaX on most systems
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
      const pinch = e.ctrlKey && !e.metaKey && Math.abs(delta) < 50
      const factor = Math.exp(-delta * (pinch ? 0.01 : 0.0025))
      // remember the point under the cursor so it stays put after zooming
      const r = el.getBoundingClientRect()
      const mx = e.clientX - r.left
      const my = e.clientY - r.top
      anchor.current = { mx, my, fx: (el.scrollLeft + mx) / el.scrollWidth, fy: (el.scrollTop + my) / el.scrollHeight }
      zoomBy(factor)
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [zoomBy])

  useLayoutEffect(() => {
    const el = areaRef.current
    const a = anchor.current
    if (!el || !a) return
    el.scrollLeft = a.fx * el.scrollWidth - a.mx
    el.scrollTop = a.fy * el.scrollHeight - a.my
    anchor.current = null
  }, [scale])

  const startDrag = (e: React.PointerEvent<HTMLButtonElement>, id: string) => {
    e.preventDefault()
    onDragStart()
    const target = e.currentTarget
    target.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const r = canvasRef.current!.getBoundingClientRect()
      const x = Math.min(2, Math.max(-1, (ev.clientX - r.left) / r.width))
      const y = Math.min(2, Math.max(-1, (ev.clientY - r.top) / r.height))
      onMove(id, x, y)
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

  return (
    <main ref={areaRef} className="relative min-h-0 min-w-0 flex-1 overflow-auto">
      <div className="flex min-h-full min-w-full items-center justify-center" style={{ width: w + PAD_X, height: h + PAD_Y }}>
        <div className="relative -translate-y-10">
          <div className="rounded-[28px] bg-white p-3 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.25)] dark:bg-neutral-800">
            <div
              ref={canvasRef}
              className="relative overflow-hidden rounded-2xl [&>svg]:block [&>svg]:size-full"
              style={{ width: w, height: h }}
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </div>
          {adjust && state.style !== "shader" && (
            <div className="pointer-events-none absolute inset-3">
              {state.shapes.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  aria-label="Move color point"
                  onPointerDown={(e) => startDrag(e, b.id)}
                  className="pointer-events-auto absolute size-5 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-full border-[3px] border-white shadow-[0_1px_6px_rgba(0,0,0,0.35)] active:cursor-grabbing"
                  style={{ left: `${shapeCenter(b).x * 100}%`, top: `${shapeCenter(b).y * 100}%`, background: state.colors[b.color], opacity: state.hidden[b.color] ? 0.35 : 1 }}
                />
              ))}
            </div>
          )}
          {/* "Random": pill below the canvas, right-aligned (per the provided mockup) */}
          <button
            type="button"
            onClick={onRandom}
            className="group absolute top-[calc(100%+20px)] right-2 flex h-12 items-center gap-2.5 rounded-full bg-neutral-900 px-6 text-base font-medium text-white shadow-lg ring-[6px] ring-white transition-transform hover:scale-[1.03] active:scale-[0.98] dark:ring-neutral-800"
          >
            <RefreshCcw className="size-5 transition-transform duration-500 group-hover:rotate-180" />
            Random
          </button>
        </div>
      </div>
    </main>
  )
}

function IconButton({ label, children, variant = "ghost", size = "icon", ...props }: React.ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant={variant} size={size} aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
