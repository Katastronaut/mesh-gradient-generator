import { useMemo, useState } from "react"
import { Check, Copy } from "lucide-react"
import { toast } from "sonner"
import { ScrollArea } from "@/components/ui/scroll-area"
import { buildCSS } from "@/lib/export"
import type { MeshState } from "@/lib/mesh"
import { cn } from "@/lib/utils"

/** Read-only CSS code block with a copy action, shown in place of the export button. */
export function CssCode({ state, className }: { state: MeshState; className?: string }) {
  const css = useMemo(() => buildCSS(state), [state])
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(css)
      setCopied(true)
      toast.success("CSS copied")
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error("Copy failed – select the code and copy it manually.")
    }
  }

  return (
    <div className={cn("relative rounded-md border bg-muted", className)}>
      <ScrollArea viewportClassName="max-h-40">
        <pre
          aria-label="CSS code"
          tabIndex={0}
          className="p-2 pr-9 font-mono text-[11px] leading-4 whitespace-pre-wrap [overflow-wrap:anywhere] text-foreground/80 select-text"
        >
          {css}
        </pre>
      </ScrollArea>
      <button
        type="button"
        onClick={copy}
        aria-label="Copy CSS"
        title="Copy CSS"
        className="absolute top-1 right-1 flex size-7 items-center justify-center rounded-md border bg-background text-foreground/80 shadow-xs transition-colors hover:bg-muted [&_svg]:size-3.5"
      >
        {copied ? <Check /> : <Copy />}
      </button>
    </div>
  )
}
