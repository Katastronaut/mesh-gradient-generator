import { useEffect, useState } from "react"
import { HexColorPicker } from "react-colorful"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

type Props = {
  color: string
  onChange: (color: string, record?: boolean) => void
  onOpenChange?: (open: boolean) => void
  className?: string
  children?: React.ReactNode
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

export function ColorPicker({ color, onChange, onOpenChange, className, children }: Props) {
  const [text, setText] = useState(color)
  useEffect(() => setText(color), [color])

  return (
    <Popover onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        {children ?? (
          <button
            type="button"
            aria-label={`Pick color ${color}`}
            className={cn("size-8 shrink-0 rounded-md border shadow-sm transition-transform hover:scale-105", className)}
            style={{ background: color }}
          />
        )}
      </PopoverTrigger>
      <PopoverContent className="w-auto space-y-3 p-3" align="start">
        <HexColorPicker color={color} onChange={(c) => onChange(c, false)} />
        <Input
          value={text}
          spellCheck={false}
          className="h-8 font-mono uppercase"
          onChange={(e) => {
            const v = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`
            setText(v)
            if (HEX.test(v)) onChange(normalize(v))
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

function normalize(v: string) {
  if (v.length === 4) return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`.toLowerCase()
  return v.toLowerCase()
}
