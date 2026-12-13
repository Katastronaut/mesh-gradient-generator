// ---------------------------------------------------------------------------
// Data model
// ---------------------------------------------------------------------------

/**
 * One blurred colour shape: a quadrilateral, exactly as in the reference tool.
 * `pts` holds the four corners [x0, y0, … x3, y3] relative to the canvas size,
 * so the composition scales with the canvas (corners may lie far outside it).
 */
export type Shape = {
  id: string
  color: number // index into MeshState.colors
  pts: number[]
  /** Flow style only: 0 = crisp fold edge … 1 = as soft as the Blur setting. */
  soft: number
}

export type GrainType = "svg" | "image" | "soft"

/**
 * mesh: the reference tool's pipeline – straight quadrilaterals, one shared blur.
 * flow: shader-like – curved shapes, each with its own edge softness, so crisp
 *       folds sit next to glows that span the canvas.
 * shader: a 3D sheet rendered with WebGL, bent by noise, its colour mixed by
 *       position and push (see shader.ts). Uses the first three colours. Static.
 */
export type RenderStyle = "mesh" | "flow" | "shader"

export type MeshState = {
  colors: string[] // #rrggbb or #rrggbbaa
  hidden: boolean[] // per colour, toggled with the eye icon
  shapes: Shape[]
  grain: number // 0 … 1
  grainType: GrainType
  style: RenderStyle
  blur: number // 0 … 100
  contrast: number // 100 … 200
  brightness: number // 100 … 200
  hue: number // 0 … 360
  // shader style only
  strength: number // 0 … 10: noise push of the sheet
  density: number // 0 … 10: noise density
  time: number // 0 … 100: moment of the (here static) animation; Random picks a new one
  posX: number
  posY: number
  posZ: number
  rotX: number // degrees
  rotY: number
  rotZ: number
  distance: number // camera distance
  azimuth: number // camera azimuth, degrees
  polar: number // camera polar angle, degrees
  width: number
  height: number
  lockRatio: boolean
  scale: number // export multiplier: 0.5 | 1 | 2
}

export const MIN_COLORS = 2
export const MAX_COLORS = 8
export const SHAPE_COUNT = 6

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
  ["#ff5005", "#dbba95", "#d0bce1"],
  // close-hue sets: soft single-family gradients
  ["#b99df4", "#968cf5", "#556aef", "#276aef"],
  ["#fd9890", "#fd8664", "#fd7438", "#fd630d"],
  ["#bd86e3", "#a769d4", "#cd6693", "#f86a39"],
  ["#fecdd3", "#fda4af", "#fb7185", "#f9a8d4"],
  ["#a7f3d0", "#5eead4", "#2dd4bf", "#38bdf8"],
  ["#fde68a", "#fbbf24", "#fb923c", "#f87171"],
]

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

/** Relative luminance (0 … 1) of a #rrggbb colour. */
export function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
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

const randomInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

export function shuffle<T>(a: T[]): T[] {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

/**
 * Composition based on the reference tool: six quadrilaterals on a 3 × 3 offset
 * grid, each with one corner on every side of its bounding box. Compared with the
 * reference, positions are jittered more (±20 % instead of ±10 %), boxes range
 * from 0.6·min(w,h) to 0.8·max(w,h), and in about a third of the layouts the top
 * shape becomes a smaller focal glow near the middle, so centred and off-centre
 * compositions come up too.
 */
export function makeShapes(w: number, h: number, colorCount: number, count = SHAPE_COUNT): Shape[] {
  const max = Math.round(0.8 * Math.max(w, h))
  const minSide = Math.min(w, h)
  const min = Math.round(0.6 * minSide)
  const j = 0.2 * max
  const focal = Math.random() < 0.35
  return Array.from({ length: count }, (_, i) => {
    let x: number, y: number, bw: number, bh: number
    if (focal && i === count - 1) {
      bw = randomInt(Math.round(0.45 * minSide), Math.round(0.75 * minSide))
      bh = Math.round(bw * rand(0.8, 1.2))
      x = Math.round(rand(0.3, 0.7) * w - bw / 2)
      y = Math.round(rand(0.3, 0.7) * h - bh / 2)
    } else {
      const row = -0.2 + Math.floor(i / 2) / 2
      const col = -0.2 + (i % 3) / 3
      x = Math.round(randomInt(col * w - j, col * w + j))
      y = Math.round(randomInt(row * h - j, row * h + j))
      bw = randomInt(min, max)
      bh = bw + randomInt(-j / 2, j / 2)
    }
    const px = [randomInt(x, x + bw), y, x, randomInt(y, y + bh), randomInt(x, x + bw), y + bh, x + bw, randomInt(y, y + bh)]
    return { id: uid(), color: Math.floor(Math.random() * colorCount), pts: px.map((v, k) => v / (k % 2 ? h : w)), soft: Math.random() }
  })
}

/**
 * Flow composition, modelled on soft editorial "shader" gradients: one or two
 * large crisp shapes (1.2–2× the canvas) sit mostly off-canvas so that only a
 * long, gently curved edge – a fold – crosses the picture. They are layered
 * between broad, very soft glows (0.7–1.3×): two below give the base field, the
 * ones above wash over the folds so colour keeps flowing across them.
 */
export function makeFlowShapes(w: number, h: number, colorCount: number, count = SHAPE_COUNT): Shape[] {
  const big = Math.max(w, h)
  const folds = Math.random() < 0.5 ? 1 : 2
  // corners near the middle of each side: the curve through them is close to an ellipse
  const box = (cx: number, cy: number, bw: number, bh: number, soft: number, j: number): Shape => {
    const jx = () => rand(-j, j) * bw
    const jy = () => rand(-j, j) * bh
    const px = [cx + jx(), cy - bh / 2, cx - bw / 2, cy + jy(), cx + jx(), cy + bh / 2, cx + bw / 2, cy + jy()]
    return { id: uid(), color: Math.floor(Math.random() * colorCount), pts: px.map((v, k) => v / (k % 2 ? h : w)), soft }
  }
  const glow = () => {
    const bw = rand(0.7, 1.3) * big
    return box(rand(-0.2, 1.2) * w, rand(-0.2, 1.2) * h, bw, bw * rand(0.7, 1.3), rand(0.7, 1), 0.3)
  }
  const fold = () => {
    const bw = rand(1.2, 2) * big
    const bh = bw * rand(0.6, 1.1)
    const a = rand(0, 2 * Math.PI)
    const reach = rand(0.3, 0.48) // centre offset as a share of the shape size: the edge lands in the picture
    return box(w / 2 + Math.cos(a) * bw * reach, h / 2 + Math.sin(a) * bh * reach, bw, bh, rand(0.05, 0.35), 0.12)
  }
  return [glow(), glow(), ...Array.from({ length: folds }, fold), ...Array.from({ length: count - 2 - folds }, glow)]
}

/**
 * Shader composition: colour points on a jittered grid, each colour used at
 * least once where there are enough points. A point is stored as a tiny diamond
 * so it moves and drags like the other styles' shapes; `soft` is its weight.
 */
export function makeShaderShapes(w: number, h: number, colorCount: number, count = SHAPE_COUNT): Shape[] {
  const cols = w >= h ? 3 : 2
  const rows = Math.ceil(count / cols)
  const cells = shuffle(Array.from({ length: cols * rows }, (_, i) => i)).slice(0, count)
  const colors = shuffle(Array.from({ length: count }, (_, i) => (i < colorCount ? i : Math.floor(Math.random() * colorCount))))
  const d = 0.02
  return cells.map((cell, i) => {
    const cx = ((cell % cols) + rand(0.15, 0.85)) / cols
    const cy = (Math.floor(cell / cols) + rand(0.15, 0.85)) / rows
    return { id: uid(), color: colors[i], pts: [cx, cy - d, cx - d, cy, cx, cy + d, cx + d, cy], soft: rand(0.5, 1) }
  })
}

export const composeShapes = (style: RenderStyle, w: number, h: number, colorCount: number) =>
  style === "flow" ? makeFlowShapes(w, h, colorCount) : style === "shader" ? makeShaderShapes(w, h, colorCount) : makeShapes(w, h, colorCount)

/** Shader defaults: the example the style is modelled on. */
export const DEFAULT_SHADER = {
  strength: 4,
  density: 1.3,
  time: 0,
  posX: -1.4,
  posY: 0,
  posZ: 0,
  rotX: 0,
  rotY: 10,
  rotZ: 50,
  distance: 4.6,
  azimuth: 180,
  polar: 90,
}

export const newTime = () => Math.round(Math.random() * 300) / 100

/** Centre of a shape's bounding box – where its handle sits in "Adjust color position". */
export function shapeCenter(sh: Shape) {
  const xs = sh.pts.filter((_, k) => k % 2 === 0)
  const ys = sh.pts.filter((_, k) => k % 2 === 1)
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
}

export function moveShape(sh: Shape, cx: number, cy: number): Shape {
  const c = shapeCenter(sh)
  const dx = cx - c.x
  const dy = cy - c.y
  return { ...sh, pts: sh.pts.map((v, k) => v + (k % 2 ? dy : dx)) }
}

/** "Random" under the canvas: a new composition with the current colours. */
export const shuffleShapes = (s: MeshState): MeshState => ({ ...s, shapes: composeShapes(s.style, s.width, s.height, s.colors.length), time: newTime() })

/** New palette: shapes keep their colour slot; slots that no longer exist get a random colour. */
export function withColors(s: MeshState, colors: string[]): MeshState {
  const shapes = s.shapes.map((sh) => (sh.color < colors.length ? sh : { ...sh, color: Math.floor(Math.random() * colors.length) }))
  return { ...s, colors, hidden: colors.map((_, i) => s.hidden[i] ?? false), shapes }
}

/** "Randomize colors": shuffles the palette order (the first colour is the background). */
export function shuffleColors(s: MeshState): MeshState {
  const order = shuffle(s.colors.map((_, i) => i))
  return { ...s, colors: order.map((i) => s.colors[i]), hidden: order.map((i) => s.hidden[i]) }
}

/** Like the reference, a new colour is not used by any shape until the next Random / Generate New. */
export function addColor(s: MeshState, color: string): MeshState {
  return { ...s, colors: [...s.colors, color], hidden: [...s.hidden, false] }
}

export function removeColor(s: MeshState, index: number): MeshState {
  const left = s.colors.length - 1
  return {
    ...s,
    colors: s.colors.filter((_, i) => i !== index),
    hidden: s.hidden.filter((_, i) => i !== index),
    shapes: s.shapes.map((sh) =>
      sh.color === index ? { ...sh, color: Math.floor(Math.random() * left) } : sh.color > index ? { ...sh, color: sh.color - 1 } : sh,
    ),
  }
}

export const DEFAULT_FILTERS = { grain: 0.3, blur: 50, contrast: 100, brightness: 100, hue: 0 }

export function defaultState(): MeshState {
  const colors = PALETTES[PALETTES.length - 6] // lilac → blue
  return {
    colors,
    hidden: colors.map(() => false),
    shapes: makeFlowShapes(2000, 1000, colors.length),
    ...DEFAULT_FILTERS,
    blur: 85,
    grain: 0.12,
    grainType: "soft",
    style: "flow",
    ...DEFAULT_SHADER,
    width: 2000,
    height: 1000,
    lockRatio: true,
    scale: 1,
  }
}

/**
 * "Generate New", as in the reference: another preset palette in shuffled order,
 * random blur 30–80, grain 0–0.5, contrast and brightness 100–120, hue 0,
 * and a new composition. Flow style uses blur 70–100 (its shapes scale that
 * from 0.18× to 2×) and, with Soft Noise, a fine grain of 0.05–0.25. Shader
 * style also gets new shape settings and a new time, and keeps contrast and
 * brightness neutral so its colours stay as the shader computes them.
 */
export function generateNew(s: MeshState): MeshState {
  const current = JSON.stringify(s.colors)
  // Flow and Shader favour close-hue palettes (the last six presets), which suit their soft folds
  const pool = s.style !== "mesh" && Math.random() < 0.6 ? PALETTES.slice(-6) : PALETTES
  const others = pool.filter((p) => JSON.stringify(p) !== current)
  let colors = shuffle(pick(others.length ? others : pool))
  // shader: the third colour is pushed further towards its own lightness, so a near-white one
  // there washes the picture out – put the darkest colour in that place instead
  if (s.style === "shader" && colors.length >= 3 && luminance(colors[2]) > 0.8) {
    const darkest = colors.reduce((d, c, i) => (luminance(c) < luminance(colors[d]) ? i : d), 0)
    colors = colors.map((c, i) => (i === 2 ? colors[darkest] : i === darkest ? colors[2] : c))
  }
  const between = (a: number, b: number) => Math.round(a + Math.random() * (b - a))
  return {
    ...s,
    colors,
    hidden: colors.map(() => false),
    shapes: composeShapes(s.style, s.width, s.height, colors.length),
    blur: s.style === "flow" ? between(70, 100) : s.style === "shader" ? between(35, 90) : between(30, 80),
    // shader: only a new variation, the shape settings stay as set
    ...(s.style === "shader" && { time: newTime() }),
    grain: s.grainType === "soft" ? between(5, 25) / 100 : between(0, 50) / 100,
    contrast: s.style === "shader" ? 100 : between(100, 120),
    brightness: s.style === "shader" ? 100 : between(100, 120),
    hue: 0,
  }
}

// ---------------------------------------------------------------------------
// Persistence (share link + autosave) – no account needed
// ---------------------------------------------------------------------------

const r3 = (n: number) => Math.round(n * 1000) / 1000

export function encodeState(s: MeshState): string {
  const c = {
    c: s.colors,
    hd: s.hidden.some(Boolean) ? s.hidden.map((h) => (h ? 1 : 0)) : undefined,
    p: s.shapes.map((sh) => [sh.color, ...sh.pts.map(r3), r3(sh.soft)]),
    st: s.style,
    g: s.grain,
    gt: s.grainType,
    bl: s.blur,
    ct: s.contrast,
    br: s.brightness,
    h: s.hue,
    // stored by name: earlier shader versions saved a list ("s") in another layout, which is ignored
    ...(s.style === "shader" && { sh: Object.fromEntries(SHADER_KEYS.map((k) => [k, s[k]])) }),
    w: s.width,
    ht: s.height,
    l: s.lockRatio ? 1 : 0,
    sc: s.scale,
  }
  return btoa(JSON.stringify(c)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

const SHADER_KEYS = Object.keys(DEFAULT_SHADER) as (keyof typeof DEFAULT_SHADER)[]

function shaderFrom(o: unknown, d: MeshState) {
  const named = o && typeof o === "object" && !Array.isArray(o) ? (o as Record<string, unknown>) : {}
  return Object.fromEntries(
    SHADER_KEYS.map((k) => {
      const v = named[k]
      return [k, typeof v === "number" && Number.isFinite(v) ? v : d[k]]
    }),
  ) as typeof DEFAULT_SHADER
}

export function decodeState(str: string): MeshState | null {
  try {
    const c = JSON.parse(atob(str.replace(/-/g, "+").replace(/_/g, "/")))
    const d = defaultState()
    if (!Array.isArray(c.c)) return null
    const colors: string[] = c.c.slice(0, MAX_COLORS)
    const shapes: Shape[] = Array.isArray(c.p)
      ? (c.p as number[][])
          .filter((a) => a.length === 9 || a.length === 10)
          .map(([color, ...rest]) => ({ id: uid(), color: Math.min(color, colors.length - 1), pts: rest.slice(0, 8), soft: rest[8] ?? Math.random() }))
      : makeShapes(c.w ?? d.width, c.ht ?? d.height, colors.length) // links from the earlier blob version
    return {
      colors,
      hidden: c.c.slice(0, MAX_COLORS).map((_: string, i: number) => Array.isArray(c.hd) && c.hd[i] === 1),
      shapes,
      grain: c.g ?? d.grain,
      grainType: c.gt === "image" || c.gt === "soft" ? c.gt : "svg",
      style: c.st === "flow" || c.st === "shader" ? c.st : "mesh", // links from before the Flow style keep their look
      blur: c.bl ?? d.blur,
      contrast: c.ct ?? d.contrast,
      brightness: c.br ?? d.brightness,
      hue: c.h ?? d.hue,
      ...shaderFrom(c.sh, d),
      width: c.w ?? d.width,
      height: c.ht ?? d.height,
      lockRatio: c.l !== 0,
      scale: c.sc ?? d.scale,
    }
  } catch {
    return null
  }
}
