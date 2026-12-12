import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import {
  ChevronDown,
  ChevronsUpDown,
  Dices,
  Download,
  EllipsisVertical,
  Filter,
  Info,
  Link2,
  Lock,
  LockOpen,
  Minus,
  Moon,
  Palette as PaletteIcon,
  Plus,
  Proportions,
  Redo2,
  RefreshCcw,
  RotateCcw,
  Settings,
  Shuffle,
  Smartphone,
  Sun,
  Undo2,
  X,
} from "lucide-react"
import { toast } from "sonner"
import { ColorPickerPanel } from "@/components/color-picker"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useHistory } from "@/hooks/use-history"
import { useTheme } from "@/hooks/use-theme"
import {
  DEFAULT_FILTERS,
  MAX_COLORS,
  MIN_COLORS,
  type MeshState,
  PALETTES,
  RATIOS,
  SIZE_PRESETS,
  addColor,
  decodeState,
  defaultState,
  encodeState,
  generateNew,
  randomColors,
  removeColor,
  shuffleBlobs,
  withColors,
} from "@/lib/mesh"
import { buildSVG, download, rasterize } from "@/lib/render"
import { cn } from "@/lib/utils"

const STORAGE_KEY = "mesh-gradient-generator:state"

function initialState(): MeshState {
  const fromHash = window.location.hash.slice(1)
  if (fromHash) {
    const s = decodeState(fromHash)
    if (s) return s
  }
  const stored = localStorage.getItem(STORAGE_KEY)
  return (stored && decodeState(stored)) || defaultState()
}

const clampSize = (n: number) => Math.round(Math.min(8000, Math.max(50, n || 0)))

export default function App() {
  const { state, set, checkpoint, undo, redo, canUndo, canRedo } = useHistory<MeshState>(initialState)
  const [adjust, setAdjust] = useState(false)
  const [zoom, setZoom] = useState(1)
  const patch = useCallback((p: Partial<MeshState>, record = true) => set((s) => ({ ...s, ...p }), record), [set])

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
        onGenerate={() => set((s) => generateNew(s))}
        undo={undo}
        redo={redo}
        canUndo={canUndo}
        canRedo={canRedo}
        onReset={() => set(defaultState())}
      />
      <div className="flex min-h-0 flex-1 flex-col-reverse md:flex-row">
        <Sidebar state={state} set={set} patch={patch} checkpoint={checkpoint} adjust={adjust} setAdjust={setAdjust} />
        <Workspace
          state={state}
          adjust={adjust}
          zoom={zoom}
          setZoom={setZoom}
          onShuffle={() => set((s) => shuffleBlobs(s))}
          onDragStart={checkpoint}
          onMove={(id, x, y) => set((s) => ({ ...s, blobs: s.blobs.map((b) => (b.id === id ? { ...b, x, y } : b)) }), false)}
        />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------

function Header({
  state,
  onGenerate,
  undo,
  redo,
  canUndo,
  canRedo,
  onReset,
}: {
  state: MeshState
  onGenerate: () => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  onReset: () => void
}) {
  const { theme, setTheme } = useTheme()
  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b px-3 sm:px-5">
      <a href="./" className="mr-1 flex items-center gap-2" aria-label="Mesh Gradient Generator">
        <img src="./favicon.svg" alt="" className="size-9 rounded-xl" />
        <span className="hidden text-sm font-semibold tracking-tight lg:inline">Mesh Gradient</span>
      </a>
      <Button variant="secondary" className="rounded-full px-4" onClick={onGenerate}>
        <Shuffle /> Generate New
      </Button>
      <InfoDialog />

      <div className="ml-auto flex items-center gap-1">
        <IconButton label="Undo (⌘Z)" onClick={undo} disabled={!canUndo}>
          <Undo2 />
        </IconButton>
        <IconButton label="Redo (⇧⌘Z)" onClick={redo} disabled={!canRedo}>
          <Redo2 />
        </IconButton>
        <div className="mx-1 h-6 w-px bg-border" />
        <ExportPopover state={state} />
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

function InfoDialog() {
  return (
    <Dialog>
      <Tooltip>
        <TooltipTrigger asChild>
          <DialogTrigger asChild>
            <Button variant="ghost" size="icon" className="rounded-full" aria-label="Tool information">
              <Info />
            </Button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent>Tool information</TooltipContent>
      </Tooltip>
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
            <b className="text-foreground">Generate New</b> creates a new palette and composition.
          </li>
          <li>Pick a palette or edit each color – add up to {MAX_COLORS} colors.</li>
          <li>
            Turn on <b className="text-foreground">Adjust color position</b> and drag the points, or press the shuffle button
            under the canvas.
          </li>
          <li>Tune grain, blur, contrast, brightness and hue in Filters.</li>
          <li>Choose a size preset, ratio or exact dimensions, then export as PNG, JPG or SVG.</li>
          <li>Your work is saved automatically in this browser; the URL is a share link.</li>
        </ul>
      </DialogContent>
    </Dialog>
  )
}

function ExportPopover({ state }: { state: MeshState }) {
  const [format, setFormat] = useState<"png" | "jpg" | "svg">("png")
  const [busy, setBusy] = useState(false)
  const w = Math.round(state.width * state.scale)
  const h = Math.round(state.height * state.scale)

  const run = async () => {
    setBusy(true)
    try {
      const name = `mesh-gradient-${w}x${h}`
      if (format === "svg") download(new Blob([buildSVG(state, "ex", w, h)], { type: "image/svg+xml" }), `${name}.svg`)
      else download(await rasterize(state, format === "png" ? "image/png" : "image/jpeg"), `${name}.${format}`)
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
        <Button className="rounded-full px-4">
          <Download /> Export
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-4">
        <p className="text-sm font-semibold">Export Options</p>
        <div className="space-y-2">
          <FieldLabel>Format</FieldLabel>
          <ToggleGroup type="single" variant="outline" value={format} onValueChange={(v) => v && setFormat(v as typeof format)} className="w-full">
            {(["png", "jpg", "svg"] as const).map((f) => (
              <ToggleGroupItem key={f} value={f} className="flex-1 uppercase">
                {f}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <p className="text-xs text-muted-foreground">
          {w} × {h}px{state.scale !== 1 ? ` (${state.scale}x)` : ""} · change size and scale under Canvas Size
        </p>
        <Button className="w-full" onClick={run} disabled={busy}>
          <Download /> {busy ? "Exporting…" : `Download ${format.toUpperCase()}`}
        </Button>
      </PopoverContent>
    </Popover>
  )
}

// ---------------------------------------------------------------------------
// Sidebar
// ---------------------------------------------------------------------------

type SidebarProps = {
  state: MeshState
  set: (next: MeshState | ((s: MeshState) => MeshState), record?: boolean) => void
  patch: (p: Partial<MeshState>, record?: boolean) => void
  checkpoint: () => void
  adjust: boolean
  setAdjust: (v: boolean) => void
}

function Sidebar({ state, set, patch, checkpoint, adjust, setAdjust }: SidebarProps) {
  return (
    <aside className="max-h-[45dvh] w-full shrink-0 overflow-y-auto border-t md:max-h-none md:w-[300px] md:border-t-0 md:border-r">
      <Section icon={<PaletteIcon />} title="Colors">
        <ColorsPanel state={state} set={set} checkpoint={checkpoint} adjust={adjust} setAdjust={setAdjust} />
      </Section>
      <Section icon={<Filter />} title="Filters">
        <FiltersPanel state={state} patch={patch} checkpoint={checkpoint} />
      </Section>
      <Section icon={<Proportions />} title="Canvas Size" last>
        <CanvasPanel state={state} patch={patch} />
      </Section>
    </aside>
  )
}

function Section({ icon, title, children, last }: { icon: React.ReactNode; title: string; children: React.ReactNode; last?: boolean }) {
  return (
    <Collapsible defaultOpen className={cn("group/section px-5 py-5", !last && "border-b")}>
      <CollapsibleTrigger className="flex w-full items-center gap-2.5 text-sm font-semibold tracking-wide uppercase [&_svg]:size-4">
        <span className="text-muted-foreground">{icon}</span>
        {title}
        <ChevronDown className="ml-auto text-muted-foreground transition-transform group-data-[state=closed]/section:-rotate-90" />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-6 pt-6">{children}</CollapsibleContent>
    </Collapsible>
  )
}

function FieldLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <Label className={cn("text-[11px] font-semibold tracking-wide text-muted-foreground uppercase", className)}>{children}</Label>
}

function PaletteStrip({ colors, className }: { colors: string[]; className?: string }) {
  return (
    <span className={cn("flex h-6 overflow-hidden rounded-md ring-1 ring-black/5", className)}>
      {colors.map((c, i) => (
        <span key={i} className="flex-1" style={{ background: c }} />
      ))}
    </span>
  )
}

function ColorsPanel({ state, set, checkpoint, adjust, setAdjust }: Omit<SidebarProps, "patch">) {
  const setColor = (i: number, c: string, record = true) =>
    set((s) => ({ ...s, colors: s.colors.map((x, j) => (j === i ? c : x)) }), record)

  return (
    <>
      <div className="space-y-3">
        <FieldLabel>Custom Palette</FieldLabel>
        <div className="flex flex-wrap gap-2">
          {state.colors.map((c, i) => (
            <div key={i} className="group relative">
              <Popover onOpenChange={(o) => o && checkpoint()}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Edit color ${i + 1}`}
                    className="block size-9 rounded-full shadow-sm ring-1 ring-black/10 transition-transform hover:scale-105 dark:ring-white/15"
                    style={{ background: c }}
                  />
                </PopoverTrigger>
                <PopoverContent align="start" className="w-auto">
                  <ColorPickerPanel color={c} onChange={(v, rec) => setColor(i, v, rec)} />
                </PopoverContent>
              </Popover>
              {state.colors.length > MIN_COLORS && (
                <button
                  type="button"
                  aria-label={`Remove color ${i + 1}`}
                  onClick={() => set((s) => removeColor(s, i))}
                  className="absolute -top-1 -right-1 hidden size-4 items-center justify-center rounded-full bg-foreground text-background group-hover:flex focus-visible:flex"
                >
                  <X className="size-2.5" />
                </button>
              )}
            </div>
          ))}
          {state.colors.length < MAX_COLORS && (
            <button
              type="button"
              aria-label="Add color"
              onClick={() => set((s) => addColor(s, randomColors(1)[0]))}
              className="flex size-9 items-center justify-center rounded-full border border-dashed border-muted-foreground/50 text-muted-foreground transition-colors hover:bg-accent"
            >
              <Plus className="size-4" />
            </button>
          )}
        </div>
        <Button variant="secondary" className="rounded-full" onClick={() => set((s) => withColors(s, randomColors(s.colors.length)))}>
          <Dices /> Randomize colors
        </Button>
      </div>

      <div className="space-y-3">
        <FieldLabel>Choose Palette</FieldLabel>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" className="h-12 w-40 justify-between gap-3 px-3">
              <PaletteStrip colors={state.colors} className="flex-1" />
              <ChevronsUpDown className="text-muted-foreground" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64 p-2">
            <p className="px-2 pt-1 pb-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Color Presets</p>
            <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
              {PALETTES.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => set((s) => withColors(s, p))}
                  className="flex w-full rounded-md p-1.5 transition-colors hover:bg-accent"
                  aria-label={`Palette ${i + 1}`}
                >
                  <PaletteStrip colors={p} className="w-full" />
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <div className="space-y-3">
        <FieldLabel>Adjust Color Position</FieldLabel>
        <div className="flex items-center gap-3">
          <Switch id="adjust" checked={adjust} onCheckedChange={setAdjust} />
          <Label htmlFor="adjust" className="text-sm text-muted-foreground">
            {adjust ? "Yes – drag the points on the canvas" : "No"}
          </Label>
        </div>
      </div>
    </>
  )
}

function FilterSlider({
  label,
  value,
  min,
  max,
  step = 1,
  display,
  onChange,
  onCheckpoint,
  extra,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  display: string
  onChange: (v: number, record?: boolean) => void
  onCheckpoint: () => void
  extra?: React.ReactNode
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1">
          <FieldLabel>{label}</FieldLabel>
          {extra}
        </div>
        <span className="font-mono text-xs text-muted-foreground tabular-nums">{display}</span>
      </div>
      <Slider
        aria-label={label}
        value={[value]}
        min={min}
        max={max}
        step={step}
        onPointerDown={onCheckpoint}
        onKeyDown={onCheckpoint}
        onValueChange={([v]) => onChange(v, false)}
      />
    </div>
  )
}

function FiltersPanel({ state, patch, checkpoint }: { state: MeshState; patch: SidebarProps["patch"]; checkpoint: () => void }) {
  return (
    <>
      <FilterSlider
        label="Grain"
        value={state.grain}
        min={0}
        max={1}
        step={0.01}
        display={`${Math.round(state.grain * 100)}%`}
        onCheckpoint={checkpoint}
        onChange={(v, r) => patch({ grain: v }, r)}
        extra={
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon-xs" aria-label="Advanced grain options">
                <Settings />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 space-y-3">
              <p className="text-sm font-semibold">Advanced Grain Options</p>
              <FieldLabel>Grain Type</FieldLabel>
              <ToggleGroup
                type="single"
                variant="outline"
                value={state.grainType}
                onValueChange={(v) => v && patch({ grainType: v as MeshState["grainType"] })}
                className="w-full"
              >
                <ToggleGroupItem value="image" className="flex-1">
                  Noise Image
                </ToggleGroupItem>
                <ToggleGroupItem value="svg" className="flex-1">
                  SVG Filter
                </ToggleGroupItem>
              </ToggleGroup>
            </PopoverContent>
          </Popover>
        }
      />
      <FilterSlider label="Blur" value={state.blur} min={0} max={100} display={`${Math.round(state.blur)}%`} onCheckpoint={checkpoint} onChange={(v, r) => patch({ blur: v }, r)} />
      <FilterSlider
        label="Contrast"
        value={state.contrast}
        min={100}
        max={200}
        display={`${Math.round(state.contrast)}%`}
        onCheckpoint={checkpoint}
        onChange={(v, r) => patch({ contrast: v }, r)}
      />
      <FilterSlider
        label="Brightness"
        value={state.brightness}
        min={100}
        max={200}
        display={`${Math.round(state.brightness)}%`}
        onCheckpoint={checkpoint}
        onChange={(v, r) => patch({ brightness: v }, r)}
      />
      <div className="space-y-2">
        <FilterSlider label="Hue" value={state.hue} min={0} max={360} display={`${Math.round(state.hue)}°`} onCheckpoint={checkpoint} onChange={(v, r) => patch({ hue: v }, r)} />
        <div className="flex gap-1">
          {[0, 15, 30, 45, 60, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => patch({ hue: d })}
              className={cn(
                "rounded px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:text-foreground",
                Math.round(state.hue) === d && "font-semibold text-foreground"
              )}
            >
              {d}°
            </button>
          ))}
        </div>
      </div>
      <Button variant="secondary" className="rounded-full" onClick={() => patch({ ...DEFAULT_FILTERS })}>
        <RefreshCcw /> Reset filters
      </Button>
    </>
  )
}

function CanvasPanel({ state, patch }: { state: MeshState; patch: SidebarProps["patch"] }) {
  const { width: w, height: h } = state
  const [draftW, setDraftW] = useState<string | null>(null)
  const [draftH, setDraftH] = useState<string | null>(null)
  const vertical = h > w

  const setWidth = (nw: number) => {
    nw = clampSize(nw)
    patch(state.lockRatio ? { width: nw, height: clampSize((nw * h) / w) } : { width: nw })
  }
  const setHeight = (nh: number) => {
    nh = clampSize(nh)
    patch(state.lockRatio ? { height: nh, width: clampSize((nh * w) / h) } : { height: nh })
  }
  const applyRatio = (a: number, b: number) => {
    const long = Math.max(w, h)
    patch(a >= b ? { width: long, height: clampSize((long * b) / a) } : { height: long, width: clampSize((long * a) / b) })
  }

  return (
    <>
      <div className="space-y-3">
        <FieldLabel>Dimensions</FieldLabel>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary" className="rounded-full">
              Choose Size Preset <ChevronsUpDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-96 w-64">
            {SIZE_PRESETS.map((g, gi) => (
              <DropdownMenuGroup key={g.group}>
                {gi > 0 && <DropdownMenuSeparator />}
                <DropdownMenuLabel>{g.group}</DropdownMenuLabel>
                {g.items.map((it) => (
                  <DropdownMenuItem key={g.group + it.name} onClick={() => patch({ width: it.w, height: it.h })}>
                    {it.name}
                    <span className="ml-auto font-mono text-xs text-muted-foreground">
                      {it.w}×{it.h}
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex items-end gap-2">
        <div className="flex-1 space-y-2">
          <FieldLabel>Width</FieldLabel>
          <Input
            type="number"
            min={50}
            max={8000}
            value={draftW ?? w}
            onChange={(e) => setDraftW(e.target.value)}
            onBlur={() => {
              if (draftW !== null) setWidth(Number(draftW))
              setDraftW(null)
            }}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        </div>
        <IconButton label={state.lockRatio ? "Unlock aspect ratio" : "Lock aspect ratio"} size="icon-sm" className="mb-1" onClick={() => patch({ lockRatio: !state.lockRatio })}>
          {state.lockRatio ? <Lock /> : <LockOpen />}
        </IconButton>
        <div className="flex-1 space-y-2">
          <FieldLabel>Height</FieldLabel>
          <Input
            type="number"
            min={50}
            max={8000}
            value={draftH ?? h}
            onChange={(e) => setDraftH(e.target.value)}
            onBlur={() => {
              if (draftH !== null) setHeight(Number(draftH))
              setDraftH(null)
            }}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        </div>
      </div>

      <div className="space-y-2">
        <FieldLabel>Scale</FieldLabel>
        <div className="flex gap-1.5">
          {[0.5, 1, 2].map((sc) => (
            <Chip key={sc} active={state.scale === sc} onClick={() => patch({ scale: sc })}>
              {sc}x
            </Chip>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <FieldLabel>Ratio</FieldLabel>
        <div className="flex flex-wrap gap-1.5">
          {RATIOS.map(([a, b]) => (
            <Chip key={`${a}:${b}`} active={Math.abs(w / h - a / b) < 0.003} onClick={() => applyRatio(a, b)}>
              {a} : {b}
            </Chip>
          ))}
        </div>
      </div>

      <Button variant="secondary" className="rounded-full" onClick={() => patch({ width: h, height: w })}>
        <Smartphone className={cn("transition-transform", vertical && "rotate-90")} /> {vertical ? "Horizontal" : "Vertical"} Orientation
      </Button>
    </>
  )
}

function Chip({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-md px-2 py-1 font-mono text-xs transition-colors",
        active ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-accent"
      )}
    >
      {children}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Workspace / canvas
// ---------------------------------------------------------------------------

function Workspace({
  state,
  adjust,
  zoom,
  setZoom,
  onShuffle,
  onDragStart,
  onMove,
}: {
  state: MeshState
  adjust: boolean
  zoom: number
  setZoom: (fn: (z: number) => number) => void
  onShuffle: () => void
  onDragStart: () => void
  onMove: (id: string, x: number, y: number) => void
}) {
  const areaRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ w: 0, h: 0 })
  const svg = useMemo(() => buildSVG(state, "pv"), [state])

  useLayoutEffect(() => {
    const el = areaRef.current
    if (!el) return
    const calc = () => {
      const r = el.getBoundingClientRect()
      const maxW = r.width - 96
      const maxH = r.height - 160
      const k = Math.min(maxW / state.width, maxH / state.height)
      setFit({ w: Math.max(40, state.width * k), h: Math.max(40, state.height * k) })
    }
    calc()
    const ro = new ResizeObserver(calc)
    ro.observe(el)
    return () => ro.disconnect()
  }, [state.width, state.height])

  const w = fit.w * zoom
  const h = fit.h * zoom

  const startDrag = (e: React.PointerEvent<HTMLButtonElement>, id: string) => {
    e.preventDefault()
    onDragStart()
    const target = e.currentTarget
    target.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const r = canvasRef.current!.getBoundingClientRect()
      const x = Math.min(1.5, Math.max(-0.5, (ev.clientX - r.left) / r.width))
      const y = Math.min(1.5, Math.max(-0.5, (ev.clientY - r.top) / r.height))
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
    <div className="relative min-h-[50dvh] min-w-0 flex-1">
    <main
      ref={areaRef}
      className="absolute inset-0 overflow-auto bg-muted/60 bg-[radial-gradient(circle,color-mix(in_oklab,var(--muted-foreground)_35%,transparent)_1px,transparent_1px)] [background-size:16px_16px]"
    >
      <div className="flex min-h-full min-w-full items-center justify-center p-12 pb-20" style={{ width: w + 96, height: h + 160 }}>
        <div className="relative">
          <div className="rounded-[28px] bg-white p-3 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.25)] dark:bg-neutral-800">
            <div
              ref={canvasRef}
              className="relative overflow-hidden rounded-2xl [&>svg]:block [&>svg]:size-full"
              style={{ width: w, height: h }}
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </div>
          {adjust && (
            <div className="pointer-events-none absolute inset-3">
              {state.blobs.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  aria-label="Move color point"
                  onPointerDown={(e) => startDrag(e, b.id)}
                  className="pointer-events-auto absolute size-5 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-full border-[3px] border-white shadow-[0_1px_6px_rgba(0,0,0,0.35)] active:cursor-grabbing"
                  style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, background: state.colors[b.color] }}
                />
              ))}
            </div>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onShuffle}
                aria-label="Shuffle color positions"
                className="absolute -bottom-6 left-1/2 flex size-12 -translate-x-1/2 items-center justify-center rounded-full border-4 border-white bg-neutral-900 text-white shadow-lg transition-transform hover:rotate-180 dark:border-neutral-800"
                style={{ transitionDuration: "400ms" }}
              >
                <RefreshCcw className="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Shuffle positions</TooltipContent>
          </Tooltip>
        </div>
      </div>

    </main>
      <div className="absolute bottom-4 left-4 inline-flex items-center gap-1 rounded-full bg-background/90 p-1 shadow-sm ring-1 ring-border backdrop-blur">
        <IconButton label="Zoom out" size="icon-sm" className="rounded-full" onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)))}>
          <Minus />
        </IconButton>
        <button type="button" className="w-12 text-center font-mono text-xs" onClick={() => setZoom(() => 1)} title="Fit to screen">
          {Math.round(zoom * 100)}%
        </button>
        <IconButton label="Zoom in" size="icon-sm" className="rounded-full" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}>
          <Plus />
        </IconButton>
      </div>
    </div>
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
