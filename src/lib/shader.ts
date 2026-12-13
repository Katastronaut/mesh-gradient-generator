import type { MeshState } from "./mesh"

// ---------------------------------------------------------------------------
// Shader style: a lit 3D surface, rendered once with WebGL (static).
//
// A finely subdivided plane is bent by travelling-wave folds whose phase is
// pushed around by smooth noise, then turned and tilted in front of a
// perspective camera. The palette runs in bands along the folds (blended in
// OKLab), and the surface is shaded with a soft key light, a highlight and a
// simple sky/ground reflection, which gives the silky, folded look of 3D
// "shader gradients".
//
// Everything here – geometry, noise, colouring, lighting, camera maths – is our
// own code; no gradient library or third-party shader is used. The result is a
// JPEG that render.ts embeds in the SVG pipeline, so filters, grain and every
// export work as for the other styles.
// ---------------------------------------------------------------------------

const MAX_COLORS = 8
const TILT = (10 * Math.PI) / 180 // fixed turn about the vertical axis: one side a little closer
const FOV = (45 * Math.PI) / 180

const NOISE = `
vec2 rnd2(vec2 c) {
  vec3 v = fract(vec3(c.x, c.y, c.x + c.y) * vec3(0.1153, 0.1371, 0.0917));
  v += dot(v, v.zxy + 21.17);
  return fract(vec2(v.x * v.y, v.y * v.z) + v.zx) * 2.0 - 1.0;
}
// gradient noise with a quintic fade, about -0.7…0.7
float gnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(rnd2(i), f);
  float b = dot(rnd2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(rnd2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(rnd2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`

const VERT = `
precision highp float;
attribute vec2 aGrid;           // -1…1 across the plane
uniform float uHalf;            // half size of the plane in world units
uniform mat4 uModel;
uniform mat4 uViewProj;
uniform float uStrength;
uniform float uDensity;
uniform float uFreq;
uniform float uAmp;
uniform vec2 uSeed;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vBand;
${NOISE}
// x: height of the surface, y: colour position 0…1 (valleys → crests)
vec2 surface(vec2 p) {
  vec2 q = p * uDensity * 0.45 + uSeed;
  float n = gnoise(q) + 0.45 * gnoise(q * 2.03 + vec2(5.2, 1.3));
  float phase = p.x * uFreq * 0.55 + uStrength * n;
  float wave = sin(phase);
  float h = uAmp * (0.45 * wave + 0.3 * n);
  // colour follows the folds, drifting slowly across them with the noise
  float t = 0.5 + 0.5 * sin(phase - 0.6 + 1.6 * gnoise(q * 0.5 + vec2(9.1, 3.3)));
  return vec2(h, t);
}
void main() {
  vec2 p = aGrid * uHalf;
  vec2 s = surface(p);
  float e = 0.01;
  float dx = surface(p + vec2(e, 0.0)).x - surface(p - vec2(e, 0.0)).x;
  float dy = surface(p + vec2(0.0, e)).x - surface(p - vec2(0.0, e)).x;
  vec3 n = normalize(vec3(-dx / (2.0 * e), -dy / (2.0 * e), 1.0));
  vec4 world = uModel * vec4(p, s.x, 1.0);
  vWorld = world.xyz;
  vNormal = (uModel * vec4(n, 0.0)).xyz;
  vBand = s.y;
  gl_Position = uViewProj * world;
}
`

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform int uCount;
uniform vec3 uLab[${MAX_COLORS}];
uniform vec3 uCam;
uniform float uReflect;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vBand;

vec3 labToLinear(vec3 c) {
  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  l = l * l * l; m = m * m * m; s = s * s * s;
  return vec3(
     4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);
}
vec3 toSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
// palette ramp: the first colour fills the valleys, the last one the crests
vec3 ramp(float t) {
  float n = float(uCount - 1);
  float x = clamp(t, 0.0, 1.0) * n;
  vec3 c = uLab[0];
  for (int i = 1; i < ${MAX_COLORS}; i++) {
    if (i >= uCount) break;
    c = mix(c, uLab[i], smoothstep(0.15, 0.85, clamp(x - float(i - 1), 0.0, 1.0)));
  }
  return c;
}
void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCam - vWorld);
  if (dot(N, V) < 0.0) N = -N;
  vec3 base = labToLinear(ramp(vBand));

  vec3 L = normalize(vec3(-0.35, 0.55, 0.75));
  float wrap = dot(N, L) * 0.5 + 0.5;                    // soft, never pitch black
  float diffuse = 0.62 + 0.62 * wrap * wrap;
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 40.0);
  vec3 R = reflect(-V, N);
  // bright sky above, the surface's own colour below, a light horizon band between
  vec3 env = mix(base * 0.8, vec3(1.0), smoothstep(-0.3, 0.6, R.y)) + 0.25 * exp(-abs(R.y) * 9.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);

  vec3 col = base * diffuse;
  col += spec * 0.18 * (0.5 + uReflect);
  col = mix(col, env, clamp(uReflect * (0.3 + fresnel), 0.0, 1.0));

  vec3 srgb = toSrgb(col);
  float t = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453)
          + fract(sin(dot(gl_FragCoord.xy, vec2(39.3468, 11.135))) * 24634.6345) - 1.0;
  gl_FragColor = vec4(srgb + t / 255.0, 1.0);
}
`

type GL = {
  canvas: HTMLCanvasElement
  gl: WebGLRenderingContext
  loc: (name: string) => WebGLUniformLocation | null
  maxDim: number
  indexCount: number
  indexType: number
}

let ctx: GL | null | undefined

function setup(): GL | null {
  if (ctx !== undefined) return ctx
  const canvas = document.createElement("canvas")
  const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, antialias: true, alpha: false, depth: true })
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

  // the plane: an N × N grid, as fine as the index type allows
  const big = !!gl.getExtension("OES_element_index_uint")
  const n = big ? 700 : 255
  const verts = new Float32Array((n + 1) * (n + 1) * 2)
  for (let y = 0, k = 0; y <= n; y++)
    for (let x = 0; x <= n; x++) {
      verts[k++] = (x / n) * 2 - 1
      verts[k++] = (y / n) * 2 - 1
    }
  const idx = big ? new Uint32Array(n * n * 6) : new Uint16Array(n * n * 6)
  for (let y = 0, k = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = y * (n + 1) + x
      idx.set([a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1], k)
      k += 6
    }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW)
  const aGrid = gl.getAttribLocation(prog, "aGrid")
  gl.enableVertexAttribArray(aGrid)
  gl.vertexAttribPointer(aGrid, 2, gl.FLOAT, false, 0, 0)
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
  return (ctx = { canvas, gl, loc, maxDim, indexCount: idx.length, indexType: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT })
}

// --- maths (column-major 4 × 4, as WebGL expects) ----------------------------

type M4 = number[]
const mul = (a: M4, b: M4): M4 => {
  const r = new Array(16).fill(0)
  for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) for (let k = 0; k < 4; k++) r[c * 4 + rr] += a[k * 4 + rr] * b[c * 4 + k]
  return r
}
const rotZ = (t: number): M4 => [Math.cos(t), Math.sin(t), 0, 0, -Math.sin(t), Math.cos(t), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const rotY = (t: number): M4 => [Math.cos(t), 0, -Math.sin(t), 0, 0, 1, 0, 0, Math.sin(t), 0, Math.cos(t), 0, 0, 0, 0, 1]
function perspective(fov: number, aspect: number, near: number, far: number): M4 {
  const f = 1 / Math.tan(fov / 2)
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]
}
const translate = (x: number, y: number, z: number): M4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]

// --- colour helpers --------------------------------------------------------

function hexToRgba(hex: string): [number, number, number, number] {
  const h = hex.replace("#", "")
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255
  return [n(0), n(2), n(4), h.length === 8 ? n(6) : 1]
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))

function linearToLab([r, g, b]: number[]): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

/** sRGB hex → OKLab; a translucent colour is composited over white first. */
function lab(hex: string) {
  const [r, g, b, a] = hexToRgba(hex)
  return linearToLab([r, g, b].map((v) => toLinear(v) * a + (1 - a)))
}

// --- public API ------------------------------------------------------------

const results = new Map<string, string>()

/**
 * Renders the surface at (up to) `maxPx` on the long side and returns a JPEG
 * data URL. Results are cached, so changing a filter does not re-render.
 */
export function shaderImage(s: MeshState, maxPx: number, quality = 0.95): string {
  const g = setup()
  const long = Math.max(s.width, s.height)
  const k = Math.min(1, maxPx / long, (g?.maxDim ?? 4096) / long)
  const w = Math.max(1, Math.round(s.width * k))
  const h = Math.max(1, Math.round(s.height * k))
  const colors = s.colors.filter((c, i) => c && !s.hidden[i])
  const key = JSON.stringify([w, h, quality, colors, s.strength, s.density, s.frequency, s.amplitude, s.angle, s.zoom, s.reflection, s.seed])
  const hit = results.get(key)
  if (hit) return hit

  let url: string
  if (!g) {
    // no WebGL: a flat fill keeps everything else working
    const c = document.createElement("canvas")
    c.width = w
    c.height = h
    const x = c.getContext("2d")!
    x.fillStyle = (colors[0] ?? "#ffffff").slice(0, 7)
    x.fillRect(0, 0, w, h)
    url = c.toDataURL("image/jpeg", quality)
  } else {
    const { gl, canvas, loc } = g
    canvas.width = w
    canvas.height = h
    gl.viewport(0, 0, w, h)
    const [br, bg, bb] = hexToRgba(colors[0] ?? "#ffffff")
    gl.clearColor(br, bg, bb, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

    // camera: the visible half height at the plane is 1 / zoom world units
    const aspect = s.width / s.height
    const zoom = Math.max(0.05, s.zoom / 100)
    const dist = 1 / zoom / Math.tan(FOV / 2)
    const half = (1.25 * Math.hypot(1, aspect)) / zoom + s.amplitude * 0.6 + 0.5
    const model = mul(rotY(TILT), rotZ((s.angle * Math.PI) / 180))
    const viewProj = mul(perspective(FOV, aspect, dist * 0.1, dist * 4 + half * 2), translate(0, 0, -dist))

    gl.uniform1f(loc("uHalf"), half)
    gl.uniformMatrix4fv(loc("uModel"), false, model)
    gl.uniformMatrix4fv(loc("uViewProj"), false, viewProj)
    gl.uniform3f(loc("uCam"), 0, 0, dist)
    gl.uniform1f(loc("uStrength"), s.strength)
    gl.uniform1f(loc("uDensity"), s.density)
    gl.uniform1f(loc("uFreq"), s.frequency)
    gl.uniform1f(loc("uAmp"), s.amplitude)
    gl.uniform1f(loc("uReflect"), s.reflection / 100)
    gl.uniform2f(loc("uSeed"), (s.seed % 1000) * 0.137, (Math.floor(s.seed / 1000) % 1000) * 0.071)
    const labs = new Float32Array(MAX_COLORS * 3)
    const list = colors.length ? colors.slice(0, MAX_COLORS) : ["#ffffff"]
    list.forEach((c, i) => labs.set(lab(c), 3 * i))
    gl.uniform1i(loc("uCount"), list.length)
    gl.uniform3fv(loc("uLab"), labs)
    gl.drawElements(gl.TRIANGLES, g.indexCount, g.indexType, 0)
    url = canvas.toDataURL("image/jpeg", quality)
  }

  results.set(key, url)
  if (results.size > 6) results.delete(results.keys().next().value!)
  return url
}
