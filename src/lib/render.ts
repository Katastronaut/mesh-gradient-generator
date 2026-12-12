import type { MeshState } from "./mesh"

// Deterministic PRNG so every blob keeps its shape between renders.
function mulberry32(a: number) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const f = (n: number) => +n.toFixed(1)

/** Closed, smooth, organic outline (Catmull-Rom through jittered polar points). */
function blobPath(cx: number, cy: number, r: number, seed: number) {
  const rnd = mulberry32(seed)
  const n = 7
  const rot = rnd() * Math.PI * 2
  const pts = Array.from({ length: n }, (_, i) => {
    const a = rot + (i / n) * Math.PI * 2
    const rr = r * (0.65 + rnd() * 0.6)
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * (0.75 + rnd() * 0.4)]
  })
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]
    const p1 = pts[i]
    const p2 = pts[(i + 1) % n]
    const p3 = pts[(i + 2) % n]
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += `C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`
  }
  return d + "Z"
}

function paint(hex: string) {
  const h = hex.replace("#", "")
  if (h.length === 8) return `fill="#${h.slice(0, 6)}" fill-opacity="${f(parseInt(h.slice(6), 16) / 255)}"`
  return `fill="#${h.slice(0, 6)}"`
}

let noiseUrl: string | null = null
/** Grey-scale noise tile used for the "Noise Image" grain type. */
function noiseImage() {
  if (noiseUrl) return noiseUrl
  const c = document.createElement("canvas")
  c.width = c.height = 256
  const ctx = c.getContext("2d")!
  const img = ctx.createImageData(256, 256)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  noiseUrl = c.toDataURL("image/png")
  return noiseUrl
}

/**
 * Builds the complete gradient as an SVG document. The same markup is used for the
 * live preview and for every export, so what you see is exactly what you download.
 */
export function buildSVG(s: MeshState, idPrefix = "mg", outW = s.width, outH = s.height) {
  const { width: w, height: h } = s
  const unit = Math.sqrt(w * h)
  const R = unit * 0.42
  const blur = unit * (0.012 + (s.blur / 100) * 0.16)
  const pad = Math.max(w, h)
  const id = (n: string) => `${idPrefix}-${n}`

  const blobs = s.blobs
    .filter((b) => s.colors[b.color] && !s.hidden[b.color])
    .map((b) => `<path d="${blobPath(b.x * w, b.y * h, R, b.seed)}" ${paint(s.colors[b.color])}/>`)
    .join("")

  const c = s.contrast / 100
  const br = s.brightness / 100
  const adjust = c !== 1 || br !== 1 || s.hue !== 0

  const tile = Math.round(256 * Math.max(1, unit / 1400))
  const grain =
    s.grain <= 0
      ? ""
      : s.grainType === "svg"
        ? `<rect width="${w}" height="${h}" filter="url(#${id("grain")})" opacity="${f(s.grain)}" style="mix-blend-mode:overlay"/>`
        : `<rect width="${w}" height="${h}" fill="url(#${id("noise")})" opacity="${f(s.grain)}" style="mix-blend-mode:overlay"/>`

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${outW}" height="${outH}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">`,
    `<defs>`,
    `<clipPath id="${id("clip")}"><rect width="${w}" height="${h}"/></clipPath>`,
    `<filter id="${id("blur")}" filterUnits="userSpaceOnUse" x="${-pad}" y="${-pad}" width="${w + pad * 2}" height="${h + pad * 2}" color-interpolation-filters="sRGB">`,
    `<feGaussianBlur stdDeviation="${f(blur)}"/>`,
    `</filter>`,
    adjust
      ? `<filter id="${id("adjust")}" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}" color-interpolation-filters="sRGB">` +
        `<feComponentTransfer><feFuncR type="linear" slope="${f(br)}"/><feFuncG type="linear" slope="${f(br)}"/><feFuncB type="linear" slope="${f(br)}"/></feComponentTransfer>` +
        `<feComponentTransfer><feFuncR type="linear" slope="${f(c)}" intercept="${f(0.5 - 0.5 * c)}"/><feFuncG type="linear" slope="${f(c)}" intercept="${f(0.5 - 0.5 * c)}"/><feFuncB type="linear" slope="${f(c)}" intercept="${f(0.5 - 0.5 * c)}"/></feComponentTransfer>` +
        `<feColorMatrix type="hueRotate" values="${f(s.hue)}"/>` +
        `</filter>`
      : "",
    s.grain > 0 && s.grainType === "svg"
      ? `<filter id="${id("grain")}" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}">` +
        `<feTurbulence type="fractalNoise" baseFrequency="${f(0.9 * Math.min(1, 1400 / unit) * 100) / 100}" numOctaves="3" stitchTiles="stitch"/>` +
        `<feColorMatrix type="saturate" values="0"/>` +
        `<feComponentTransfer><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer>` +
        `</filter>`
      : "",
    s.grain > 0 && s.grainType === "image"
      ? `<pattern id="${id("noise")}" patternUnits="userSpaceOnUse" width="${tile}" height="${tile}"><image href="${noiseImage()}" xlink:href="${noiseImage()}" width="${tile}" height="${tile}"/></pattern>`
      : "",
    `</defs>`,
    `<g clip-path="url(#${id("clip")})">`,
    `<g${adjust ? ` filter="url(#${id("adjust")})"` : ""}>`,
    `<g filter="url(#${id("blur")})">`,
    `<rect x="${-pad}" y="${-pad}" width="${w + pad * 2}" height="${h + pad * 2}" ${paint(s.colors.find((_, i) => !s.hidden[i]) ?? "#ffffff")}/>`,
    blobs,
    `</g>`,
    `</g>`,
    grain,
    `</g>`,
    `</svg>`,
  ].join("")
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

/** Rasterises the SVG at canvas size × scale. */
export async function rasterize(s: MeshState, type: "image/png" | "image/jpeg"): Promise<Blob> {
  const w = Math.round(s.width * s.scale)
  const h = Math.round(s.height * s.scale)
  const svg = buildSVG(s, "ex", w, h)
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }))
  try {
    const img = new Image()
    img.decoding = "async"
    img.src = url
    await img.decode()
    const canvas = document.createElement("canvas")
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext("2d")!
    ctx.drawImage(img, 0, 0, w, h)
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.95))
    if (!blob) throw new Error("Export failed – try a smaller size.")
    return blob
  } finally {
    URL.revokeObjectURL(url)
  }
}
