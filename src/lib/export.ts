import type { MeshState } from "./mesh"
import { buildSVG, download, rasterize } from "./render"

export type ExportFormat = "png" | "jpg" | "svg" | "css"
export const EXPORT_FORMATS: ExportFormat[] = ["png", "jpg", "svg", "css"]

/** Vector formats render at any size, so the export scale does not apply to them. */
export const isVector = (f: ExportFormat) => f === "svg" || f === "css"

export function exportSize(s: MeshState, f: ExportFormat) {
  const k = isVector(f) ? 1 : s.scale
  return { w: Math.round(s.width * k), h: Math.round(s.height * k) }
}

/** Downloads PNG, JPG or SVG. CSS is copied instead (see buildCSS). */
export async function downloadExport(s: MeshState, f: Exclude<ExportFormat, "css">) {
  const { w, h } = exportSize(s, f)
  const name = `mesh-gradient-${w}x${h}`
  if (f === "svg") download(new Blob([buildSVG(s, "ex", w, h)], { type: "image/svg+xml" }), `${name}.svg`)
  else download(await rasterize(s, f === "png" ? "image/png" : "image/jpeg"), `${name}.${f}`)
}

/** Shader style embeds a JPEG: keep it moderate so the CSS stays copyable. */
const CSS_SHADER_PX = 1600

/** URL-encodes only what a CSS data URI needs, so the markup stays readable and short. */
const svgDataUri = (svg: string) =>
  `data:image/svg+xml,${svg.replace(/"/g, "'").replace(/[\r\n%#()<>?[\\\]^`{|}]/g, encodeURIComponent)}`

/**
 * The gradient as a plain CSS background: the exact SVG (blur, filters and grain included)
 * inlined as a data URI, so it looks identical to the preview at any element size.
 * The shader style's image is embedded at up to 1600 px on the long side.
 */
export function buildCSS(s: MeshState) {
  const bg = s.colors.find((_, i) => !s.hidden[i]) ?? "#ffffff"
  return [
    `.mesh-gradient {`,
    `  aspect-ratio: ${s.width} / ${s.height};`,
    // the shader style is transparent around its ribbon
    s.style === "shader" ? "" : `  background-color: ${bg.slice(0, 7)};`,
    `  background-image: url("${svgDataUri(buildSVG(s, "mg", s.width, s.height, CSS_SHADER_PX))}");`,
    `  background-size: 100% 100%;`,
    `}`,
  ]
    .filter(Boolean)
    .join("\n")
}
