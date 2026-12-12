// ---------------------------------------------------------------------------
// Data model
// ---------------------------------------------------------------------------

/** One blurred colour blob. Positions are relative to the canvas and may lie outside it (-0.4 … 1.4). */
export type Blob = {
  id: string
  color: number // index into MeshState.colors
  x: number
  y: number
  seed: number // drives the organic outline of the blob
}

export type GrainType = "svg" | "image"

export type MeshState = {
  colors: string[] // #rrggbb or #rrggbbaa
  hidden: boolean[] // per colour, toggled with the eye icon
  blobs: Blob[]
  grain: number // 0 … 1
  grainType: GrainType
  blur: number // 0 … 100
  contrast: number // 100 … 200
  brightness: number // 100 … 200
  hue: number // 0 … 360
  width: number
  height: number
  lockRatio: boolean
  scale: number // export multiplier: 0.5 | 1 | 2
}

export const MIN_COLORS = 2
export const MAX_COLORS = 8
export const BLOBS_PER_COLOR = 2

export const RATIOS: [number, number][] = [
  [1, 1], [2, 1], [3, 1], [3, 2], [4, 3], [7, 4], [8, 7], [16, 9],
  [1, 2], [1, 3], [2, 3], [3, 4], [4, 7], [7, 8], [9, 16],
]

export const SIZE_PRESETS: { group: string; items: { name: string; w: number; h: number }[] }[] = [
  {
    group: "Facebook",
    items: [
      { name: "News Feed", w: 1200, h: 1200 },
      { name: "Stories", w: 1080, h: 1920 },
      { name: "Profile Picture", w: 720, h: 720 },
      { name: "Cover Photo", w: 830, h: 312 },
      { name: "Event Photo", w: 1336, h: 700 },
      { name: "Group Photo", w: 640, h: 334 },
      { name: "Open Graph", w: 1200, h: 630 },
    ],
  },
  {
    group: "Instagram",
    items: [
      { name: "Feed", w: 1200, h: 1200 },
      { name: "Stories", w: 1080, h: 1920 },
      { name: "Reels", w: 1080, h: 1920 },
    ],
  },
  {
    group: "YouTube",
    items: [
      { name: "Thumbnail", w: 1280, h: 720 },
      { name: "Banner", w: 2560, h: 1440 },
      { name: "Video (4K)", w: 3840, h: 2160 },
    ],
  },
  {
    group: "X / Twitter",
    items: [
      { name: "Image", w: 1200, h: 675 },
      { name: "Cover Photo", w: 1500, h: 500 },
      { name: "Open Graph", w: 1200, h: 630 },
      { name: "Profile Picture", w: 720, h: 720 },
    ],
  },
  {
    group: "LinkedIn",
    items: [
      { name: "Feed", w: 1200, h: 1200 },
      { name: "Cover Photo (Business)", w: 1128, h: 191 },
      { name: "Cover Photo (Personal)", w: 1584, h: 396 },
      { name: "Stories", w: 1080, h: 1920 },
    ],
  },
  {
    group: "Wallpaper",
    items: [
      { name: "Desktop Full HD", w: 1920, h: 1080 },
      { name: "Desktop 4K", w: 3840, h: 2160 },
      { name: "MacBook", w: 2880, h: 1800 },
      { name: "iPhone", w: 1290, h: 2796 },
    ],
  },
]

export const PALETTES: string[][] = [
  ["#ffffff", "#6903f9", "#ff15e5"],
  ["#ffffff", "#5ef2c2", "#4fb6f5"],
  ["#ffffff", "#e8394a", "#3b4ef0"],
  ["#0b0b2b", "#7c3aed", "#ec4899", "#d8b4fe"],
  ["#f5f5f4", "#f59e0b", "#ea580c", "#dc2626"],
  ["#475569", "#94a3b8", "#cbd5e1", "#e2c9b0"],
  ["#c4b5fd", "#bae6fd", "#bbf7d0", "#fef9c3"],
  ["#f4d6a0", "#f6e7cb", "#fdf6ec", "#d6cfc7"],
  ["#93a8c9", "#f2b28c", "#f7d9b5", "#fff8ee"],
  ["#d9c8c0", "#9aa7a6", "#5f7b85", "#2e4a5a"],
  ["#ffd6e0", "#ffb3c6", "#ff8fab", "#fb6f92"],
  ["#03045e", "#0077b6", "#00b4d8", "#90e0ef"],
  ["#10002b", "#5a189a", "#9d4edd", "#e0aaff"],
  ["#081c15", "#2d6a4f", "#52b788", "#b7e4c7"],
  ["#ff0054", "#ff5400", "#ffbd00", "#390099"],
  ["#fefae0", "#ccd5ae", "#e9edc9", "#d4a373"],
  ["#000000", "#39ff14", "#ff00ff", "#00ffff"],
  ["#cdb4db", "#ffc8dd", "#ffafcc", "#bde0fe", "#a2d2ff"],
  ["#264653", "#2a9d8f", "#e9c46a", "#f4a261", "#e76f51"],
  ["#fdf0d5", "#c1121f", "#780000", "#003049", "#669bbc"],
]

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export const uid = () => Math.random().toString(36).slice(2, 10)
const rand = (min: number, max: number) => min + Math.random() * (max - min)
const randSeed = () => Math.floor(Math.random() * 1e6)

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

/** A harmonious random palette with `count` colours. */
export function randomColors(count: number): string[] {
  const base = rand(0, 360)
  const spread = [0, 30, 60, 180, 210, 120, 240, 90][Math.floor(rand(0, 4))]
  return Array.from({ length: count }, (_, i) => {
    const h = (base + (i % 2 ? spread : 0) + i * rand(12, 40)) % 360
    return i === 0 && Math.random() < 0.5 ? hslToHex(h, rand(20, 60), rand(90, 98)) : hslToHex(h, rand(65, 100), rand(45, 72))
  })
}

function blobFor(color: number): Blob {
  return { id: uid(), color, x: rand(-0.2, 1.2), y: rand(-0.2, 1.2), seed: randSeed() }
}

export function blobsFor(colorCount: number): Blob[] {
  const out: Blob[] = []
  for (let c = 0; c < colorCount; c++) for (let i = 0; i < BLOBS_PER_COLOR; i++) out.push(blobFor(c))
  return out
}

export const shuffleBlobs = (s: MeshState): MeshState => ({ ...s, blobs: blobsFor(s.colors.length) })

export function withColors(s: MeshState, colors: string[]): MeshState {
  // keep existing blob positions where possible
  const blobs = s.blobs.filter((b) => b.color < colors.length)
  for (let c = 0; c < colors.length; c++) {
    while (blobs.filter((b) => b.color === c).length < BLOBS_PER_COLOR) blobs.push(blobFor(c))
  }
  return { ...s, colors, hidden: colors.map((_, i) => s.hidden[i] ?? false), blobs }
}

export function addColor(s: MeshState, color: string): MeshState {
  const c = s.colors.length
  return { ...s, colors: [...s.colors, color], hidden: [...s.hidden, false], blobs: [...s.blobs, ...Array.from({ length: BLOBS_PER_COLOR }, () => blobFor(c))] }
}

export function removeColor(s: MeshState, index: number): MeshState {
  return {
    ...s,
    colors: s.colors.filter((_, i) => i !== index),
    hidden: s.hidden.filter((_, i) => i !== index),
    blobs: s.blobs.filter((b) => b.color !== index).map((b) => (b.color > index ? { ...b, color: b.color - 1 } : b)),
  }
}

export const DEFAULT_FILTERS = { grain: 0.3, blur: 50, contrast: 100, brightness: 100, hue: 0 }

export function defaultState(): MeshState {
  const colors = PALETTES[0]
  return {
    colors,
    hidden: colors.map(() => false),
    blobs: blobsFor(colors.length),
    ...DEFAULT_FILTERS,
    grainType: "svg",
    width: 2000,
    height: 1000,
    lockRatio: true,
    scale: 1,
  }
}

/** "Generate New": new palette and new composition. */
export function generateNew(s: MeshState): MeshState {
  const colors = Math.random() < 0.5 ? PALETTES[Math.floor(Math.random() * PALETTES.length)] : randomColors(Math.floor(rand(3, 6)))
  return { ...s, colors, hidden: colors.map(() => false), blobs: blobsFor(colors.length) }
}

// ---------------------------------------------------------------------------
// Persistence (share link + autosave) – no account needed
// ---------------------------------------------------------------------------

const r3 = (n: number) => Math.round(n * 1000) / 1000

export function encodeState(s: MeshState): string {
  const c = {
    c: s.colors,
    hd: s.hidden.some(Boolean) ? s.hidden.map((h) => (h ? 1 : 0)) : undefined,
    b: s.blobs.map((b) => [b.color, r3(b.x), r3(b.y), b.seed]),
    g: s.grain,
    gt: s.grainType,
    bl: s.blur,
    ct: s.contrast,
    br: s.brightness,
    h: s.hue,
    w: s.width,
    ht: s.height,
    l: s.lockRatio ? 1 : 0,
    sc: s.scale,
  }
  return btoa(JSON.stringify(c)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

export function decodeState(str: string): MeshState | null {
  try {
    const c = JSON.parse(atob(str.replace(/-/g, "+").replace(/_/g, "/")))
    const d = defaultState()
    if (!Array.isArray(c.c) || !Array.isArray(c.b)) return null
    return {
      colors: c.c.slice(0, MAX_COLORS),
      hidden: c.c.slice(0, MAX_COLORS).map((_: string, i: number) => Array.isArray(c.hd) && c.hd[i] === 1),
      blobs: (c.b as [number, number, number, number][]).map(([color, x, y, seed]) => ({ id: uid(), color, x, y, seed })),
      grain: c.g ?? d.grain,
      grainType: c.gt === "image" ? "image" : "svg",
      blur: c.bl ?? d.blur,
      contrast: c.ct ?? d.contrast,
      brightness: c.br ?? d.brightness,
      hue: c.h ?? d.hue,
      width: c.w ?? d.width,
      height: c.ht ?? d.height,
      lockRatio: c.l !== 0,
      scale: c.sc ?? d.scale,
    }
  } catch {
    return null
  }
}
