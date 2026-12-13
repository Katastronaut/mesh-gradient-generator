import type { MeshState } from "./mesh"
import { shaderImage } from "./shader"

// filter values are written unrounded, exactly as the reference computes them
const f = (n: number) => +n.toPrecision(12)

// Deterministic PRNG so the noise tile is identical in preview and export.
function mulberry32(a: number) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function paint(hex: string) {
  const h = hex.replace("#", "")
  if (h.length === 8) return `fill="#${h.slice(0, 6)}" fill-opacity="${f(parseInt(h.slice(6), 16) / 255)}"`
  return `fill="#${h.slice(0, 6)}"`
}

/**
 * "Soft Noise" grain: fine film-like luminance noise (≈2–3 px grains at 1080 px)
 * blended with overlay. At grain 0.1 it adds a standard deviation of about 1.5
 * levels: the faint texture of soft editorial gradients.
 */
const SOFT_FREQ = 0.45
const SOFT_BLUR = 0.8
const SOFT_OPACITY = 0.35
// grey = R noise stretched ×4 around 0.5, alpha 1
const SOFT_MATRIX = "4 0 0 0 -1.5 4 0 0 0 -1.5 4 0 0 0 -1.5 0 0 0 0 1"

let noiseUrl: string | null = null
/**
 * "Noise Image" grain tile: 145 px, ~40 % transparent, the rest mid-grey specks
 * at 7 % or 14 % alpha – the same make-up as the reference tool's tile.
 */
function noiseImage() {
  if (noiseUrl) return noiseUrl
  const size = 145
  const rnd = mulberry32(15)
  const c = document.createElement("canvas")
  c.width = c.height = size
  const ctx = c.getContext("2d")!
  const img = ctx.createImageData(size, size)
  for (let i = 0; i < img.data.length; i += 4) {
    if (rnd() < 0.39) continue
    const v = 85 + Math.round(rnd() * 71)
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = rnd() < 0.67 ? 18 : 35
  }
  ctx.putImageData(img, 0, 0)
  noiseUrl = c.toDataURL("image/png")
  return noiseUrl
}

/**
 * Builds the gradient as an SVG document with the reference tool's pipeline:
 * background (first colour) + six quadrilaterals → Gaussian blur → brightness →
 * contrast → hue rotation, then a grain layer on top. The same markup drives the
 * preview and every export, so what you see is what you download.
 */
/**
 * Smooth closed curve through the four corners (a smooth blob instead of a
 * quadrilateral). The handle length 0.276·(next − previous) makes four points
 * on an ellipse come out as that ellipse (0.5523 per radius, as for a circle).
 */
function smoothPath(p: number[]) {
  const P = [0, 1, 2, 3].map((i) => [p[2 * i], p[2 * i + 1]])
  const at = (i: number) => P[(i + 4) % 4]
  let d = `M${f(P[0][0])} ${f(P[0][1])}`
  for (let i = 0; i < 4; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const k = 0.2761
    d += `C${f(b[0] + (c[0] - a[0]) * k)} ${f(b[1] + (c[1] - a[1]) * k)} ${f(c[0] - (e[0] - b[0]) * k)} ${f(c[1] - (e[1] - b[1]) * k)} ${f(c[0])} ${f(c[1])}`
  }
  return d + "Z"
}

/**
 * Flow style: a shape's blur relative to the Blur setting, on a log scale from
 * 0.18× (soft 0: a crisp fold) to 2× (soft 1: a glow that spans the canvas).
 */
export const flowBlur = (std: number, soft: number) => std * 0.18 * Math.pow(2 / 0.18, soft)

/**
 * `shaderPx` caps the long side of the shader style's embedded image (the preview
 * uses a smaller one; exports render at their output size).
 */
export function buildSVG(s: MeshState, idPrefix = "mg", outW = s.width, outH = s.height, shaderPx = Math.max(outW, outH)) {
  const { width: w, height: h } = s
  const id = (n: string) => `${idPrefix}-${n}`
  const visible = (i: number) => s.colors[i] && !s.hidden[i]

  const bg = s.colors.find((_, i) => visible(i)) ?? "#ffffff"
  const shapes = s.shapes
    .filter((sh) => visible(sh.color))
    .map((sh) => {
      const p = sh.pts.map((v, k) => Math.round(v * (k % 2 ? h : w)))
      return `<path d="M${p[0]} ${p[1]}L${p[2]} ${p[3]}L${p[4]} ${p[5]}L${p[6]} ${p[7]}" ${paint(s.colors[sh.color])}/>`
    })
    .join("")

  const std = (0.05 + (s.blur / 100) * 0.1) * w
  const flow = s.style === "flow"
  const shader = s.style === "shader"
  let flowShapes = ""
  let flowDefs = ""
  if (flow) {
    s.shapes.forEach((sh, k) => {
      if (!visible(sh.color)) return
      const p = sh.pts.map((v, i) => v * (i % 2 ? h : w))
      const d = smoothPath(p)
      const sd = flowBlur(std, sh.soft)
      const region = (r: number) => `x="${f(-3 * r)}" y="${f(-3 * r)}" width="${f(w + 6 * r)}" height="${f(h + 6 * r)}" filterUnits="userSpaceOnUse"`
      flowShapes += `<path d="${d}" ${paint(s.colors[sh.color])} filter="url(#${id("b" + k)})"/>`
      flowDefs += `<filter id="${id("b" + k)}" ${region(sd)} color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${f(sd)}"/></filter>`
    })
  }
  const hasBright = s.brightness !== 100
  const hasContrast = s.contrast !== 100
  const hasHue = s.hue > 0
  const hasGrain = s.grain > 0
  const b = s.brightness / 100
  const c = s.contrast / 100
  const transfer = (attrs: string) => `<feComponentTransfer><feFuncR type="linear" ${attrs}/><feFuncG type="linear" ${attrs}/><feFuncB type="linear" ${attrs}/></feComponentTransfer>`
  const tile = f(0.02 * w + 0.2 * s.grain * w)
  const u = Math.max(w, h) / 1080 // soft grain scales with the canvas, like the image tile

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${outW}" height="${outH}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">`,
    `<g${hasHue ? ` filter="url(#${id("hue")})"` : ""}>`,
    `<g${hasContrast ? ` filter="url(#${id("contrast")})"` : ""}>`,
    `<g${hasBright ? ` filter="url(#${id("brightness")})"` : ""}>`,
    shader
      ? `<image id="${id("ribbon")}" xlink:href="${shaderImage(s, shaderPx)}" width="${w}" height="${h}" preserveAspectRatio="none"/>`
      : flow
      ? `<rect x="${-w}" y="${-h}" width="${3 * w}" height="${3 * h}" ${paint(bg)}/>${flowShapes}`
      : `<g filter="url(#${id("blur")})"><rect x="${-w}" y="${-h}" width="${3 * w}" height="${3 * h}" ${paint(bg)}/>${shapes}</g>`,
    `</g></g></g>`,
    // shader style: grain only where the sheet is (it is transparent around it)
    shader && hasGrain ? `<mask id="${id("ribbon-mask")}" style="mask-type:alpha"><use xlink:href="#${id("ribbon")}"/></mask><g mask="url(#${id("ribbon-mask")})">` : "",
    hasGrain && s.grainType === "svg" ? `<rect width="${w}" height="${h}" fill="#fff" filter="url(#${id("noise")})"/>` : "",
    hasGrain && s.grainType === "image" ? `<rect width="${w}" height="${h}" fill="url(#${id("noise-tile")})" style="mix-blend-mode:color-burn"/>` : "",
    hasGrain && s.grainType === "soft" ? `<rect width="${w}" height="${h}" fill="#808080" filter="url(#${id("soft")})" style="mix-blend-mode:overlay" opacity="${f(SOFT_OPACITY * s.grain)}"/>` : "",
    shader && hasGrain ? `</g>` : "",
    `<defs>`,
    hasBright ? `<filter id="${id("brightness")}">${transfer(`slope="${f(b)}"`)}</filter>` : "",
    hasContrast ? `<filter id="${id("contrast")}">${transfer(`slope="${f(c)}" intercept="${f(0.5 - 0.5 * c)}"`)}</filter>` : "",
    hasHue ? `<filter id="${id("hue")}"><feColorMatrix type="hueRotate" values="${f(s.hue)}"/></filter>` : "",
    hasGrain && s.grainType === "svg"
      ? `<filter id="${id("noise")}" x="${f(-0.4 * w)}" y="${f(-0.4 * h)}" width="${f(1.4 * w)}" height="${f(1.4 * h)}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="linearRGB">` +
        `<feTurbulence type="fractalNoise" baseFrequency="${f(0.04 + 0.16 * s.grain)}" numOctaves="4" seed="15" stitchTiles="noStitch" x="0" y="0" width="${w}" height="${h}" result="turbulence"/>` +
        `<feSpecularLighting surfaceScale="10" specularConstant="${f(0.01 + 1.2 * s.grain)}" specularExponent="20" lighting-color="#fff" x="0" y="0" width="${w}" height="${h}" in="turbulence" result="specularLighting">` +
        `<feDistantLight azimuth="3" elevation="100"/>` +
        `</feSpecularLighting></filter>`
      : "",
    hasGrain && s.grainType === "soft"
      ? `<filter id="${id("soft")}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
        `<feTurbulence type="fractalNoise" baseFrequency="${f(SOFT_FREQ / u)}" numOctaves="2" seed="7" stitchTiles="noStitch" result="n"/>` +
        // grey noise centred on 50 %: overlay leaves the colours' average untouched
        `<feColorMatrix type="matrix" values="${SOFT_MATRIX}"/>` +
        `<feGaussianBlur stdDeviation="${f(SOFT_BLUR * u)}"/></filter>`
      : "",
    hasGrain && s.grainType === "image"
      ? `<pattern id="${id("noise-tile")}" x="0" y="0" width="${tile}" height="${tile}" patternUnits="userSpaceOnUse"><image href="${noiseImage()}" xlink:href="${noiseImage()}" width="${tile}" height="${tile}"/></pattern>`
      : "",
    flowDefs,
    flow || shader ? "" : `<filter id="${id("blur")}" x="${f(-std)}" y="${f(-std)}" width="${f(w + 2 * std)}" height="${f(h + 2 * std)}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
      // flood + blend first, like the reference: browsers then blur in the same precision
      `<feFlood flood-opacity="0" result="bg"/><feBlend mode="normal" in="SourceGraphic" in2="bg" result="shape"/>` +
      `<feGaussianBlur stdDeviation="${f(std)}"/></filter>`,
    `</defs>`,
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
