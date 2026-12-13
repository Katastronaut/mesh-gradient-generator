import type { MeshState } from "./mesh"

// ---------------------------------------------------------------------------
// Shader style: a static colour field rendered with WebGL.
//
// Every visible shape is a colour point. Each pixel blends the points by inverse
// distance in OKLab (so blue → yellow does not pass through grey), after its
// position has been pushed around by a domain-warped noise field and an optional
// swirl around the centre. "Relief" reads the same warp field as a height map and
// lights it, which gives the folded, glossy look of 3D shader gradients.
//
// Everything here (noise, warp, blending, lighting) is our own code; the result
// is a JPEG that the SVG pipeline in render.ts embeds and filters like any other
// style, so preview and every export stay identical.
// ---------------------------------------------------------------------------

const MAX_POINTS = 12

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 uRes;
uniform vec2 uAspect;          // (sqrt(w/h), 1/sqrt(w/h)): equal area for every ratio
uniform int uCount;
uniform vec2 uPos[${MAX_POINTS}];       // 0…1, y down
uniform vec3 uLab[${MAX_POINTS}];       // OKLab
uniform float uWeight[${MAX_POINTS}];
uniform vec3 uBgLab;
uniform float uPow;            // falloff exponent: high = distinct cells, low = soft
uniform float uWarp;
uniform float uSwirl;
uniform float uFreq;
uniform float uRelief;
uniform vec2 uSeed;

// small arithmetic hash: two pseudo-random values in -1…1 per lattice cell
vec2 rnd2(vec2 c) {
  c += uSeed;
  vec3 v = fract(vec3(c.x, c.y, c.x + c.y) * vec3(0.1153, 0.1371, 0.0917));
  v += dot(v, v.zxy + 21.17);
  return fract(vec2(v.x * v.y, v.y * v.z) + v.zx) * 2.0 - 1.0;
}

// gradient noise with a quintic fade, roughly -0.7…0.7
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

// three octaves, each turned by ~37° so the lattice never lines up
float fbm(vec2 p) {
  float s = 0.0;
  float amp = 0.6;
  mat2 turn = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 3; i++) {
    s += amp * gnoise(p);
    p = turn * p + vec2(3.1, 1.7);
    amp *= 0.45;
  }
  return s;
}

// two-step domain warp: a slow field (zw) bends the coordinates of a second one (xy)
vec4 field(vec2 p) {
  vec2 q = p * uFreq;
  vec2 a = vec2(fbm(q), fbm(q + vec2(4.7, 1.9)));
  return vec4(fbm(q + 2.2 * a + vec2(1.3, 8.1)), fbm(q + 2.2 * a + vec2(7.9, 3.4)), a);
}

// relief height: mostly the slow stage, so the surface rolls in broad waves
float height(vec4 f) {
  return dot(f.zw, vec2(0.7, 0.7)) + 0.15 * dot(f.xy, vec2(0.7, -0.7));
}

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
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

void main() {
  vec2 uv = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes;
  vec2 p = (uv - 0.5) * uAspect;

  vec4 f = field(p);
  vec2 wp = p + uWarp * f.xy;
  float ang = uSwirl * exp(-2.2 * dot(wp, wp));
  float cs = cos(ang);
  float sn = sin(ang);
  wp = mat2(cs, sn, -sn, cs) * wp;

  // inverse-distance blend; the background colour is a weak, ever-present term
  float eps = 0.0015;
  float wb = 0.35 / pow(0.5 + eps, uPow * 0.5);
  vec3 lab = uBgLab * wb;
  float sum = wb;
  for (int i = 0; i < ${MAX_POINTS}; i++) {
    if (i >= uCount) break;
    vec2 d = wp - (uPos[i] - 0.5) * uAspect;
    float w = uWeight[i] / pow(dot(d, d) + eps, uPow * 0.5);
    lab += uLab[i] * w;
    sum += w;
  }
  lab /= sum;
  vec3 col = labToLinear(lab);

  if (uRelief > 0.0) {
    // the warp field read as a height map, lit from the upper left
    // central differences over a wide step also smooth out the finest creases
    float e = 0.012;
    float hx = height(field(p + vec2(e, 0.0))) - height(field(p - vec2(e, 0.0)));
    float hy = height(field(p + vec2(0.0, e))) - height(field(p - vec2(0.0, e)));
    vec2 g = vec2(hx, hy) / (2.0 * e) / uFreq * uRelief * 1.6;
    vec3 n = normalize(vec3(-g, 1.0));
    vec3 L = normalize(vec3(-0.45, -0.55, 0.7));
    float diff = dot(n, L) / L.z;                 // 1 on flat ground
    float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 18.0);
    col *= mix(1.0, clamp(diff, 0.55, 1.4), uRelief);
    col += spec * uRelief * 0.3 * (1.0 - col * 0.5);
  }

  vec3 srgb = toSrgb(col);
  // ±½ step of triangular dither: no banding in 8-bit output
  float t = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453)
          + fract(sin(dot(gl_FragCoord.xy, vec2(39.3468, 11.135))) * 24634.6345) - 1.0;
  gl_FragColor = vec4(srgb + t / 255.0, 1.0);
}
`

type GL = {
  canvas: HTMLCanvasElement
  gl: WebGLRenderingContext
  prog: WebGLProgram
  loc: (name: string) => WebGLUniformLocation | null
  maxDim: number
}

let ctx: GL | null | undefined

function setup(): GL | null {
  if (ctx !== undefined) return ctx
  const canvas = document.createElement("canvas")
  const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, antialias: false, alpha: false, premultipliedAlpha: false })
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
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const aPos = gl.getAttribLocation(prog, "aPos")
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)
  const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array
  const maxDim = Math.min(vp[0], vp[1], gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number, 8192)
  const cache = new Map<string, WebGLUniformLocation | null>()
  const loc = (name: string) => {
    if (!cache.has(name)) cache.set(name, gl.getUniformLocation(prog, name))
    return cache.get(name)!
  }
  canvas.addEventListener("webglcontextlost", () => (ctx = undefined))
  return (ctx = { canvas, gl, prog, loc, maxDim })
}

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

/** sRGB hex (with optional alpha, composited over `under`) → OKLab. */
function lab(hex: string, under?: number[]) {
  const [r, g, b, a] = hexToRgba(hex)
  const lin = [r, g, b].map(toLinear)
  const mixed = under && a < 1 ? lin.map((v, i) => v * a + under[i] * (1 - a)) : lin
  return { lab: linearToLab(mixed), lin: mixed }
}

// --- public API ------------------------------------------------------------

/** Shader inputs only: filters, grain and export settings are applied later in SVG. */
function shaderKey(s: MeshState, w: number, h: number) {
  const visible = s.shapes.filter((sh) => s.colors[sh.color] && !s.hidden[sh.color])
  return JSON.stringify([w, h, s.width / s.height, s.colors, s.hidden, visible.map((sh) => [sh.color, sh.pts, sh.soft]), s.blur, s.warp, s.swirl, s.detail, s.relief, s.seed])
}

const results = new Map<string, string>()

/**
 * Renders the shader field at (up to) `maxPx` on the long side and returns it as
 * a JPEG data URL. Results are cached, so changing a filter does not re-render.
 */
export function shaderImage(s: MeshState, maxPx: number, quality = 0.95): string {
  const g = setup()
  const k = Math.min(1, maxPx / Math.max(s.width, s.height), (g?.maxDim ?? 4096) / Math.max(s.width, s.height))
  const w = Math.max(1, Math.round(s.width * k))
  const h = Math.max(1, Math.round(s.height * k))
  const key = shaderKey(s, w, h) + quality
  const hit = results.get(key)
  if (hit) return hit

  const visible = (i: number) => s.colors[i] && !s.hidden[i]
  const bgHex = s.colors.find((_, i) => visible(i)) ?? "#ffffff"
  const bg = lab(bgHex, [1, 1, 1])
  const points = s.shapes.filter((sh) => visible(sh.color)).slice(0, MAX_POINTS)

  let url: string
  if (!g) {
    // no WebGL: a flat fill in the background colour keeps everything working
    const c = document.createElement("canvas")
    c.width = w
    c.height = h
    const x = c.getContext("2d")!
    x.fillStyle = bgHex.slice(0, 7)
    x.fillRect(0, 0, w, h)
    url = c.toDataURL("image/jpeg", quality)
  } else {
    const { gl, canvas, loc } = g
    canvas.width = w
    canvas.height = h
    gl.viewport(0, 0, w, h)
    const a = Math.sqrt(s.width / s.height)
    gl.uniform2f(loc("uRes"), w, h)
    gl.uniform2f(loc("uAspect"), a, 1 / a)
    gl.uniform1i(loc("uCount"), points.length)
    const pos = new Float32Array(MAX_POINTS * 2)
    const labs = new Float32Array(MAX_POINTS * 3)
    const weights = new Float32Array(MAX_POINTS)
    points.forEach((sh, i) => {
      const xs = sh.pts.filter((_, j) => j % 2 === 0)
      const ys = sh.pts.filter((_, j) => j % 2 === 1)
      pos[2 * i] = (Math.min(...xs) + Math.max(...xs)) / 2
      pos[2 * i + 1] = (Math.min(...ys) + Math.max(...ys)) / 2
      labs.set(lab(s.colors[sh.color], bg.lin).lab, 3 * i)
      weights[i] = 0.4 + 0.6 * sh.soft
    })
    gl.uniform2fv(loc("uPos"), pos)
    gl.uniform3fv(loc("uLab"), labs)
    gl.uniform1fv(loc("uWeight"), weights)
    gl.uniform3fv(loc("uBgLab"), bg.lab)
    gl.uniform1f(loc("uPow"), 5.5 - 4 * (s.blur / 100))
    gl.uniform1f(loc("uWarp"), (s.warp / 100) * 0.9)
    gl.uniform1f(loc("uSwirl"), (s.swirl / 100) * 5)
    gl.uniform1f(loc("uFreq"), 0.5 + (s.detail / 100) * 3.5)
    gl.uniform1f(loc("uRelief"), s.relief / 100)
    gl.uniform2f(loc("uSeed"), (s.seed % 997) * 1.37, Math.floor(s.seed / 997) % 997 * 0.73)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    url = canvas.toDataURL("image/jpeg", quality)
  }

  results.set(key, url)
  if (results.size > 6) results.delete(results.keys().next().value!)
  return url
}
