export type MeshPoint = {
  id: string
  x: number // 0..1
  y: number // 0..1
  color: string // #rrggbb
  radius: number // 0.1..1.5 (relative to canvas height)
}

export type MeshState = {
  background: string
  points: MeshPoint[]
  blur: number // 0..1  – softness of the colour transitions
  warp: number // 0..1  – liquid distortion strength
  warpScale: number // 0..1 – size of the distortion waves
  grain: number // 0..1  – film grain / noise
  seed: number
  aspect: AspectKey
  animate: boolean
  speed: number // 0..1
}

export const ASPECTS = {
  "16:9": { w: 16, h: 9, label: "16:9 · Desktop" },
  "4:3": { w: 4, h: 3, label: "4:3 · Classic" },
  "3:2": { w: 3, h: 2, label: "3:2 · Photo" },
  "1:1": { w: 1, h: 1, label: "1:1 · Square" },
  "4:5": { w: 4, h: 5, label: "4:5 · Instagram" },
  "9:16": { w: 9, h: 16, label: "9:16 · Story / Phone" },
  "21:9": { w: 21, h: 9, label: "21:9 · Ultrawide" },
} as const

export type AspectKey = keyof typeof ASPECTS

export const MAX_POINTS = 12

export type Palette = { name: string; background: string; colors: string[] }

export const PALETTES: Palette[] = [
  { name: "Aurora", background: "#0b1026", colors: ["#00f5d4", "#7b2ff7", "#f72585", "#4cc9f0", "#3a0ca3"] },
  { name: "Peach Fuzz", background: "#ffe5d9", colors: ["#ffb4a2", "#e5989b", "#ffcdb2", "#b5838d", "#fec89a"] },
  { name: "Lagoon", background: "#caf0f8", colors: ["#0077b6", "#00b4d8", "#90e0ef", "#48cae4", "#023e8a"] },
  { name: "Sunset", background: "#ff9e00", colors: ["#ff0054", "#ff5400", "#ffbd00", "#9e0059", "#390099"] },
  { name: "Mint Candy", background: "#f1fffa", colors: ["#a7f3d0", "#fbcfe8", "#c7d2fe", "#fde68a", "#99f6e4"] },
  { name: "Nebula", background: "#10002b", colors: ["#240046", "#7b2cbf", "#c77dff", "#e0aaff", "#5a189a"] },
  { name: "Citrus", background: "#fefae0", colors: ["#ccd5ae", "#e9edc9", "#faedcd", "#d4a373", "#f4a261"] },
  { name: "Forest", background: "#081c15", colors: ["#1b4332", "#2d6a4f", "#52b788", "#95d5b2", "#40916c"] },
  { name: "Cotton", background: "#fdf2f8", colors: ["#f9a8d4", "#a5b4fc", "#93c5fd", "#fcd34d", "#c4b5fd"] },
  { name: "Ember", background: "#1a0000", colors: ["#9d0208", "#d00000", "#e85d04", "#faa307", "#370617"] },
  { name: "Glacier", background: "#f8fafc", colors: ["#e0f2fe", "#bae6fd", "#c7d2fe", "#ddd6fe", "#a5f3fc"] },
  { name: "Neon", background: "#000000", colors: ["#39ff14", "#ff00ff", "#00ffff", "#ffff00", "#ff3131"] },
  { name: "Desert", background: "#edc9af", colors: ["#c08552", "#895737", "#f3e9dc", "#dab49d", "#5e3023"] },
  { name: "Ocean Night", background: "#03045e", colors: ["#0096c7", "#48cae4", "#7209b7", "#023e8a", "#00b4d8"] },
  { name: "Berry", background: "#2b0a3d", colors: ["#ff4d6d", "#c9184a", "#ff8fa3", "#590d22", "#a4133c"] },
  { name: "Pastel Dream", background: "#fff1e6", colors: ["#cdb4db", "#ffc8dd", "#ffafcc", "#bde0fe", "#a2d2ff"] },
]

export const uid = () => Math.random().toString(36).slice(2, 10)

const rand = (min: number, max: number) => min + Math.random() * (max - min)

export function hslToHex(h: number, s: number, l: number) {
  s /= 100
  l /= 100
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  const hex = (v: number) =>
    Math.round(v * 255)
      .toString(16)
      .padStart(2, "0")
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`
}

/** Generates a harmonious random palette (analogous / triadic / complementary). */
export function randomPalette(count = 5): { background: string; colors: string[] } {
  const base = rand(0, 360)
  const modes = [
    [0, 25, 50, -25, -50],
    [0, 120, 240, 30, 150],
    [0, 180, 30, 210, -30],
    [0, 60, 120, 180, 240],
  ]
  const offsets = modes[Math.floor(Math.random() * modes.length)]
  const dark = Math.random() < 0.35
  const colors = Array.from({ length: count }, (_, i) =>
    hslToHex((base + offsets[i % offsets.length] + rand(-10, 10) + 360) % 360, rand(60, 95), dark ? rand(35, 65) : rand(55, 80))
  )
  const background = dark ? hslToHex(base, rand(30, 60), rand(5, 14)) : hslToHex(base, rand(40, 90), rand(88, 96))
  return { background, colors }
}

export function randomPoints(colors: string[]): MeshPoint[] {
  return colors.map((color) => ({
    id: uid(),
    x: rand(0.05, 0.95),
    y: rand(0.05, 0.95),
    color,
    radius: rand(0.45, 0.85),
  }))
}

export function applyPalette(state: MeshState, palette: { background: string; colors: string[] }): MeshState {
  const colors = palette.colors
  let points = state.points.map((p, i) => ({ ...p, color: colors[i % colors.length] }))
  if (points.length === 0) points = randomPoints(colors)
  return { ...state, background: palette.background, points }
}

export function defaultState(): MeshState {
  const p = PALETTES[0]
  return {
    background: p.background,
    points: [
      { id: uid(), x: 0.12, y: 0.18, color: p.colors[0], radius: 0.7 },
      { id: uid(), x: 0.85, y: 0.12, color: p.colors[1], radius: 0.75 },
      { id: uid(), x: 0.55, y: 0.55, color: p.colors[2], radius: 0.6 },
      { id: uid(), x: 0.15, y: 0.9, color: p.colors[3], radius: 0.65 },
      { id: uid(), x: 0.9, y: 0.88, color: p.colors[4], radius: 0.7 },
    ],
    blur: 0.6,
    warp: 0.3,
    warpScale: 0.35,
    grain: 0.12,
    seed: 42,
    aspect: "16:9",
    animate: false,
    speed: 0.3,
  }
}

export function generateRandom(prev: MeshState): MeshState {
  const usePreset = Math.random() < 0.4
  const pal = usePreset ? PALETTES[Math.floor(Math.random() * PALETTES.length)] : randomPalette(rand(4, 7) | 0)
  return {
    ...prev,
    background: pal.background,
    points: randomPoints(pal.colors),
    blur: rand(0.4, 0.85),
    warp: rand(0.1, 0.7),
    warpScale: rand(0.2, 0.7),
    seed: Math.floor(rand(0, 1000)),
  }
}

// ---- share-link (de)serialisation ------------------------------------------

export function encodeState(s: MeshState): string {
  const compact = {
    b: s.background,
    p: s.points.map((p) => [round(p.x), round(p.y), p.color, round(p.radius)]),
    bl: round(s.blur),
    w: round(s.warp),
    ws: round(s.warpScale),
    g: round(s.grain),
    sd: s.seed,
    a: s.aspect,
    an: s.animate ? 1 : 0,
    sp: round(s.speed),
  }
  return btoa(JSON.stringify(compact)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

export function decodeState(str: string): MeshState | null {
  try {
    const json = atob(str.replace(/-/g, "+").replace(/_/g, "/"))
    const c = JSON.parse(json)
    const d = defaultState()
    return {
      background: c.b ?? d.background,
      points: (c.p as [number, number, string, number][]).slice(0, MAX_POINTS).map(([x, y, color, radius]) => ({
        id: uid(),
        x,
        y,
        color,
        radius,
      })),
      blur: c.bl ?? d.blur,
      warp: c.w ?? d.warp,
      warpScale: c.ws ?? d.warpScale,
      grain: c.g ?? d.grain,
      seed: c.sd ?? d.seed,
      aspect: c.a in ASPECTS ? c.a : d.aspect,
      animate: !!c.an,
      speed: c.sp ?? d.speed,
    }
  } catch {
    return null
  }
}

const round = (n: number) => Math.round(n * 1000) / 1000
