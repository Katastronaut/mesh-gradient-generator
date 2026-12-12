import { useState } from "react"
import { HexAlphaColorPicker } from "react-colorful"
import { ChevronsUpDown, Pipette } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Props = {
  color: string
  onChange: (color: string, record?: boolean) => void
}

type RGBA = { r: number; g: number; b: number; a: number }

function toRgba(hex: string): RGBA {
  const h = hex.replace("#", "")
  const n = parseInt(h.slice(0, 6), 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: h.length === 8 ? +(parseInt(h.slice(6), 16) / 255).toFixed(2) : 1 }
}

function toHex({ r, g, b, a }: RGBA) {
  const x = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")
  return `#${x(r)}${x(g)}${x(b)}${a < 1 ? x(a * 255) : ""}`
}

function mix(hex: string, target: number, t: number) {
  const c = toRgba(hex)
  return toHex({ r: c.r + (target - c.r) * t, g: c.g + (target - c.g) * t, b: c.b + (target - c.b) * t, a: 1 })
}

const STEPS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]

type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> }

export function ColorPickerPanel({ color, onChange }: Props) {
  const [mode, setMode] = useState<"hex" | "rgba">("hex")
  const [hexText, setHexText] = useState<string | null>(null)
  const rgba = toRgba(color)
  const EyeDropper = (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper

  return (
    <div className="w-60 space-y-3">
      <HexAlphaColorPicker color={color} onChange={(c) => onChange(c, false)} className="mesh-color-picker" />

      <div className="flex items-center gap-1.5">
        <Button
          variant="ghost"
          size="sm"
          className="w-16 shrink-0 justify-between px-1.5 text-xs font-semibold uppercase"
          onClick={() => setMode((m) => (m === "hex" ? "rgba" : "hex"))}
        >
          {mode} <ChevronsUpDown className="size-3" />
        </Button>
        {mode === "hex" ? (
          <Input
            className="h-7 font-mono text-xs uppercase"
            spellCheck={false}
            value={hexText ?? color.replace("#", "")}
            onFocus={() => setHexText(color.replace("#", ""))}
            onBlur={() => setHexText(null)}
            onChange={(e) => {
              const v = e.target.value.replace("#", "")
              setHexText(v)
              if (/^([0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)) onChange(`#${v.toLowerCase()}`)
            }}
          />
        ) : (
          (["r", "g", "b", "a"] as const).map((k) => (
            <Input
              key={k}
              aria-label={k.toUpperCase()}
              className="h-7 px-1 text-center font-mono text-xs"
              type="number"
              min={0}
              max={k === "a" ? 1 : 255}
              step={k === "a" ? 0.05 : 1}
              value={rgba[k]}
              onChange={(e) => onChange(toHex({ ...rgba, [k]: Number(e.target.value) }))}
            />
          ))
        )}
        {EyeDropper && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            aria-label="Pick color from screen"
            onClick={async () => {
              try {
                const res = await new EyeDropper().open()
                onChange(res.sRGBHex.toLowerCase())
              } catch {
                /* cancelled */
              }
            }}
          >
            <Pipette />
          </Button>
        )}
      </div>

      <Swatches label="Tints" colors={STEPS.map((t) => mix(color, 255, t))} onPick={onChange} />
      <Swatches label="Shades" colors={STEPS.map((t) => mix(color, 0, t))} onPick={onChange} />
    </div>
  )
}

function Swatches({ label, colors, onPick }: { label: string; colors: string[]; onPick: (c: string) => void }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">{label}:</p>
      <div className="flex justify-between">
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={c}
            onClick={() => onPick(c)}
            className="size-5 rounded-[5px] ring-1 ring-black/5 transition-transform hover:scale-110"
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  )
}
