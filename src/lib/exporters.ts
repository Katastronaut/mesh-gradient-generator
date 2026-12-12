import { ASPECTS, type MeshState } from "./mesh"
import { hexToRgb, render } from "./renderer"

let sampler: HTMLCanvasElement | null = null
let sampler2d: HTMLCanvasElement | null = null

/** Average colour of the rendered gradient – used as base so gaps look like the WebGL preview. */
export function baseColor(s: MeshState): string {
  sampler ??= document.createElement("canvas")
  sampler2d ??= document.createElement("canvas")
  const { w, h } = ASPECTS[s.aspect]
  sampler.width = sampler2d.width = Math.round((24 * w) / Math.max(w, h))
  sampler.height = sampler2d.height = Math.round((24 * h) / Math.max(w, h))
  render(sampler, { ...s, grain: 0, warp: 0 })
  const ctx = sampler2d.getContext("2d", { willReadFrequently: true })!
  ctx.drawImage(sampler, 0, 0)
  const d = ctx.getImageData(0, 0, sampler2d.width, sampler2d.height).data
  let r = 0, g = 0, b = 0
  for (let i = 0; i < d.length; i += 4) {
    r += d[i]
    g += d[i + 1]
    b += d[i + 2]
  }
  const n = d.length / 4
  const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, "0")
  return `#${hex(r)}${hex(g)}${hex(b)}`
}

/** Radius (in canvas heights) at which a point's influence has faded out. */
const reach = (s: MeshState, r: number) => 1.15 * r * Math.sqrt(3 / (5 + (0.9 - 5) * s.blur))

const STOPS = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1]
const falloff = (o: number) => {
  const t = Math.min(1, Math.max(0, (o - 0.1) / 0.9))
  return 1 - t * t * (3 - 2 * t)
}

/** Largest blobs first so smaller ones stay visible on top. */
const ordered = (s: MeshState) => s.points.slice().sort((a, b) => b.radius - a.radius)

const fmt = (n: number) => +n.toFixed(2)

export function exportSize(aspect: MeshState["aspect"], longSide: number) {
  const { w, h } = ASPECTS[aspect]
  return w >= h
    ? { width: longSide, height: Math.round((longSide * h) / w) }
    : { width: Math.round((longSide * w) / h), height: longSide }
}

export function toSVG(s: MeshState, width: number, height: number): string {
  const base = baseColor(s)
  const defs: string[] = []
  const circles: string[] = []
  ordered(s).forEach((p, i) => {
    const R = reach(s, p.radius) * height
    defs.push(
      `<radialGradient id="g${i}" cx="${fmt(p.x * width)}" cy="${fmt(p.y * height)}" r="${fmt(R)}" gradientUnits="userSpaceOnUse">` +
        STOPS.map((o) => `<stop offset="${o}" stop-color="${p.color}" stop-opacity="${fmt(falloff(o))}"/>`).join("") +
        `</radialGradient>`
    )
    circles.push(`<rect x="${-width * 0.25}" y="${-height * 0.25}" width="${width * 1.5}" height="${height * 1.5}" fill="url(#g${i})"/>`)
  })
  const freq = (0.25 + (2.6 - 0.25) * s.warpScale) / height
  const warp = s.warp > 0.001
  const grain = s.grain > 0.001
  if (warp) {
    defs.push(
      `<filter id="warp" filterUnits="userSpaceOnUse" x="${-width * 0.25}" y="${-height * 0.25}" width="${width * 1.5}" height="${height * 1.5}" color-interpolation-filters="sRGB">` +
        `<feTurbulence type="fractalNoise" baseFrequency="${freq.toPrecision(3)}" numOctaves="2" seed="${s.seed}"/>` +
        `<feDisplacementMap in="SourceGraphic" scale="${fmt(s.warp * 0.7 * height)}" xChannelSelector="R" yChannelSelector="G"/>` +
        `</filter>`
    )
  }
  if (grain) {
    defs.push(
      `<filter id="grain" x="0" y="0" width="100%" height="100%">` +
        `<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" seed="${s.seed}"/>` +
        `<feColorMatrix type="saturate" values="0"/>` +
        `</filter>`
    )
  }
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<defs>${defs.join("")}<clipPath id="clip"><rect width="${width}" height="${height}"/></clipPath></defs>`,
    `<g clip-path="url(#clip)">`,
    `<rect width="${width}" height="${height}" fill="${base}"/>`,
    `<g${warp ? ' filter="url(#warp)"' : ""}>`,
    `<rect x="${-width * 0.25}" y="${-height * 0.25}" width="${width * 1.5}" height="${height * 1.5}" fill="${base}"/>`,
    ...circles,
    `</g>`,
    grain ? `<rect width="${width}" height="${height}" filter="url(#grain)" opacity="${fmt(s.grain * 0.55)}" style="mix-blend-mode:overlay"/>` : "",
    `</g>`,
    `</svg>`,
  ].join("\n")
}

export function toCSS(s: MeshState): string {
  const { w, h } = ASPECTS[s.aspect]
  const layers = ordered(s)
    .reverse()
    .map((p) => {
      const R = reach(s, p.radius)
      const [r, g, b] = hexToRgb(p.color).map((v) => Math.round(v * 255))
      const stops = STOPS.map((o) => `rgba(${r}, ${g}, ${b}, ${fmt(falloff(o))}) ${Math.round(o * 100)}%`).join(", ")
      return `    radial-gradient(${fmt(((R * h) / w) * 100)}% ${fmt(R * 100)}% at ${fmt(p.x * 100)}% ${fmt(p.y * 100)}%, ${stops})`
    })
  return [
    `.mesh-gradient {`,
    `  aspect-ratio: ${w} / ${h};`,
    `  background-color: ${baseColor(s)};`,
    `  background-image:`,
    layers.join(",\n") + ";",
    `}`,
  ].join("\n")
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
