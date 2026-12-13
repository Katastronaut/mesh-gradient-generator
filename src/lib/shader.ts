import type { MeshState } from "./mesh"

// ---------------------------------------------------------------------------
// Shader style: a 3D sheet, rendered once with WebGL (static).
//
// A flat 10 × 10 sheet with only two points per row (one at each side) is
// pushed off its plane by 3D noise sampled at those points. Each row is a
// straight line between its two pushed ends, so the sheet bends in long waves
// with streaks running along the rows. Its colour mixes the first two palette
// colours across the sheet (x) and pulls that towards the third colour by the
// push (z) – not clamped, so where the sheet is pushed back the mix runs past
// the palette away from the third colour (orange → red, beige → gold), and
// where it is pushed far forward it runs past the third colour (lilac → cyan).
// An ambient light scales the result. The object is placed and turned in the
// scene and seen by an orbit camera (distance, azimuth, polar angle, zoom).
// The sheet reaches far past the picture, so it fills the canvas like the
// other styles.
//
// All code here (noise, geometry, matrices, shaders) is written for this
// project. The result is a PNG that render.ts embeds in the SVG pipeline, so
// filters, grain and every export work as for the other styles.
// ---------------------------------------------------------------------------

// the 10 × 10 sheet has 192 rows; the same row spacing continues far past it,
// so the sheet always fills the canvas
const STEP = 10 / 192
const ROWS = 2 * 1152 // 1152 rows each side of the centre → ±60
const HALF = (ROWS / 2) * STEP
const SIDE = 5 // the noise is sampled at x = ±5, the sheet's sides
const FOV = 45
const LIGHT = 1.2 * 0.8 // ambient light 1.2 on a surface that reflects 80 % diffusely
// noise sampling scale and output scale
const NOISE_SCALE = 0.43
const NOISE_GAIN = 0.75

const VERT = `
precision highp float;
attribute vec3 aPos;            // sheet point, already pushed off its plane
uniform mat4 uModel;
uniform mat4 uViewProj;
varying vec3 vPos;
void main() {
  vPos = aPos;
  gl_Position = uViewProj * uModel * vec4(aPos, 1.0);
}
`

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uC;
uniform float uLight;
varying vec3 vPos;
void main() {
  vec3 across = mix(uA, uB, smoothstep(-3.0, 3.0, vPos.x));
  vec3 col = mix(across, uC, vPos.z) * uLight;
  float d = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453)
          + fract(sin(dot(gl_FragCoord.xy, vec2(39.3468, 11.135))) * 24634.6345) - 1.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0) + d / 255.0, 1.0);
}
`

// --- noise: classic 3D Perlin noise (lattice hash (34x + 1)·x mod 289) ---------

// float32 maths, as on the GPU (the hash depends on float rounding)
const f = Math.fround
const SEVENTH = f(1 / 7)
const INV289 = f(1 / 289)
const mod289 = (x: number) => f(x - f(Math.floor(f(x * INV289)) * 289))
const permute = (x: number) => mod289(f(f(f(x * 34) + 1) * x))
const invSqrt = (r: number) => f(1.79284291400159 - f(0.85373472095314 * r))
const fract = (x: number) => f(x - Math.floor(x))
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Gradient of one lattice corner from its hash, roughly unit length. */
function grad(h: number): V3 {
  let gx = f(h * SEVENTH)
  let gy = f(fract(f(Math.floor(gx) * SEVENTH)) - 0.5)
  gx = fract(gx)
  const gz = 0.5 - Math.abs(gx) - Math.abs(gy)
  if (gz <= 0) {
    gx -= (gx >= 0 ? 1 : 0) - 0.5
    gy -= (gy >= 0 ? 1 : 0) - 0.5
  }
  const n = invSqrt(gx * gx + gy * gy + gz * gz)
  return [gx * n, gy * n, gz * n]
}

/** Classic Perlin noise, about −1…1. */
function noise3(x: number, y: number, z: number) {
  x = f(x)
  y = f(y)
  z = f(z)
  const X = Math.floor(x)
  const Y = Math.floor(y)
  const Z = Math.floor(z)
  const fx = x - X
  const fy = y - Y
  const fz = z - Z
  const ix = [mod289(X), mod289(X + 1)]
  const iy = [mod289(Y), mod289(Y + 1)]
  const iz = [mod289(Z), mod289(Z + 1)]
  const corner = (i: number, j: number, k: number) => {
    const g = grad(permute(f(permute(f(permute(ix[i]) + iy[j])) + iz[k])))
    return g[0] * (fx - i) + g[1] * (fy - j) + g[2] * (fz - k)
  }
  const u = fade(fx)
  const v = fade(fy)
  const w = fade(fz)
  const n =
    lerp(
      lerp(lerp(corner(0, 0, 0), corner(1, 0, 0), u), lerp(corner(0, 1, 0), corner(1, 1, 0), u), v),
      lerp(lerp(corner(0, 0, 1), corner(1, 0, 1), u), lerp(corner(0, 1, 1), corner(1, 1, 1), u), v),
      w,
    )
  return 2.2 * n
}

// --- maths (column-major 4 × 4, as WebGL expects) ----------------------------

type M4 = number[]
const mul = (a: M4, b: M4): M4 => {
  const r = new Array(16).fill(0)
  for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) for (let k = 0; k < 4; k++) r[c * 4 + rr] += a[k * 4 + rr] * b[c * 4 + k]
  return r
}
const rotX = (t: number): M4 => [1, 0, 0, 0, 0, Math.cos(t), Math.sin(t), 0, 0, -Math.sin(t), Math.cos(t), 0, 0, 0, 0, 1]
const rotY = (t: number): M4 => [Math.cos(t), 0, -Math.sin(t), 0, 0, 1, 0, 0, Math.sin(t), 0, Math.cos(t), 0, 0, 0, 0, 1]
const rotZ = (t: number): M4 => [Math.cos(t), Math.sin(t), 0, 0, -Math.sin(t), Math.cos(t), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const translate = (x: number, y: number, z: number): M4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]

function perspective(fovDeg: number, zoom: number, aspect: number, near: number, far: number): M4 {
  const f = zoom / Math.tan((fovDeg * Math.PI) / 360)
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]
}

type V3 = [number, number, number]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** View matrix of a camera at `eye` looking at the origin, y up. */
function lookAtOrigin(eye: V3): M4 {
  const z = norm(eye)
  let x = cross([0, 1, 0], z)
  if (Math.hypot(...x) < 1e-6) x = [1, 0, 0] // straight above or below
  x = norm(x)
  const y = cross(z, x)
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]
}

// --- WebGL setup -----------------------------------------------------------

type GL = {
  canvas: HTMLCanvasElement
  gl: WebGLRenderingContext
  loc: (name: string) => WebGLUniformLocation | null
  maxDim: number
  count: number
  vbo: WebGLBuffer | null
}

let ctx: GL | null | undefined

function setup(): GL | null {
  if (ctx !== undefined) return ctx
  const canvas = document.createElement("canvas")
  const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, antialias: true, alpha: true, premultipliedAlpha: false, depth: true })
  if (!gl) return (ctx = null)
  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type)!
    gl.shaderSource(sh, src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader error")
    return sh
  }
  const prog = gl.createProgram()!
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT))
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link error")
  gl.useProgram(prog)

  // the sheet: two points per row, ROWS rows; positions are filled in per render
  // four points per row (-HALF, -SIDE, SIDE, HALF), three quads per row
  const idx = new Uint16Array(ROWS * 18)
  for (let r = 0, k = 0; r < ROWS; r++)
    for (let c = 0; c < 3; c++, k += 6) {
      const a = r * 4 + c
      idx.set([a, a + 1, a + 4, a + 1, a + 5, a + 4], k)
    }
  const vbo = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
  gl.bufferData(gl.ARRAY_BUFFER, (ROWS + 1) * 4 * 3 * 4, gl.DYNAMIC_DRAW)
  const aPos = gl.getAttribLocation(prog, "aPos")
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW)
  gl.enable(gl.DEPTH_TEST)

  const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array
  const maxDim = Math.min(vp[0], vp[1], gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number, 8192)
  const cache = new Map<string, WebGLUniformLocation | null>()
  const loc = (name: string) => {
    if (!cache.has(name)) cache.set(name, gl.getUniformLocation(prog, name))
    return cache.get(name)!
  }
  canvas.addEventListener("webglcontextlost", () => (ctx = undefined))
  return (ctx = { canvas, gl, loc, maxDim, count: idx.length, vbo })
}

/** Hex colour as 0…1 channels; a translucent colour is laid over white first. */
function rgb(hex: string): V3 {
  const h = hex.replace("#", "")
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255
  const a = h.length === 8 ? n(6) : 1
  return [n(0), n(2), n(4)].map((v) => v * a + (1 - a)) as V3
}

// --- public API ------------------------------------------------------------

const results = new Map<string, string>()

/** The three colours the sheet uses: the first three visible ones, repeated if fewer. */
export function shaderColors(s: MeshState) {
  const visible = s.colors.filter((c, i) => c && !s.hidden[i])
  const list = visible.length ? visible : ["#ffffff"]
  return [0, 1, 2].map((i) => list[Math.min(i, list.length - 1)])
}

/**
 * Renders the sheet at (up to) `maxPx` on the long side and returns a PNG data
 * URL that always fills the canvas. Results are cached, so changing a filter
 * does not re-render.
 */
export function shaderImage(s: MeshState, maxPx: number): string {
  const g = setup()
  const long = Math.max(s.width, s.height)
  const k = Math.min(1, maxPx / long, (g?.maxDim ?? 4096) / long)
  const w = Math.max(1, Math.round(s.width * k))
  const h = Math.max(1, Math.round(s.height * k))
  const [c1, c2, c3] = shaderColors(s)
  const key = JSON.stringify([w, h, c1, c2, c3, s.strength, s.density, s.time, s.posX, s.posY, s.posZ, s.rotX, s.rotY, s.rotZ, s.distance, s.azimuth, s.polar])
  const hit = results.get(key)
  if (hit) return hit

  const c = g?.canvas ?? document.createElement("canvas")
  c.width = w
  c.height = h
  if (g) {
    const { gl, loc } = g
    gl.viewport(0, 0, w, h)
    // behind the sheet (only seen if it is turned edge-on): the first colour, as in the other styles
    const [br, bgc, bb] = rgb(c1)
    gl.clearColor(br, bgc, bb, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

    const deg = Math.PI / 180
    const model = mul(translate(s.posX, s.posY, s.posZ), mul(rotX(s.rotX * deg), mul(rotY(s.rotY * deg), rotZ(s.rotZ * deg))))
    const r = Math.max(0.001, s.distance)
    const th = s.azimuth * deg
    const ph = Math.min(179.9, Math.max(0.1, s.polar)) * deg
    const eye: V3 = [r * Math.sin(ph) * Math.sin(th), r * Math.cos(ph), r * Math.sin(ph) * Math.cos(th)]
    const viewProj = mul(perspective(FOV, 1, w / h, 0.1, r + 4 * HALF), lookAtOrigin(eye))

    // push the 10 × 10 sheet off its plane by noise sampled at its two sides (x = ±5): each row is
    // the straight line between those two points. Past the sheet the rows stay level and the end
    // rows repeat, so the sheet fills the canvas without adding folds of its own
    const verts = new Float32Array((ROWS + 1) * 4 * 3)
    const push = (x: number, y: number) => NOISE_GAIN * noise3(NOISE_SCALE * x * s.density + s.time, NOISE_SCALE * y * s.density + s.time, s.time) * s.strength
    for (let r = 0; r <= ROWS; r++) {
      const y = (r - ROWS / 2) * STEP
      // past the sheet's ends (|y| > 5) the end row carries on unchanged
      const yc = Math.max(-SIDE, Math.min(SIDE, y))
      const zl = push(-SIDE, yc)
      const zr = push(SIDE, yc)
      verts.set([-HALF, y, zl, -SIDE, y, zl, SIDE, y, zr, HALF, y, zr], r * 12)
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, g.vbo)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts)

    gl.uniformMatrix4fv(loc("uModel"), false, model)
    gl.uniformMatrix4fv(loc("uViewProj"), false, viewProj)
    gl.uniform3fv(loc("uA"), rgb(c1))
    gl.uniform3fv(loc("uB"), rgb(c2))
    gl.uniform3fv(loc("uC"), rgb(c3))
    gl.uniform1f(loc("uLight"), LIGHT)
    gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0)
  }
  const url = c.toDataURL("image/png")
  results.set(key, url)
  if (results.size > 6) results.delete(results.keys().next().value!)
  return url
}
