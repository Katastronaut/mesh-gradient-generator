import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Download, EllipsisVertical, Info, Link2, Moon, Redo2, RefreshCcw, RotateCcw, Shuffle, Sun, Undo2 } from "lucide-react"
import { toast } from "sonner"
import { type ExportFormat, PropertiesPanel } from "@/components/properties-panel"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useHistory } from "@/hooks/use-history"
import { useTheme } from "@/hooks/use-theme"
import { MAX_COLORS, type MeshState, decodeState, defaultState, encodeState, generateNew, moveShape, shapeCenter, shuffleShapes } from "@/lib/mesh"
import { CssCode } from "@/components/css-code"
import { EXPORT_FORMATS, downloadExport, exportSize, isVector } from "@/lib/export"
import { buildSVG } from "@/lib/render"
import { shaderImage } from "@/lib/shader"

const STORAGE_KEY = "mesh-gradient-generator:state"
/** Long side of the shader style's preview image (exports render at full size). */
const PREVIEW_SHADER_PX = 1600
const MIN_SCALE = 0.02
const MAX_SCALE = 4

function initialState(): MeshState {
  const fromHash = window.location.hash.slice(1)
  if (fromHash) {
    const s = decodeState(fromHash)
    if (s) return s
  }
  const stored = localStorage.getItem(STORAGE_KEY)
  return (stored && decodeState(stored)) || defaultState()
}

export default function App() {
  const { state, set, checkpoint, undo, redo, canUndo, canRedo } = useHistory<MeshState>(initialState)
  const [adjust, setAdjust] = useState(false)
  const [format, setFormat] = useState<ExportFormat>("png")
  const [helpOpen, setHelpOpen] = useState(false)
  // zoom: null = "zoom to fit", otherwise the absolute display scale (1 = 100 %); the page always opens at 100 %
  const [zoom, setZoom] = useState<number | null>(1)
  const [fitScale, setFitScale] = useState(0.3)
  const scale = zoom ?? fitScale
  const patch = useCallback((p: Partial<MeshState>, record = true) => set((s) => ({ ...s, ...p }), record), [set])

  const zoomBy = useCallback(
    (factor: number) => setZoom((z) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, (z ?? fitScale) * factor))),
    [fitScale]
  )
  const zoomTo = useCallback((pct: number | "fit") => setZoom(pct === "fit" ? null : pct / 100), [])

  // a new canvas size starts fitted again, like selecting a frame in Figma (not on load: that opens at 100 %)
  const lastSize = useRef(`${state.width}x${state.height}`)
  useEffect(() => {
    const size = `${state.width}x${state.height}`
    if (size === lastSize.current) return
    lastSize.current = size
    setZoom(null)
  }, [state.width, state.height])

  // autosave + share link (no account needed)
  useEffect(() => {
    const t = setTimeout(() => {
      const code = encodeState(state)
      localStorage.setItem(STORAGE_KEY, code)
      history.replaceState(null, "", `#${code}`)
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
      <Header
        state={state}
        format={format}
        setFormat={setFormat}
        onGenerate={() => set((s) => generateNew(s))}
        onInfo={() => setHelpOpen(true)}
        undo={undo}
        redo={redo}
        canUndo={canUndo}
        canRedo={canRedo}
        onReset={() => set(defaultState())}
      />
      {/* canvas background runs behind the floating panel, like in Figma */}
      <div className="flex min-h-0 flex-1 flex-col bg-muted/60 bg-[radial-gradient(circle,color-mix(in_oklab,var(--muted-foreground)_35%,transparent)_1px,transparent_1px)] [background-size:16px_16px] md:flex-row">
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
        <div className="h-[46dvh] shrink-0 p-3 pt-0 md:h-auto md:w-[284px] md:pt-3 md:pl-0">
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

function Header({
  state,
  format,
  setFormat,
  onGenerate,
  onInfo,
  undo,
  redo,
  canUndo,
  canRedo,
  onReset,
}: {
  state: MeshState
  format: ExportFormat
  setFormat: (f: ExportFormat) => void
  onGenerate: () => void
  onInfo: () => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  onReset: () => void
}) {
  const { theme, setTheme } = useTheme()
  return (
    <header className="flex h-16 shrink-0 items-center gap-1.5 border-b px-3 sm:gap-2 sm:px-5">
      <a href="./" className="mr-1 flex items-center gap-2" aria-label="Mesh Gradient Generator">
        <img src="./favicon.svg" alt="" className="size-9 rounded-xl" />
        <span className="hidden text-sm font-semibold tracking-tight lg:inline">Mesh Gradient</span>
      </a>
      <Button variant="secondary" className="rounded-full max-sm:size-9 max-sm:p-0 sm:px-4" onClick={onGenerate} aria-label="Generate New">
        <Shuffle /> <span className="max-sm:hidden">Generate New</span>
      </Button>
      <IconButton label="Tool information" className="rounded-full" onClick={onInfo}>
        <Info />
      </IconButton>

      <div className="ml-auto flex items-center gap-1">
        <IconButton label="Undo (⌘Z)" onClick={undo} disabled={!canUndo}>
          <Undo2 />
        </IconButton>
        <IconButton label="Redo (⇧⌘Z)" onClick={redo} disabled={!canRedo}>
          <Redo2 />
        </IconButton>
        <div className="mx-1 h-6 w-px bg-border" />
        <ExportPopover state={state} format={format} setFormat={setFormat} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary" size="icon" className="rounded-full" aria-label="Tool menu">
              <EllipsisVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
              {theme === "dark" ? <Sun /> : <Moon />} {theme === "dark" ? "Light Theme" : "Dark Theme"}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={async () => {
                await navigator.clipboard.writeText(`${location.origin}${location.pathname}#${encodeState(state)}`)
                toast.success("Share link copied")
              }}
            >
              <Link2 /> Copy share link
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onReset}>
              <RotateCcw /> Start over
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <a href="https://github.com/Katastronaut/mesh-gradient-generator" target="_blank" rel="noreferrer">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.2-3.1-.1-.4-.5-1.6.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.7 18.3 5 18.3 5c.6 1.6.2 2.8.1 3.2.8.8 1.2 1.9 1.2 3.1 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5Z" />
                </svg>
                Source on GitHub
              </a>
            </DropdownMenuItem>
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
            <b className="text-foreground">Generate New</b> creates a new palette and composition, <b className="text-foreground">Random</b>{" "}
            under the canvas shuffles the color positions.
          </li>
          <li>Fill: pick presets, randomize, add up to {MAX_COLORS} colors, hide them with the eye or change their opacity.</li>
          <li>
            Tick <b className="text-foreground">Adjust color position</b> and drag the points on the canvas.
          </li>
          <li>Drag a field's label (W, H, Grain, Blur …) left or right to scrub its value; arrow keys step, Shift ×10.</li>
          <li>
            Zoom with <b className="text-foreground">⌘ / ⇧ + scroll wheel</b> (or pinch), or from the zoom menu in the panel.
          </li>
          <li>Your work is saved automatically in this browser; the URL is a share link.</li>
        </ul>
      </DialogContent>
    </Dialog>
  )
}

function ExportPopover({ state, format, setFormat }: { state: MeshState; format: ExportFormat; setFormat: (f: ExportFormat) => void }) {
  const [busy, setBusy] = useState(false)
  const { w, h } = exportSize(state, format)

  const run = async () => {
    if (format === "css") return
    setBusy(true)
    try {
      await downloadExport(state, format)
      toast.success("Downloaded – no watermark.")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button className="rounded-full max-sm:size-9 max-sm:p-0 sm:px-4" aria-label="Export">
          <Download /> <span className="max-sm:hidden">Export</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-4">
        <p className="text-sm font-semibold">Export Options</p>
        <ToggleGroup type="single" variant="outline" value={format} onValueChange={(v) => v && setFormat(v as ExportFormat)} className="w-full">
          {EXPORT_FORMATS.map((f) => (
            <ToggleGroupItem key={f} value={f} className="flex-1 uppercase">
              {f}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-xs text-muted-foreground">
          {format === "css"
            ? `${w} × ${h} · CSS background, scales to any size`
            : isVector(format)
              ? `${w} × ${h}px · vector, scale doesn't apply`
              : `${w} × ${h}px${state.scale !== 1 ? ` (${state.scale}x)` : ""} · size and scale in the panel`}
        </p>
        {format === "css" ? (
          <CssCode state={state} />
        ) : (
          <Button className="w-full" onClick={run} disabled={busy}>
            <Download /> {busy ? "Exporting…" : `Download ${format.toUpperCase()}`}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  )
}

// ---------------------------------------------------------------------------
// Workspace / canvas
// ---------------------------------------------------------------------------

const PAD_X = 96
const PAD_Y = 200 // room for the Random button below the canvas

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
  const svg = useMemo(() => buildSVG(state, "pv", state.width, state.height, PREVIEW_SHADER_PX), [state])
  // Shader style: swap in a new preview only once its image is decoded, so scrubbing never flashes blank
  const [shown, setShown] = useState(svg)
  const seq = useRef({ asked: 0, shown: 0 })
  useEffect(() => {
    if (state.style !== "shader") return
    const n = ++seq.current.asked
    const img = new Image()
    img.src = shaderImage(state, PREVIEW_SHADER_PX)
    img
      .decode()
      .catch(() => {})
      .then(() => {
        if (n < seq.current.shown) return
        seq.current.shown = n
        setShown(svg)
      })
  }, [svg, state])
  const markup = state.style === "shader" ? shown : svg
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
    if (!el) return
    const a = anchor.current
    if (a) {
      el.scrollLeft = a.fx * el.scrollWidth - a.mx
      el.scrollTop = a.fy * el.scrollHeight - a.my
      anchor.current = null
    } else {
      // zoom from the menu or on load (100 %): keep the canvas centred
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
      el.scrollTop = (el.scrollHeight - el.clientHeight) / 2
    }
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
        <div className="relative -translate-y-6">
          <div className="rounded-[28px] bg-white p-3 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.25)] dark:bg-neutral-800">
            <div
              ref={canvasRef}
              className="relative overflow-hidden rounded-2xl [&>svg]:block [&>svg]:size-full"
              style={{ width: w, height: h }}
              dangerouslySetInnerHTML={{ __html: markup }}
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
