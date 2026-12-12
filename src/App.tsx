import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  BookmarkPlus,
  Check,
  Copy,
  Dices,
  Download,
  Eye,
  EyeOff,
  Link2,
  Moon,
  Palette as PaletteIcon,
  Pause,
  Play,
  Plus,
  Redo2,
  Shuffle,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
  Video,
} from "lucide-react"
import { toast } from "sonner"
import { ColorPicker } from "@/components/color-picker"
import { GradientCanvas } from "@/components/gradient-canvas"
import { SliderField } from "@/components/slider-field"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useHistory } from "@/hooks/use-history"
import { useSaved } from "@/hooks/use-saved"
import { useTheme } from "@/hooks/use-theme"
import { download, exportSize, toCSS, toSVG } from "@/lib/exporters"
import {
  ASPECTS,
  type AspectKey,
  MAX_POINTS,
  type MeshState,
  PALETTES,
  applyPalette,
  decodeState,
  defaultState,
  encodeState,
  generateRandom,
  randomPalette,
  uid,
} from "@/lib/mesh"
import { render, renderToBlob } from "@/lib/renderer"

type Format = "png" | "jpg" | "webp" | "svg"
const SIZES = [
  { value: "1280", label: "HD · 1280px" },
  { value: "1920", label: "Full HD · 1920px" },
  { value: "2560", label: "QHD · 2560px" },
  { value: "3840", label: "4K · 3840px" },
  { value: "5120", label: "5K · 5120px" },
]

function initialState(): MeshState {
  const hash = window.location.hash.slice(1)
  return (hash && decodeState(hash)) || defaultState()
}

export default function App() {
  const { state, set, checkpoint, undo, redo, canUndo, canRedo } = useHistory<MeshState>(initialState)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showHandles, setShowHandles] = useState(true)
  const [format, setFormat] = useState<Format>("png")
  const [size, setSize] = useState("1920")
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  const timeRef = useRef(0)
  const saved = useSaved()
  const { theme, setTheme } = useTheme()

  const patch = useCallback((p: Partial<MeshState>, record = true) => set((s) => ({ ...s, ...p }), record), [set])

  // keep the share link in the URL
  useEffect(() => {
    const t = setTimeout(() => history.replaceState(null, "", `#${encodeState(state)}`), 300)
    return () => clearTimeout(t)
  }, [state])

  const generate = useCallback(() => {
    set((s) => generateRandom(s))
    setSelectedId(null)
  }, [set])

  const removePoint = useCallback(
    (id: string) => {
      set((s) => (s.points.length <= 1 ? s : { ...s, points: s.points.filter((p) => p.id !== id) }))
      setSelectedId(null)
    },
    [set]
  )

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.closest("input, textarea, [contenteditable], [role=slider]")) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault()
        redo()
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        removePoint(selectedId)
      } else if (e.code === "Space" && !mod && el.tagName !== "BUTTON") {
        e.preventDefault()
        generate()
      } else if (e.key.toLowerCase() === "h" && !mod) {
        setShowHandles((v) => !v)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [undo, redo, selectedId, removePoint, generate])

  const dims = useMemo(() => exportSize(state.aspect, Number(size)), [state.aspect, size])

  const flash = (key: string) => {
    setCopied(key)
    setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500)
  }

  const copy = async (text: string, key: string, msg: string) => {
    await navigator.clipboard.writeText(text)
    flash(key)
    toast.success(msg)
  }

  const doExport = async () => {
    setBusy(true)
    try {
      const name = `mesh-gradient-${dims.width}x${dims.height}`
      if (format === "svg") {
        download(new Blob([toSVG(state, dims.width, dims.height)], { type: "image/svg+xml" }), `${name}.svg`)
      } else {
        const mime = format === "jpg" ? "image/jpeg" : format === "webp" ? "image/webp" : "image/png"
        download(await renderToBlob(state, dims.width, dims.height, mime, timeRef.current), `${name}.${format}`)
      }
      toast.success("Downloaded – no watermark, it's all yours.")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const exportVideo = async () => {
    if (typeof MediaRecorder === "undefined") return toast.error("Video recording is not supported in this browser.")
    setBusy(true)
    try {
      const v = exportSize(state.aspect, 1920)
      const canvas = document.createElement("canvas")
      canvas.width = v.width
      canvas.height = v.height
      const s = { ...state, animate: true }
      render(canvas, s, 0.001)
      const stream = canvas.captureStream(30)
      const mime = ["video/webm;codecs=vp9", "video/webm", "video/mp4"].find((m) => MediaRecorder.isTypeSupported(m))
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 12_000_000 })
      const chunks: Blob[] = []
      rec.ondataavailable = (e) => chunks.push(e.data)
      const done = new Promise((r) => (rec.onstop = r))
      rec.start()
      const duration = 8
      const start = performance.now()
      await new Promise<void>((resolve) => {
        const frame = (now: number) => {
          const el = (now - start) / 1000
          render(canvas, s, 0.001 + el * (0.1 + s.speed * 1.4))
          if (el < duration) requestAnimationFrame(frame)
          else resolve()
        }
        requestAnimationFrame(frame)
      })
      rec.stop()
      await done
      const type = rec.mimeType || "video/webm"
      download(new Blob(chunks, { type }), `mesh-gradient.${type.includes("mp4") ? "mp4" : "webm"}`)
      toast.success("Video exported")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const css = useMemo(() => toCSS(state), [state])
  const selected = state.points.find((p) => p.id === selectedId)

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      {/* Header */}
      <header className="flex h-14 shrink-0 items-center gap-3 border-b px-4">
        <div className="flex items-center gap-2.5">
          <div
            className="size-7 rounded-lg shadow-inner"
            style={{
              background:
                "radial-gradient(at 20% 20%, #00f5d4, transparent 60%), radial-gradient(at 80% 30%, #f72585, transparent 60%), radial-gradient(at 50% 90%, #7b2ff7, transparent 60%), #3a0ca3",
            }}
          />
          <h1 className="text-sm font-semibold tracking-tight">Mesh Gradient Generator</h1>
        </div>
        <div className="hidden items-center gap-1.5 md:flex">
          <Badge variant="secondary">Free</Badge>
          <Badge variant="secondary">No login</Badge>
          <Badge variant="secondary">No watermark</Badge>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <IconButton label="Undo (⌘Z)" onClick={undo} disabled={!canUndo}>
            <Undo2 />
          </IconButton>
          <IconButton label="Redo (⇧⌘Z)" onClick={redo} disabled={!canRedo}>
            <Redo2 />
          </IconButton>
          <Separator orientation="vertical" className="mx-1 h-5!" />
          <IconButton label="Toggle theme" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            {theme === "dark" ? <Sun /> : <Moon />}
          </IconButton>
          <Button variant="ghost" size="icon" asChild>
            <a href="https://github.com/Katastronaut/mesh-gradient-generator" target="_blank" rel="noreferrer" aria-label="Source on GitHub">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.2-3.1-.1-.4-.5-1.6.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.7 18.3 5 18.3 5c.6 1.6.2 2.8.1 3.2.8.8 1.2 1.9 1.2 3.1 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5Z" />
              </svg>
            </a>
          </Button>
          <Button size="sm" onClick={doExport} disabled={busy} className="ml-1">
            <Download /> Export
          </Button>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Canvas */}
        <section className="flex min-h-[55vh] min-w-0 flex-1 flex-col bg-muted/40 bg-[radial-gradient(circle,var(--border)_1px,transparent_1px)] [background-size:20px_20px]">
          <div className="min-h-0 flex-1 p-4 sm:p-8">
            <GradientCanvas
              state={state}
              selectedId={selectedId}
              showHandles={showHandles}
              timeRef={timeRef}
              onSelect={setSelectedId}
              onDragStart={checkpoint}
              onMove={(id, x, y) => set((s) => ({ ...s, points: s.points.map((p) => (p.id === id ? { ...p, x, y } : p)) }), false)}
              onAdd={(x, y) => {
                const pal = randomPalette(1)
                const id = uid()
                set((s) => ({ ...s, points: [...s.points, { id, x, y, color: pal.colors[0], radius: 0.6 }] }))
                setSelectedId(id)
              }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 px-4 pb-4">
            <Button onClick={generate}>
              <Sparkles /> Generate new
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                const pal = Math.random() < 0.5 ? randomPalette(state.points.length) : PALETTES[(Math.random() * PALETTES.length) | 0]
                set((s) => applyPalette(s, pal))
              }}
            >
              <PaletteIcon /> Colors
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                set((s) => ({
                  ...s,
                  points: s.points.map((p) => ({ ...p, x: 0.05 + Math.random() * 0.9, y: 0.05 + Math.random() * 0.9 })),
                }))
              }
            >
              <Shuffle /> Positions
            </Button>
            <Select value={state.aspect} onValueChange={(v) => patch({ aspect: v as AspectKey })}>
              <SelectTrigger className="w-44 bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(ASPECTS).map(([k, a]) => (
                  <SelectItem key={k} value={k}>
                    {a.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <IconButton
              variant="outline"
              label={state.animate ? "Pause animation" : "Animate"}
              onClick={() => patch({ animate: !state.animate })}
            >
              {state.animate ? <Pause /> : <Play />}
            </IconButton>
            <IconButton variant="outline" label={showHandles ? "Hide handles (H)" : "Show handles (H)"} onClick={() => setShowHandles((v) => !v)}>
              {showHandles ? <EyeOff /> : <Eye />}
            </IconButton>
          </div>
          <p className="hidden pb-3 text-center text-xs text-muted-foreground sm:block">
            Drag points to move · Double-click canvas to add · Del removes · Space generates · ⌘Z undo
          </p>
        </section>

        {/* Sidebar */}
        <aside className="flex min-h-0 w-full shrink-0 flex-col border-t lg:w-[360px] lg:border-t-0 lg:border-l">
          <Tabs defaultValue="colors" className="flex min-h-0 flex-1 flex-col gap-0">
            <div className="border-b p-3">
              <TabsList className="w-full">
                <TabsTrigger value="colors">Colors</TabsTrigger>
                <TabsTrigger value="effects">Effects</TabsTrigger>
                <TabsTrigger value="export">Export</TabsTrigger>
                <TabsTrigger value="saved">Saved</TabsTrigger>
              </TabsList>
            </div>
            <ScrollArea className="min-h-0 flex-1 [&_[data-slot=scroll-area-viewport]>div]:block!">
              {/* COLORS */}
              <TabsContent value="colors" className="space-y-6 p-4">
                <Section title="Palettes">
                  <div className="grid grid-cols-4 gap-2">
                    {PALETTES.map((pal) => (
                      <Tooltip key={pal.name}>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() => set((s) => applyPalette(s, pal))}
                            className="h-9 overflow-hidden rounded-md border transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            style={{
                              background: `linear-gradient(135deg, ${[pal.background, ...pal.colors].join(", ")})`,
                            }}
                            aria-label={pal.name}
                          />
                        </TooltipTrigger>
                        <TooltipContent>{pal.name}</TooltipContent>
                      </Tooltip>
                    ))}
                  </div>
                  <Button variant="outline" size="sm" className="w-full" onClick={() => set((s) => applyPalette(s, randomPalette(s.points.length)))}>
                    <Dices /> Random palette
                  </Button>
                </Section>

                <Separator />

                <Section title="Background">
                  <div className="flex items-center gap-3">
                    <ColorPicker
                      color={state.background}
                      onOpenChange={(o) => o && checkpoint()}
                      onChange={(c, rec) => patch({ background: c }, rec)}
                    />
                    <span className="font-mono text-sm uppercase">{state.background}</span>
                  </div>
                </Section>

                <Separator />

                <Section
                  title={`Color points (${state.points.length}/${MAX_POINTS})`}
                  action={
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={state.points.length >= MAX_POINTS}
                      onClick={() => {
                        const id = uid()
                        set((s) => ({
                          ...s,
                          points: [...s.points, { id, x: Math.random(), y: Math.random(), color: randomPalette(1).colors[0], radius: 0.6 }],
                        }))
                        setSelectedId(id)
                      }}
                    >
                      <Plus /> Add
                    </Button>
                  }
                >
                  <div className="space-y-1">
                    {state.points.map((p, i) => (
                      <div
                        key={p.id}
                        onClick={() => setSelectedId(p.id)}
                        className={
                          "flex items-center gap-3 rounded-lg border p-2 transition-colors " +
                          (selectedId === p.id ? "border-primary/40 bg-accent" : "border-transparent hover:bg-accent/50")
                        }
                      >
                        <ColorPicker
                          color={p.color}
                          onOpenChange={(o) => o && checkpoint()}
                          onChange={(c, rec) =>
                            set((s) => ({ ...s, points: s.points.map((q) => (q.id === p.id ? { ...q, color: c } : q)) }), rec)
                          }
                        />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center justify-between font-mono text-xs">
                            <span className="uppercase">{p.color}</span>
                            <span className="text-muted-foreground">#{i + 1}</span>
                          </div>
                          <SliderField
                            label=""
                            value={p.radius}
                            min={0.1}
                            max={1.5}
                            onCheckpoint={checkpoint}
                            format={() => ""}
                            onChange={(v, rec) =>
                              set((s) => ({ ...s, points: s.points.map((q) => (q.id === p.id ? { ...q, radius: v } : q)) }), rec)
                            }
                          />
                        </div>
                        <IconButton
                          label="Remove point"
                          size="icon-sm"
                          disabled={state.points.length <= 1}
                          onClick={(e) => {
                            e.stopPropagation()
                            removePoint(p.id)
                          }}
                        >
                          <Trash2 />
                        </IconButton>
                      </div>
                    ))}
                  </div>
                  {selected && (
                    <p className="text-xs text-muted-foreground">
                      Selected point at {Math.round(selected.x * 100)}% / {Math.round(selected.y * 100)}% – the slider controls its size.
                    </p>
                  )}
                </Section>
              </TabsContent>

              {/* EFFECTS */}
              <TabsContent value="effects" className="space-y-6 p-4">
                <Section title="Shape">
                  <SliderField label="Blur / Softness" value={state.blur} onCheckpoint={checkpoint} onChange={(v, r) => patch({ blur: v }, r)} />
                  <SliderField label="Warp" value={state.warp} onCheckpoint={checkpoint} onChange={(v, r) => patch({ warp: v }, r)} />
                  <SliderField
                    label="Warp frequency"
                    value={state.warpScale}
                    onCheckpoint={checkpoint}
                    onChange={(v, r) => patch({ warpScale: v }, r)}
                  />
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <SliderField
                        label="Seed"
                        value={state.seed}
                        min={0}
                        max={999}
                        step={1}
                        format={(v) => String(v)}
                        onCheckpoint={checkpoint}
                        onChange={(v, r) => patch({ seed: v }, r)}
                      />
                    </div>
                    <IconButton label="Random seed" variant="outline" size="icon-sm" onClick={() => patch({ seed: Math.floor(Math.random() * 1000) })}>
                      <Dices />
                    </IconButton>
                  </div>
                </Section>
                <Separator />
                <Section title="Texture">
                  <SliderField label="Noise / Grain" value={state.grain} onCheckpoint={checkpoint} onChange={(v, r) => patch({ grain: v }, r)} />
                </Section>
                <Separator />
                <Section title="Animation">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="animate" className="text-xs">
                      Animate gradient
                    </Label>
                    <Switch id="animate" checked={state.animate} onCheckedChange={(v) => patch({ animate: v })} />
                  </div>
                  <SliderField label="Speed" value={state.speed} onCheckpoint={checkpoint} onChange={(v, r) => patch({ speed: v }, r)} />
                </Section>
                <Separator />
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    const d = defaultState()
                    patch({ blur: d.blur, warp: d.warp, warpScale: d.warpScale, grain: d.grain, speed: d.speed })
                  }}
                >
                  Reset effects
                </Button>
              </TabsContent>

              {/* EXPORT */}
              <TabsContent value="export" className="space-y-6 p-4">
                <Section title="Image">
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    value={format}
                    onValueChange={(v) => v && setFormat(v as Format)}
                    className="w-full"
                  >
                    {(["png", "jpg", "webp", "svg"] as const).map((f) => (
                      <ToggleGroupItem key={f} value={f} className="flex-1 uppercase">
                        {f}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                  <div className="flex items-center gap-2">
                    <Select value={size} onValueChange={setSize}>
                      <SelectTrigger className="flex-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SIZES.map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">
                      {dims.width}×{dims.height}
                    </span>
                  </div>
                  <Button className="w-full" onClick={doExport} disabled={busy}>
                    <Download /> Download {format.toUpperCase()}
                  </Button>
                  {format === "svg" && (
                    <p className="text-xs text-muted-foreground">
                      SVG uses native gradients and filters – a close, fully scalable approximation of the WebGL preview.
                    </p>
                  )}
                </Section>
                <Separator />
                <Section title="Video">
                  <Button variant="outline" className="w-full" onClick={exportVideo} disabled={busy}>
                    <Video /> {busy ? "Recording…" : "Record 8s animation"}
                  </Button>
                  <p className="text-xs text-muted-foreground">Exports a 1920px WebM loop of the animated gradient.</p>
                </Section>
                <Separator />
                <Section
                  title="CSS"
                  action={
                    <Button size="xs" variant="outline" onClick={() => copy(css, "css", "CSS copied")}>
                      {copied === "css" ? <Check /> : <Copy />} Copy
                    </Button>
                  }
                >
                  <pre className="max-h-56 overflow-auto rounded-lg bg-muted p-3 font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap">{css}</pre>
                  <p className="text-xs text-muted-foreground">Pure CSS radial gradients (warp and grain are not possible in plain CSS).</p>
                </Section>
                <Separator />
                <Section title="Share">
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" size="sm" onClick={() => copy(window.location.href.split("#")[0] + "#" + encodeState(state), "link", "Link copied")}>
                      {copied === "link" ? <Check /> : <Link2 />} Copy link
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => copy(toSVG(state, dims.width, dims.height), "svg", "SVG code copied")}>
                      {copied === "svg" ? <Check /> : <Copy />} Copy SVG
                    </Button>
                  </div>
                </Section>
              </TabsContent>

              {/* SAVED */}
              <TabsContent value="saved" className="space-y-4 p-4">
                <Button
                  className="w-full"
                  onClick={() => {
                    saved.save(state)
                    toast.success("Saved in this browser")
                  }}
                >
                  <BookmarkPlus /> Save current gradient
                </Button>
                <p className="text-xs text-muted-foreground">Stored locally in your browser – no account needed.</p>
                {saved.items.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Nothing saved yet.</div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {saved.items.map((item) => (
                      <div key={item.id} className="group relative overflow-hidden rounded-lg border">
                        <button
                          type="button"
                          className="block w-full"
                          onClick={() => {
                            const s = decodeState(item.code)
                            if (s) set(s)
                          }}
                        >
                          <img src={item.thumb} alt="Saved gradient" className="aspect-[8/5] w-full object-cover" />
                        </button>
                        <Button
                          size="icon-xs"
                          variant="secondary"
                          className="absolute top-1.5 right-1.5 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                          aria-label="Delete saved gradient"
                          onClick={() => saved.remove(item.id)}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            </ScrollArea>
          </Tabs>
        </aside>
      </main>
    </div>
  )
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function IconButton({
  label,
  children,
  variant = "ghost",
  size = "icon",
  ...props
}: React.ComponentProps<typeof Button> & { label: string }) {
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
