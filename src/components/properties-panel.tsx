import { useState } from "react"
import {
  Check,
  ChevronDown,
  CircleHelp,
  Dices,
  Eye,
  EyeOff,
  Grid2x2,
  Link2,
  Minus,
  Plus,
  RectangleHorizontal,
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
  DEFAULT_GRAIN,
  SHADER_FILTERS,
  SHADER_GRAIN,
  MAX_COLORS,
  MIN_COLORS,
  type MeshState,
  PALETTES,
  RATIOS,
  SIZE_PRESETS,
  addColor,
  applyShaderPreset,
  randomColors,
  randomShaderTime,
  removeColor,
  shuffleColors,
  toShaderStyle,
  withColors,
} from "@/lib/mesh"
import { ScrollArea } from "@/components/ui/scroll-area"
import { SHADER_MAX_COLORS, SHADER_MIN_COLORS, SHADER_SHAPES, type ShaderParams, type ShaderShape } from "@/lib/shader"
import { SHADER_PRESETS } from "@/lib/shader-presets"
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

  return (
    <div className="figma-panel relative flex h-full flex-col overflow-hidden rounded-[13px] border bg-background text-[11px] shadow-[0_2px_14px_rgba(0,0,0,0.08)]">
      {/* "Frame ⌄" row → canvas size presets, orientation and zoom */}
      <div className="flex h-12 shrink-0 items-center gap-1 border-b px-2">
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
        <div className="ml-auto flex items-center gap-0.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label="Zoom" className="flex h-7 items-center gap-1 rounded-[5px] px-2 tabular-nums hover:bg-muted">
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
    </div>

      <ScrollArea className="min-h-0 flex-1">
        <LayoutSection {...props} />
        <FillSection {...props} />
        {state.style === "shader" && <ShaderSection {...props} />}
        <EffectsSection {...props} />
        <GrainSection {...props} />
        {/* room to scroll the last section clear of the floating help button */}
        <div className="h-12" />
      </ScrollArea>

      {/* Export stays at the bottom; help floats just above it, over the scrolling settings */}
      <div className="relative shrink-0 border-t">
        <ExportSection {...props} />
        <div className="absolute right-2 bottom-full mb-2">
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
    <PanelSection title="Layout" actions={<OrientationSwitch state={state} patch={patch} />}>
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
  // the Shader style uses 3–6 opaque colours, without shapes to place
  const shader = state.style === "shader"
  const maxColors = shader ? SHADER_MAX_COLORS : MAX_COLORS
  const minColors = shader ? SHADER_MIN_COLORS : MIN_COLORS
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
          <PanelIcon label="Add color" disabled={state.colors.length >= maxColors} onClick={() => set((s) => addColor(s, randomColors(1)[0]))}>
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
            <div key={i} className={cn("grid items-center gap-1", shader ? "grid-cols-[minmax(0,1fr)_28px]" : "grid-cols-[minmax(0,1fr)_28px_28px]")}>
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
                {shader ? (
                  <span className="pr-2 text-muted-foreground">{i + 1}</span>
                ) : (
                  <>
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
                  </>
                )}
              </div>
              {!shader && (
                <PanelIcon label={hidden ? "Show color" : "Hide color"} onClick={() => set((s) => ({ ...s, hidden: s.hidden.map((h, j) => (j === i ? !h : h)) }))}>
                  {hidden ? <EyeOff /> : <Eye />}
                </PanelIcon>
              )}
              <PanelIcon label="Remove color" disabled={state.colors.length <= minColors} onClick={() => set((s) => removeColor(s, i))}>
                <Minus />
              </PanelIcon>
            </div>
          )
        })}
      </div>
      {!shader && (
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

/**
 * Settings of the Shader style: shape, noise, light, camera and the shape's placement.
 * Controls a shape does not use are hidden (spiral and zoom: sphere only; distance: plane and water).
 */
function ShaderSection({ state, set, checkpoint }: Props) {
  const p = state.shader
  const sphere = p.shape === "sphere"
  const setShader = (v: Partial<ShaderParams>, record?: boolean) => set((s) => ({ ...s, shader: { ...s.shader, ...v } }), record)
  const field = (key: NumericKey, prefix: string, title: string, o: { min: number; max: number; step: number; decimals: number; scrub?: number; unit?: string }) => (
    <NumberField
      prefix={prefix}
      title={title}
      value={p[key]}
      {...o}
      onScrubStart={checkpoint}
      onChange={(v, r) => setShader({ [key]: v }, r)}
    />
  )
  const angle = { min: -360, max: 360, step: 10, decimals: 0, scrub: 1, unit: "°" }
  const offset = { min: -50, max: 50, step: 0.1, decimals: 2, scrub: 0.02 }

  return (
    <PanelSection
      title="Shader"
      actions={
        <>
          <Popover>
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <button type="button" aria-label="Shader presets" className={iconBtn}>
                    <PresetsIcon />
                  </button>
                </PopoverTrigger>
              </TooltipTrigger>
              <TooltipContent>Shader presets</TooltipContent>
            </Tooltip>
            <PopoverContent align="end" className="w-60 p-2">
              <p className="px-1.5 pt-1 pb-2 text-[11px] font-semibold">Shader presets</p>
              <div className="max-h-80 space-y-0.5 overflow-y-auto">
                {SHADER_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => set((s) => applyShaderPreset(s, preset))}
                    className="grid w-full grid-cols-[minmax(0,1fr)_72px] items-center gap-2 rounded-[5px] p-1.5 text-left hover:bg-muted"
                  >
                    <span className="truncate">
                      {preset.name}
                      <span className="ml-1.5 text-muted-foreground">{SHAPE_LABEL[preset.params.shape]}</span>
                    </span>
                    <span className="flex h-4 overflow-hidden rounded-[4px] ring-1 ring-black/5">
                      {preset.colors.map((c, j) => (
                        <span key={j} className="flex-1" style={{ background: c }} />
                      ))}
                    </span>
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <PanelIcon label="New frame" onClick={() => setShader({ time: randomShaderTime() })}>
            <Dices />
          </PanelIcon>
          <PanelIcon label="Reset shader" onClick={() => set((s) => toShaderStyle(s))}>
            <RefreshCcw />
          </PanelIcon>
        </>
      }
    >
      <Segmented
        label="Shape"
        value={p.shape}
        options={SHADER_SHAPES.map((v) => ({ value: v, label: SHAPE_LABEL[v] }))}
        onChange={(shape) => setShader({ shape })}
      />
      <div className="grid grid-cols-2 items-center gap-2">
        {field("time", "Movements", "Movements – the frame of the noise", { min: -1000, max: 1000, step: 0.1, decimals: 2, scrub: 0.05 })}
        {field("strength", "Strength", "Noise strength", { min: 0.1, max: 100, step: 0.1, decimals: 2, scrub: 0.02 })}
        {field("density", "Density", "Noise density", { min: 0.1, max: 100, step: 0.1, decimals: 2, scrub: 0.01 })}
        {field("brightness", "Light", "Light – how brightly the shape itself is lit (Effects › Bright filters the finished picture)", {
          min: 0.1,
          max: 3,
          step: 0.1,
          decimals: 2,
          scrub: 0.01,
        })}
        {sphere && field("amplitude", "Spiral", "Spiral – how far the sphere twists", { min: 0.1, max: 50, step: 0.1, decimals: 2, scrub: 0.02 })}
      </div>
      <SubLabel>Camera</SubLabel>
      <div className="grid grid-cols-2 items-center gap-2">
        {field("azimuth", "Orbit", "Orbit – moves the camera around the shape (0–360°)", { min: 0, max: 360, step: 10, decimals: 0, scrub: 1, unit: "°" })}
        {field("polar", "Tilt", "Tilt – camera height: 0° looks from above, 90° from the side, 180° from below", { min: 0, max: 180, step: 10, decimals: 0, scrub: 1, unit: "°" })}
        {sphere
          ? field("zoom", "Zoom", "Camera zoom", { min: 0.1, max: 10, step: 0.1, decimals: 2, scrub: 0.01 })
          : field("distance", "Distance", "Camera distance", { min: 0, max: 20, step: 0.1, decimals: 2, scrub: 0.05 })}
      </div>
      <SubLabel>Position</SubLabel>
      <div className="grid grid-cols-3 items-center gap-2">
        {field("positionX", "X", "Position X", offset)}
        {field("positionY", "Y", "Position Y", offset)}
        {field("positionZ", "Z", "Position Z", offset)}
      </div>
      <SubLabel>Rotation</SubLabel>
      <div className="grid grid-cols-3 items-center gap-2">
        {field("rotationX", "X", "Rotation X", angle)}
        {field("rotationY", "Y", "Rotation Y", angle)}
        {field("rotationZ", "Z", "Rotation Z", angle)}
      </div>
    </PanelSection>
  )
}

type NumericKey = { [K in keyof ShaderParams]: ShaderParams[K] extends number ? K : never }[keyof ShaderParams]

const SHAPE_LABEL: Record<ShaderShape, string> = { plane: "Plane", sphere: "Sphere", water: "Water" }

/** Figma-style segmented control. */
function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid h-7 auto-cols-fr grid-flow-col gap-0.5 rounded-[5px] bg-muted p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "truncate rounded-[4px] px-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground",
            value === o.value && "bg-background text-foreground shadow-xs ring-1 ring-black/5",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/**
 * Canvas orientation as a two-way segmented control: the active side shows the current
 * orientation (none for a square canvas); choosing the other side swaps width and height.
 */
function OrientationSwitch({ state, patch }: Pick<Props, "state" | "patch">) {
  const current = state.width > state.height ? "landscape" : state.height > state.width ? "portrait" : null
  const options = [
    { value: "landscape", label: "Landscape", Icon: RectangleHorizontal },
    { value: "portrait", label: "Portrait", Icon: RectangleVertical },
  ] as const
  return (
    <div role="radiogroup" aria-label="Orientation" className="mr-2 flex h-6 gap-0.5 rounded-[5px] bg-muted p-0.5">
      {options.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={current === value}
          aria-label={label}
          title={label}
          onClick={() => current && current !== value && patch({ width: state.height, height: state.width })}
          className={cn(
            "flex items-center rounded-[4px] px-1.5 text-muted-foreground transition-colors hover:text-foreground",
            current === value && "bg-background text-foreground shadow-xs ring-1 ring-black/5",
          )}
        >
          <Icon className="size-3.5" />
        </button>
      ))}
    </div>
  )
}

function SubLabel({ children }: { children: React.ReactNode }) {
  return <p className="pt-1 text-muted-foreground">{children}</p>
}

function EffectsSection({ state, patch, checkpoint }: Props) {
  return (
    <PanelSection
      title="Effects"
      actions={
        <PanelIcon label="Reset effects" onClick={() => patch(state.style === "shader" ? { ...SHADER_FILTERS } : { ...DEFAULT_FILTERS })}>
          <RefreshCcw />
        </PanelIcon>
      }
    >
      <div className="grid grid-cols-2 items-center gap-2">
        <NumberField prefix="Blur" title="Blur – drag to adjust" value={Math.round(state.blur)} min={0} max={100} unit="%" onScrubStart={checkpoint} onChange={(v, r) => patch({ blur: v }, r)} />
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
      </div>
    </PanelSection>
  )
}

/** Grain by displacement: intensity (strength) and size (coarseness). */
function GrainSection({ state, patch, checkpoint }: Props) {
  return (
    <PanelSection
      title="Grain"
      actions={
        <PanelIcon label="Reset grain" onClick={() => patch(state.style === "shader" ? { ...SHADER_GRAIN } : { ...DEFAULT_GRAIN })}>
          <RefreshCcw />
        </PanelIcon>
      }
    >
      <div className="grid grid-cols-2 items-center gap-2">
        <NumberField
          prefix="Intensity"
          title="Intensity – how strong the grain is"
          value={Math.round(state.grain * 100)}
          min={0}
          max={100}
          unit="%"
          onScrubStart={checkpoint}
          onChange={(v, r) => patch({ grain: v / 100 }, r)}
        />
        <NumberField
          prefix="Size"
          title="Size – how coarse the grain is (0 % = finest, per pixel)"
          value={Math.round(state.grainSize)}
          min={0}
          max={100}
          unit="%"
          onScrubStart={checkpoint}
          onChange={(v, r) => patch({ grainSize: v }, r)}
        />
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
  decimals = 0,
  scrub: perPxValue,
  onChange,
  onScrubStart,
}: {
  prefix: string
  value: number
  min: number
  max: number
  unit?: string
  title?: string
  /** arrow-key step (Shift ×10) */
  step?: number
  /** decimals the value is rounded to */
  decimals?: number
  /** value change per dragged pixel (default: the range over 200 px) */
  scrub?: number
  onChange: (v: number, record?: boolean) => void
  onScrubStart?: () => void
}) {
  const k = 10 ** decimals
  const clamp = (n: number) => Math.round(Math.min(max, Math.max(min, n)) * k) / k

  const scrub = (e: React.PointerEvent<HTMLSpanElement>) => {
    e.preventDefault()
    onScrubStart?.()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const startX = e.clientX
    const start = value
    const perPx = perPxValue ?? (max - min) / 200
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
        value={String(value)}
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
