import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"

type Props = {
  label: string
  value: number
  onChange: (v: number, record?: boolean) => void
  onCheckpoint: () => void
  min?: number
  max?: number
  step?: number
  format?: (v: number) => string
}

export function SliderField({ label, value, onChange, onCheckpoint, min = 0, max = 1, step = 0.01, format }: Props) {
  return (
    <div className="space-y-2.5">
      {label && (
      <div className="flex items-center justify-between">
        <Label className="text-xs font-medium">{label}</Label>
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {format ? format(value) : `${Math.round(((value - min) / (max - min)) * 100)}%`}
        </span>
      </div>
      )}
      <Slider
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
