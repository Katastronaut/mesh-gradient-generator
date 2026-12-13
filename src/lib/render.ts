import type { MeshState } from "./mesh"
import { renderShader, shaderDataURL } from "./shader"

// filter values are written unrounded, exactly as computed
const f = (n: number) => +n.toPrecision(12)

function paint(hex: string) {
  const h = hex.replace("#", "")
  if (h.length === 8) return `fill="#${h.slice(0, 6)}" fill-opacity="${f(parseInt(h.slice(6), 16) / 255)}"`
  return `fill="#${h.slice(0, 6)}"`
}

/**
 * Grain: a plain noise overlay – grey fractal noise (feTurbulence, desaturated) blended over the
 * picture with overlay. Intensity = the overlay's opacity; size = the noise frequency, per
 * rendered pixel (GRAIN_FREQ at 0 %, halving every 25 %), so it looks the same in the preview
 * at any zoom and in every export scale.
 */
const GRAIN_FREQ = 0.65
const grainFreq = (size: number) => GRAIN_FREQ * 2 ** (-size / 25)

/**
 * Builds the gradient as an SVG document with this pipeline:
 * background (first colour) + six quadrilaterals → Gaussian blur → brightness →
 * contrast → hue rotation, then a noise overlay on top. The same markup drives the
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
 * `shaderPx` is the pixel size the Shader style is rendered at (default: the output size);
 * the preview passes a smaller one and lets the browser scale it. `pxPerUnit` is how many
 * rendered pixels one canvas unit gets (default: output size / canvas size); the preview
 * passes its zoom × device pixel ratio. The grain is measured in rendered pixels.
 */
export function buildSVG(
  s: MeshState,
  idPrefix = "mg",
  outW = s.width,
  outH = s.height,
  shaderPx = { w: outW, h: outH },
  pxPerUnit = outW / s.width,
) {
  const { width: w, height: h } = s
  const id = (n: string) => `${idPrefix}-${n}`
  const shader = s.style === "shader"
  // Shader style: optional blur of the rendered picture (0 = none). The picture is rendered
  // 3σ past every edge, so the blur near the edges reads real picture instead of emptiness;
  // the SVG viewport clips it back to the canvas.
  const shaderStd = shader ? (s.blur / 100) * 0.1 * Math.max(w, h) : 0
  let shaderImage = ""
  let mx = 0
  let my = 0
  if (shader) {
    try {
      const pw = Math.max(1, Math.round(shaderPx.w))
      const ph = Math.max(1, Math.round(shaderPx.h))
      const pad = { x: Math.ceil((3 * shaderStd * pw) / w), y: Math.ceil((3 * shaderStd * ph) / h) }
      mx = (pad.x * w) / pw
      my = (pad.y * h) / ph
      const href = shaderDataURL(s.colors, s.shader, pw, ph, w / h, pad)
      shaderImage = `<image id="${id("shader")}" href="${href}" xlink:href="${href}" x="${f(-mx)}" y="${f(-my)}" width="${f(w + 2 * mx)}" height="${f(h + 2 * my)}" preserveAspectRatio="none"/>`
    } catch (e) {
      console.error(e) // no WebGL: the picture stays empty
    }
  }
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

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${outW}" height="${outH}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">`,
    `<g${hasHue ? ` filter="url(#${id("hue")})"` : ""}>`,
    `<g${hasContrast ? ` filter="url(#${id("contrast")})"` : ""}>`,
    `<g${hasBright ? ` filter="url(#${id("brightness")})"` : ""}>`,
    shader
      ? `<defs>${shaderImage}</defs><use href="#${id("shader")}" xlink:href="#${id("shader")}"${shaderStd > 0 ? ` filter="url(#${id("sblur")})"` : ""}/>` // transparent where the shape does not reach
      : flow
        ? `<rect x="${-w}" y="${-h}" width="${3 * w}" height="${3 * h}" ${paint(bg)}/>${flowShapes}`
        : `<g filter="url(#${id("blur")})"><rect x="${-w}" y="${-h}" width="${3 * w}" height="${3 * h}" ${paint(bg)}/>${shapes}</g>`,
    `</g></g></g>`,
    // grain stays on the shape in the Shader style
    shader && hasGrain ? `<g mask="url(#${id("sheet")})">` : "",
    hasGrain ? `<rect width="${w}" height="${h}" filter="url(#${id("grain")})" style="mix-blend-mode:overlay" opacity="${f(s.grain)}"/>` : "",
    shader && hasGrain ? `</g>` : "",
    `<defs>`,
    shader && hasGrain ? `<mask id="${id("sheet")}" style="mask-type:alpha" mask-type="alpha"><use href="#${id("shader")}" xlink:href="#${id("shader")}"${shaderStd > 0 ? ` filter="url(#${id("sblur")})"` : ""}/></mask>` : "",
    hasBright ? `<filter id="${id("brightness")}">${transfer(`slope="${f(b)}"`)}</filter>` : "",
    hasContrast ? `<filter id="${id("contrast")}">${transfer(`slope="${f(c)}" intercept="${f(0.5 - 0.5 * c)}"`)}</filter>` : "",
    hasHue ? `<filter id="${id("hue")}"><feColorMatrix type="hueRotate" values="${f(s.hue)}"/></filter>` : "",
    hasGrain
      ? `<filter id="${id("grain")}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
        `<feTurbulence type="fractalNoise" baseFrequency="${f(grainFreq(s.grainSize) * pxPerUnit)}" numOctaves="3" stitchTiles="stitch"/>` +
        `<feColorMatrix type="saturate" values="0"/></filter>`
      : "",
    flowDefs,
    shaderStd > 0
      ? `<filter id="${id("sblur")}" x="${f(-mx)}" y="${f(-my)}" width="${f(w + 2 * mx)}" height="${f(h + 2 * my)}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
        `<feGaussianBlur stdDeviation="${f(shaderStd)}"/></filter>`
      : "",
    flow || shader ? "" : `<filter id="${id("blur")}" x="${f(-std)}" y="${f(-std)}" width="${f(w + 2 * std)}" height="${f(h + 2 * std)}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
      // flood + blend first: browsers then blur in the same precision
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

/** The Shader style without effects: the WebGL output is the picture itself. */
const plainShader = (s: MeshState) => s.style === "shader" && s.blur === 0 && s.grain === 0 && s.contrast === 100 && s.brightness === 100 && s.hue === 0

/**
 * Rasterises the SVG at canvas size × scale. The Shader style is rendered at exactly that
 * size; without effects its WebGL output is exported directly. JPG has no transparency, so
 * the area around the Shader shape becomes white there.
 */
export async function rasterize(s: MeshState, type: "image/png" | "image/jpeg"): Promise<Blob> {
  const w = Math.round(s.width * s.scale)
  const h = Math.round(s.height * s.scale)
  const toBlob = async (canvas: HTMLCanvasElement) => {
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.95))
    if (!blob) throw new Error("Export failed – try a smaller size.")
    return blob
  }
  const onWhite = (canvas: HTMLCanvasElement) => {
    if (type !== "image/jpeg") return canvas
    const c = document.createElement("canvas")
    c.width = canvas.width
    c.height = canvas.height
    const ctx = c.getContext("2d")!
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(canvas, 0, 0)
    return c
  }
  if (plainShader(s)) return toBlob(onWhite(renderShader(s.colors, s.shader, w, h, s.width / s.height)))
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
    return await toBlob(s.style === "shader" ? onWhite(canvas) : canvas)
  } finally {
    URL.revokeObjectURL(url)
  }
}
