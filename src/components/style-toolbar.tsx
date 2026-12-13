import { Hexagon, Torus, Waves } from "lucide-react"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { RenderStyle } from "@/lib/mesh"
import { cn } from "@/lib/utils"

const STYLES: { value: RenderStyle; label: string; hint: string; Icon: typeof Hexagon }[] = [
  { value: "mesh", label: "Mesh", hint: "Angular shapes, one shared blur", Icon: Hexagon },
  { value: "flow", label: "Flow", hint: "Curved shapes, crisp folds and wide glows", Icon: Waves },
  { value: "shader", label: "Shader", hint: "3D noise plane, sphere or water, as a still", Icon: Torus },
]

/** Floating toolbar at the bottom centre of the canvas, like Figma's: the gradient style as a segmented control. */
export function StyleToolbar({ value, onChange, className }: { value: RenderStyle; onChange: (s: RenderStyle) => void; className?: string }) {
  return (
    <div
      role="radiogroup"
      aria-label="Gradient style"
      className={cn("flex items-center gap-1 rounded-[13px] border bg-background p-1.5 shadow-[0_2px_14px_rgba(0,0,0,0.12)]", className)}
    >
      {STYLES.map(({ value: v, label, hint, Icon }) => (
        <Tooltip key={v}>
          <TooltipTrigger asChild>
            <button
              type="button"
              role="radio"
              aria-checked={value === v}
              onClick={() => onChange(v)}
              className={cn(
                "flex h-10 items-center gap-2 rounded-[8px] px-3.5 text-[13px] font-medium transition-colors",
                value === v ? "bg-[#0d99ff] text-white" : "text-foreground hover:bg-muted",
              )}
            >
              <Icon className="size-[18px]" strokeWidth={1.75} />
              {label}
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">{hint}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  )
}
