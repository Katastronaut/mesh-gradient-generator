import { useState } from "react"
import {
  Check,
  ChevronDown,
  CircleHelp,
  Dices,
  Ellipsis,
  Eye,
  EyeOff,
  Grid2x2,
  Link2,
  Minus,
  Plus,
  RectangleVertical,
  RefreshCcw,
  Unlink2,
} from "lucide-react"
import { toast } from "sonner"
import { ColorPickerPanel } from "@/components/color-picker"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  DEFAULT_FILTERS,
  DEFAULT_SHADER,
  type RenderStyle,
  composeShapes,
  MAX_COLORS,
  MIN_COLORS,
  type MeshState,
  PALETTES,
  RATIOS,
  SIZE_PRESETS,
  addColor,
  newTime,
  randomColors,
  removeColor,
  shuffleColors,
  withColors,
} from "@/lib/mesh"
import { CssCode } from "@/components/css-code"
import { EXPORT_FORMATS, type ExportFormat, downloadExport, exportSize, isVector } from "@/lib/export"
import { cn } from "@/lib/utils"

export type { ExportFormat }

type Props = {
  state: MeshState
  set: (next: MeshState | ((s: MeshState) => MeshState), record?: boolean) => void
  patch: (p: Partial<MeshState>, record?: boolean) => void
  checkpoint: () => void
  adjust: boolean
  setAdjust: (v: boolean) => void
  zoomPct: number
  zoomBy: (factor: number) => void
  zoomTo: (pct: number | "fit") => void
  format: ExportFormat
  setFormat: (f: ExportFormat) => void
  onHelp: () => void
}

const clampSize = (n: number) => Math.round(Math.min(8000, Math.max(50, n || 0)))

/** Properties panel modelled on Figma's UI3 design panel. */
export function PropertiesPanel(props: Props) {
  const { state, patch, zoomPct, zoomBy, zoomTo, onHelp } = props
  const vertical = state.height > state.width

  return (
    <div className="figma-panel flex h-full flex-col overflow-hidden rounded-[13px] border bg-background text-[11px] shadow-[0_2px_14px_rgba(0,0,0,0.08)]">
      {/* Tabs row: Design · zoom */}
      <div className="flex h-12 shrink-0 items-center gap-1 border-b px-2">
        <span className="rounded-[5px] bg-muted px-2 py-1 font-semibold">Design</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="ml-auto flex h-7 items-center gap-1 rounded-[5px] px-2 tabular-nums hover:bg-muted">
              {Math.round(zoomPct)}% <ChevronDown className="size-3 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52 text-xs">
            <DropdownMenuItem onClick={() => zoomBy(1.25)}>Zoom in</DropdownMenuItem>
            <DropdownMenuItem onClick={() => zoomBy(0.8)}>Zoom out</DropdownMenuItem>
            <DropdownMenuItem onClick={() => zoomTo("fit")}>Zoom to fit</DropdownMenuItem>
            <DropdownMenuSeparator />
            {[25, 50, 100, 200].map((p) => (
              <DropdownMenuItem key={p} onClick={() => zoomTo(p)}>
                Zoom to {p}%
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">⌘ / ⇧ + scroll wheel to zoom</DropdownMenuLabel>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        {/* "Frame ⌄" row → canvas size presets */}
        <div className="flex h-12 items-center gap-1 border-b px-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="flex h-7 items-center gap-1 rounded-[5px] px-2 text-xs font-semibold hover:bg-muted">
                Canvas <ChevronDown className="size-3 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-[70vh] w-64 text-xs">
              {SIZE_PRESETS.map((g, gi) => (
                <DropdownMenuGroup key={g.group}>
                  {gi > 0 && <DropdownMenuSeparator />}
                  <DropdownMenuLabel className="text-[11px]">{g.group}</DropdownMenuLabel>
                  {g.items.map((it) => (
                    <DropdownMenuItem key={g.group + it.name} onClick={() => patch({ width: it.w, height: it.h })}>
                      {it.name}
                      <DropdownMenuShortcut>
                        {it.w}×{it.h}
                      </DropdownMenuShortcut>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="ml-auto flex items-center">
            <PanelIcon label={vertical ? "Horizontal orientation" : "Vertical orientation"} onClick={() => patch({ width: state.height, height: state.width })}>
              <RectangleVertical className={cn("transition-transform", !vertical && "rotate-90")} />
            </PanelIcon>
          </div>
        </div>

        <LayoutSection {...props} />
        <FillSection {...props} />
        {state.style === "shader" && <ShaderSection {...props} />}
        <EffectsSection {...props} />
        <ExportSection {...props} />
      </div>

      <div className="flex shrink-0 justify-end p-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="Help"
              onClick={onHelp}
              className="flex size-8 items-center justify-center rounded-full bg-foreground text-background transition-opacity hover:opacity-85"
            >
              <CircleHelp className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Help & shortcuts</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

function LayoutSection({ state, patch, checkpoint }: Props) {
  const { width: w, height: h } = state
  const ratio = RATIOS.find(([a, b]) => Math.abs(w / h - a / b) < 0.003)

  const setW = (nw: number, record?: boolean) => {
    nw = clampSize(nw)
    patch(state.lockRatio ? { width: nw, height: clampSize((nw * h) / w) } : { width: nw }, record)
  }
  const setH = (nh: number, record?: boolean) => {
    nh = clampSize(nh)
    patch(state.lockRatio ? { height: nh, width: clampSize((nh * w) / h) } : { height: nh }, record)
  }
  const applyRatio = (a: number, b: number) => {
    const long = Math.max(w, h)
    patch(a >= b ? { width: long, height: clampSize((long * b) / a) } : { height: long, width: clampSize((long * a) / b) })
  }

  return (
    <PanelSection title="Layout">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_28px] items-center gap-2">
        <NumberField prefix="W" title="Width" value={w} min={50} max={8000} onScrubStart={checkpoint} onChange={(v, r) => setW(v, r)} />
        <NumberField prefix="H" title="Height" value={h} min={50} max={8000} onScrubStart={checkpoint} onChange={(v, r) => setH(v, r)} />
        <PanelIcon
          label={state.lockRatio ? "Unlock proportions" : "Constrain proportions"}
          active={state.lockRatio}
          onClick={() => patch({ lockRatio: !state.lockRatio })}
        >
          {state.lockRatio ? <Link2 className="-rotate-45" /> : <Unlink2 className="-rotate-45" />}
        </PanelIcon>
        <div className="col-span-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SelectButton>
                <Grid2x2 className="size-3.5 text-muted-foreground" />
                {ratio ? `Ratio ${ratio[0]} : ${ratio[1]}` : "Custom ratio"}
              </SelectButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="grid w-56 grid-cols-3 text-xs">
              {RATIOS.map(([a, b]) => (
                <DropdownMenuItem key={`${a}:${b}`} onClick={() => applyRatio(a, b)} className="justify-center font-mono">
                  {a}:{b}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </PanelSection>
  )
}

function FillSection({ state, set, checkpoint, adjust, setAdjust }: Props) {
  const setColor = (i: number, c: string, record = true) => set((s) => ({ ...s, colors: s.colors.map((x, j) => (j === i ? c : x)) }), record)

  return (
    <PanelSection
      title="Fill"
      actions={
        <>
          <Popover>
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <button type="button" aria-label="Color presets" className={iconBtn}>
                    <PresetsIcon />
                  </button>
                </PopoverTrigger>
              </TooltipTrigger>
              <TooltipContent>Color presets</TooltipContent>
            </Tooltip>
            <PopoverContent align="end" className="w-60 p-2">
              <p className="px-1.5 pt-1 pb-2 text-[11px] font-semibold">Color presets</p>
              <div className="max-h-72 space-y-0.5 overflow-y-auto">
                {PALETTES.map((p, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => set((s) => withColors(s, p))}
                    className="flex w-full rounded-[5px] p-1.5 hover:bg-muted"
                    aria-label={`Palette ${i + 1}`}
                  >
                    <span className="flex h-5 w-full overflow-hidden rounded-[4px] ring-1 ring-black/5">
                      {p.map((c, j) => (
                        <span key={j} className="flex-1" style={{ background: c }} />
                      ))}
                    </span>
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <PanelIcon label="Randomize colors" onClick={() => set((s) => shuffleColors(s))}>
            <Dices />
          </PanelIcon>
          <PanelIcon label="Add color" disabled={state.colors.length >= MAX_COLORS} onClick={() => set((s) => addColor(s, randomColors(1)[0]))}>
            <Plus />
          </PanelIcon>
        </>
      }
    >
      <div className="space-y-1.5">
        {state.colors.map((c, i) => {
          const hex = c.slice(1, 7)
          const alpha = c.length === 9 ? Math.round((parseInt(c.slice(7), 16) / 255) * 100) : 100
          const hidden = state.hidden[i]
          return (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_28px_28px] items-center gap-1">
              <div className={cn("flex h-7 items-center rounded-[5px] bg-muted focus-within:ring-1 focus-within:ring-[#0d99ff]", hidden && "opacity-50")}>
                <Popover onOpenChange={(o) => o && checkpoint()}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Edit color ${i + 1}`}
                      className="ml-1.5 size-4 shrink-0 rounded-[3px] ring-1 ring-black/10 dark:ring-white/20"
                      style={{ background: c }}
                    />
                  </PopoverTrigger>
                  <PopoverContent side="left" align="start" className="w-auto">
                    <ColorPickerPanel color={c} onChange={(v, rec) => setColor(i, v, rec)} />
                  </PopoverContent>
                </Popover>
                <TextInput
                  value={hex.toUpperCase()}
                  className="ml-2 w-0 min-w-0 flex-1 uppercase"
                  aria-label={`Hex color ${i + 1}`}
                  onCommit={(v) => {
                    const t = v.replace("#", "")
                    if (/^[0-9a-f]{6}$/i.test(t)) setColor(i, `#${t.toLowerCase()}${c.slice(7)}`)
                    else if (/^[0-9a-f]{3}$/i.test(t)) setColor(i, `#${t.replace(/./g, (x) => x + x).toLowerCase()}${c.slice(7)}`)
                  }}
                />
                <TextInput
                  value={String(alpha)}
                  className="w-7 shrink-0 text-right"
                  aria-label={`Opacity color ${i + 1}`}
                  onCommit={(v) => {
                    const n = Math.min(100, Math.max(0, Number(v)))
                    if (Number.isNaN(n)) return
                    const a = n >= 100 ? "" : Math.round((n / 100) * 255).toString(16).padStart(2, "0")
                    setColor(i, `#${hex}${a}`)
                  }}
                />
                <span className="pr-2 pl-1 text-muted-foreground">%</span>
              </div>
              <PanelIcon label={hidden ? "Show color" : "Hide color"} onClick={() => set((s) => ({ ...s, hidden: s.hidden.map((h, j) => (j === i ? !h : h)) }))}>
                {hidden ? <EyeOff /> : <Eye />}
              </PanelIcon>
              <PanelIcon label="Remove color" disabled={state.colors.length <= MIN_COLORS} onClick={() => set((s) => removeColor(s, i))}>
                <Minus />
              </PanelIcon>
            </div>
          )
        })}
      </div>
      {state.style !== "shader" && (
        <button type="button" onClick={() => setAdjust(!adjust)} className="flex h-7 items-center gap-2 rounded-[5px] pr-2 hover:bg-muted/60">
          <span
            className={cn(
              "flex size-3.5 items-center justify-center rounded-[3px] border",
              adjust ? "border-[#0d99ff] bg-[#0d99ff] text-white" : "border-muted-foreground/50"
            )}
          >
            {adjust && <Check className="size-3" strokeWidth={3} />}
          </span>
          Adjust color position
        </button>
      )}
    </PanelSection>
  )
}

const STYLES: { value: RenderStyle; label: string; hint: string }[] = [
  { value: "shader", label: "Shader", hint: "Bent 3D sheet, uses the first three colors" },
  { value: "flow", label: "Flow", hint: "Curved shapes, crisp folds and wide glows" },
  { value: "mesh", label: "Mesh", hint: "Angular shapes, one shared blur" },
]

type ShaderKey = keyof typeof DEFAULT_SHADER

type ShaderField = { key: ShaderKey; prefix: string; title: string; min: number; max: number; step: number; unit?: string }

const SHADER_GROUPS: { title: string; fields: ShaderField[] }[] = [
  {
    title: "Shape",
    fields: [
      { key: "strength", prefix: "Strength", title: "Noise push of the sheet", min: 0, max: 10, step: 0.1 },
      { key: "density", prefix: "Density", title: "Noise density", min: 0, max: 10, step: 0.1 },
    ],
  },
  {
    title: "Position",
    fields: [
      { key: "posX", prefix: "X", title: "Position X", min: -10, max: 10, step: 0.1 },
      { key: "posY", prefix: "Y", title: "Position Y", min: -10, max: 10, step: 0.1 },
      { key: "posZ", prefix: "Z", title: "Position Z", min: -10, max: 10, step: 0.1 },
    ],
  },
  {
    title: "Rotation",
    fields: [
      { key: "rotX", prefix: "X", title: "Rotation X", min: -360, max: 360, step: 1, unit: "°" },
      { key: "rotY", prefix: "Y", title: "Rotation Y", min: -360, max: 360, step: 1, unit: "°" },
      { key: "rotZ", prefix: "Z", title: "Rotation Z", min: -360, max: 360, step: 1, unit: "°" },
    ],
  },
  {
    title: "Camera",
    fields: [
      { key: "distance", prefix: "Distance", title: "Camera distance", min: 0.5, max: 30, step: 0.1 },
      { key: "azimuth", prefix: "Azimuth", title: "Camera azimuth angle", min: 0, max: 360, step: 1, unit: "°" },
      { key: "polar", prefix: "Polar", title: "Camera polar angle", min: 0, max: 180, step: 1, unit: "°" },
    ],
  },
]

function ShaderSection({ state, patch, checkpoint }: Props) {
  return (
    <PanelSection
      title="Shader"
      actions={
        <>
          <PanelIcon label="New variation" onClick={() => patch({ time: newTime() })}>
            <Dices />
          </PanelIcon>
          <PanelIcon label="Reset shader" onClick={() => patch({ ...DEFAULT_SHADER, contrast: 100, brightness: 100, hue: 0 })}>
            <RefreshCcw />
          </PanelIcon>
        </>
      }
    >
      {SHADER_GROUPS.map((group) => (
        <div key={group.title} className="space-y-1.5">
          <p className="text-muted-foreground">{group.title}</p>
          <div className={cn("grid items-center gap-2", group.fields.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
            {group.fields.map((f) => (
              <NumberField
                key={f.key}
                prefix={f.prefix}
                title={`${f.title} – drag to adjust`}
                value={state[f.key]}
                min={f.min}
                max={f.max}
                step={f.step}
                unit={f.unit}
                onScrubStart={checkpoint}
                onChange={(v, r) => patch({ [f.key]: v }, r)}
              />
            ))}
          </div>
        </div>
      ))}
    </PanelSection>
  )
}

function EffectsSection({ state, patch, checkpoint }: Props) {
  const shader = state.style === "shader"
  return (
    <PanelSection
      title="Effects"
      actions={
        <>
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <button type="button" aria-label="Hue presets" className={iconBtn}>
                    <Ellipsis />
                  </button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>Hue presets</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end" className="w-32 text-xs">
              <DropdownMenuLabel className="text-[11px]">Hue presets</DropdownMenuLabel>
              {[0, 15, 30, 45, 60, 90].map((d) => (
                <DropdownMenuItem key={d} onClick={() => patch({ hue: d })}>
                  {d}° {Math.round(state.hue) === d && <Check className="ml-auto" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <PanelIcon label="Reset effects" onClick={() => patch({ ...DEFAULT_FILTERS })}>
            <RefreshCcw />
          </PanelIcon>
        </>
      }
    >
      <div className="grid grid-cols-2 items-center gap-2">
        <NumberField
          prefix="Grain"
          title="Grain – drag to adjust"
          value={Math.round(state.grain * 100)}
          min={0}
          max={100}
          unit="%"
          onScrubStart={checkpoint}
          onChange={(v, r) => patch({ grain: v / 100 }, r)}
        />
        {!shader && (
          <NumberField prefix="Blur" title="Blur – drag to adjust" value={Math.round(state.blur)} min={0} max={100} unit="%" onScrubStart={checkpoint} onChange={(v, r) => patch({ blur: v }, r)} />
        )}
        <NumberField
          prefix="Contrast"
          title="Contrast – drag to adjust"
          value={Math.round(state.contrast)}
          min={100}
          max={200}
          unit="%"
          onScrubStart={checkpoint}
          onChange={(v, r) => patch({ contrast: v }, r)}
        />
        <NumberField
          prefix="Bright"
          title="Brightness – drag to adjust"
          value={Math.round(state.brightness)}
          min={100}
          max={200}
          unit="%"
          onScrubStart={checkpoint}
          onChange={(v, r) => patch({ brightness: v }, r)}
        />
        <NumberField prefix="Hue" title="Hue – drag to adjust" value={Math.round(state.hue)} min={0} max={360} unit="°" onScrubStart={checkpoint} onChange={(v, r) => patch({ hue: v }, r)} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SelectButton>{{ svg: "SVG grain", image: "Image grain", soft: "Soft grain" }[state.grainType]}</SelectButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-44 text-xs">
            <DropdownMenuLabel className="text-[11px]">Grain type</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => patch({ grainType: "image" })}>
              Noise Image {state.grainType === "image" && <Check className="ml-auto" />}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => patch({ grainType: "svg" })}>
              SVG Filter {state.grainType === "svg" && <Check className="ml-auto" />}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => patch({ grainType: "soft" })}>
              Soft Noise {state.grainType === "soft" && <Check className="ml-auto" />}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SelectButton className="col-span-2" title="Render style">
              <span className="text-muted-foreground">Style</span>
              {STYLES.find((st) => st.value === state.style)?.label}
            </SelectButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60 text-xs">
            <DropdownMenuLabel className="text-[11px]">Render style</DropdownMenuLabel>
            {STYLES.map((st) => (
              <DropdownMenuItem key={st.value} onClick={() =>
                  patch({
                    style: st.value,
                    shapes: composeShapes(st.value, state.width, state.height, state.colors.length),
                    // the shader starts from its reference settings, with neutral filters
                    ...(st.value === "shader" && st.value !== state.style && { ...DEFAULT_SHADER, contrast: 100, brightness: 100, hue: 0 }),
                  })
                }>
                <div>
                  {st.label}
                  <div className="text-[11px] text-muted-foreground">{st.hint}</div>
                </div>
                {state.style === st.value && <Check className="ml-auto" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </PanelSection>
  )
}

function ExportSection({ state, patch, format, setFormat }: Props) {
  const [busy, setBusy] = useState(false)
  const { w, h } = exportSize(state, format)
  const vector = isVector(format)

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
    <PanelSection title="Export" last>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_28px] items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SelectButton disabled={vector} title={vector ? `${format.toUpperCase()} is vector – scale doesn't apply` : undefined}>
              {vector ? "1x" : `${state.scale}x`}
            </SelectButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-28 text-xs">
            {[0.5, 1, 2].map((sc) => (
              <DropdownMenuItem key={sc} onClick={() => patch({ scale: sc })}>
                {sc}x {state.scale === sc && <Check className="ml-auto" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SelectButton>{format.toUpperCase()}</SelectButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-28 text-xs">
            {EXPORT_FORMATS.map((f) => (
              <DropdownMenuItem key={f} onClick={() => setFormat(f)}>
                {f.toUpperCase()} {format === f && <Check className="ml-auto" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <span />
      </div>
      {format === "css" ? (
        <CssCode state={state} />
      ) : (
        <Button variant="outline" className="h-8 w-full rounded-[5px] text-[11px] font-medium" onClick={run} disabled={busy}>
          {busy ? "Exporting…" : `Export ${w} × ${h}`}
        </Button>
      )}
    </PanelSection>
  )
}

// ---------------------------------------------------------------------------
// Figma-style primitives
// ---------------------------------------------------------------------------

const iconBtn =
  "flex size-7 shrink-0 items-center justify-center rounded-[5px] text-foreground/80 transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-3.5"

function PanelSection({ title, actions, children, last }: { title: string; actions?: React.ReactNode; children: React.ReactNode; last?: boolean }) {
  return (
    <section className={cn("space-y-2 px-4 pt-2 pb-4", !last && "border-b")}>
      <div className="-mr-2 flex h-8 items-center">
        <h3 className="font-semibold">{title}</h3>
        <div className="ml-auto flex items-center">{actions}</div>
      </div>
      {children}
    </section>
  )
}

function PanelIcon({
  label,
  children,
  active,
  ...props
}: React.ComponentProps<"button"> & { label: string; active?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label={label} className={cn(iconBtn, active && "bg-muted")} {...props}>
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function SelectButton({ children, className, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "flex h-7 w-full items-center gap-1.5 rounded-[5px] border px-2 text-left hover:border-foreground/25 disabled:pointer-events-none disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronDown className="ml-auto size-3 text-muted-foreground" />
    </button>
  )
}

/** Input that commits on Enter / blur, like Figma's fields. */
function TextInput({
  value,
  onCommit,
  className,
  onKeyDown,
  ...props
}: { value: string; onCommit: (v: string) => void } & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      {...props}
      spellCheck={false}
      value={draft ?? value}
      onFocus={(e) => {
        setDraft(value)
        e.target.select()
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== value) onCommit(draft)
        setDraft(null)
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e)
        if (e.defaultPrevented) {
          setDraft(null) // value was changed by the handler (arrow keys) – show it live
          return
        }
        if (e.key === "Enter") (e.target as HTMLInputElement).blur()
        if (e.key === "Escape") {
          setDraft(null)
          ;(e.target as HTMLInputElement).blur()
        }
      }}
      className={cn("h-full bg-transparent tabular-nums outline-none", className)}
    />
  )
}

/**
 * Numeric field with a prefix label. Like in Figma, dragging the prefix
 * horizontally scrubs the value; arrow keys step (Shift = ×10).
 */
function NumberField({
  prefix,
  value,
  min,
  max,
  unit,
  title,
  step = 1,
  onChange,
  onScrubStart,
}: {
  prefix: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  title?: string
  onChange: (v: number, record?: boolean) => void
  onScrubStart?: () => void
}) {
  const decimals = step < 1 ? Math.ceil(-Math.log10(step)) : 0
  const clamp = (n: number) => +(Math.round(Math.min(max, Math.max(min, n)) / step) * step).toFixed(decimals)

  const scrub = (e: React.PointerEvent<HTMLSpanElement>) => {
    e.preventDefault()
    onScrubStart?.()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const startX = e.clientX
    const start = value
    const perPx = (max - min) / 200
    const move = (ev: PointerEvent) => onChange(clamp(start + (ev.clientX - startX) * perPx), onScrubStart ? false : true)
    const up = () => {
      el.removeEventListener("pointermove", move)
      el.removeEventListener("pointerup", up)
      el.removeEventListener("pointercancel", up)
    }
    el.addEventListener("pointermove", move)
    el.addEventListener("pointerup", up)
    el.addEventListener("pointercancel", up)
  }

  return (
    <label className="flex h-7 min-w-0 items-center rounded-[5px] bg-muted focus-within:ring-1 focus-within:ring-[#0d99ff]" title={title}>
      <span onPointerDown={scrub} className="cursor-ew-resize touch-none pr-1.5 pl-2 text-muted-foreground select-none">
        {prefix}
      </span>
      <TextInput
        value={value.toFixed(decimals)}
        className="w-0 min-w-0 flex-1"
        aria-label={title ?? prefix}
        onCommit={(v) => {
          const n = Number(v)
          if (!Number.isNaN(n)) onChange(clamp(n))
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault()
            const d = (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 10 : 1) * step
            onChange(clamp(value + d))
          }
        }}
      />
      {unit && <span className="pr-2 text-muted-foreground">{unit}</span>}
    </label>
  )
}

function PresetsIcon() {
  // Figma's "styles" icon: four small circles
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
      <circle cx="4.5" cy="4.5" r="2" />
      <circle cx="11.5" cy="4.5" r="2" />
      <circle cx="4.5" cy="11.5" r="2" />
      <circle cx="11.5" cy="11.5" r="2" />
    </svg>
  )
}
