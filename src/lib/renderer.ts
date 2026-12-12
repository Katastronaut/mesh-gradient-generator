import { MAX_POINTS, type MeshState } from "./mesh"

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
#define MAX_POINTS ${MAX_POINTS}
uniform vec2 uRes;
uniform int uCount;
uniform vec3 uColors[MAX_POINTS];
uniform vec3 uPoints[MAX_POINTS]; // x, y, radius
uniform vec3 uBg;
uniform float uBlur;
uniform float uWarp;
uniform float uWarpScale;
uniform float uGrain;
uniform float uSeed;
uniform float uTime;
out vec4 outColor;

// --- colour space helpers (mix in OKLab for smooth, vivid transitions) ---
vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 toSrgb(vec3 c) { c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 linToOklab(vec3 c) {
  float l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b;
  float m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b;
  float s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;
  l = pow(l, 1.0/3.0); m = pow(m, 1.0/3.0); s = pow(s, 1.0/3.0);
  return vec3(0.2104542553*l + 0.7936177850*m - 0.0040720468*s,
              1.9779984951*l - 2.4285922050*m + 0.4505937099*s,
              0.0259040371*l + 0.7827717662*m - 0.8086757660*s);
}
vec3 oklabToLin(vec3 c) {
  float l = c.x + 0.3963377774*c.y + 0.2158037573*c.z;
  float m = c.x - 0.1055613458*c.y - 0.0638541728*c.z;
  float s = c.x - 0.0894841775*c.y - 1.2914855480*c.z;
  l = l*l*l; m = m*m*m; s = s*s*s;
  return vec3( 4.0767416621*l - 3.3077115913*m + 0.2309699292*s,
              -1.2684380046*l + 2.6097574011*m - 0.3413193965*s,
              -0.0041960863*l - 0.7034186147*m + 1.7076147010*s);
}

// --- simplex noise (Ashima / Stefan Gustavson, MIT) ---
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }
float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v -   i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 )) + i.x + vec3(0.0, i1.x, 1.0 ));
  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
  m = m*m; m = m*m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  uv.y = 1.0 - uv.y;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * aspect, uv.y);

  // liquid domain warping
  float freq = mix(0.25, 2.6, uWarpScale);
  vec2 s = vec2(uSeed * 0.137, uSeed * 0.071);
  float t = uTime;
  vec2 q = vec2(snoise(p * freq + s + vec2(0.0, t * 0.6)),
                snoise(p * freq + s + vec2(5.2, 1.3) - vec2(t * 0.5, 0.0)));
  vec2 r = vec2(snoise(p * freq + q * 0.9 + s + vec2(1.7, 9.2)),
                snoise(p * freq + q * 0.9 + s + vec2(8.3, 2.8)));
  p += r * uWarp * 0.45;

  // weighted blending of the colour points
  float sharp = mix(5.0, 0.9, uBlur);
  vec3 bgLab = linToOklab(toLinear(uBg));
  float bgW = 0.035;
  vec3 acc = bgLab * bgW;
  float wsum = bgW;
  for (int i = 0; i < MAX_POINTS; i++) {
    if (i >= uCount) break;
    vec3 pt = uPoints[i];
    vec2 c = vec2(pt.x * aspect, pt.y);
    float d = length(p - c) / max(pt.z, 0.01);
    float w = exp(-d * d * sharp);
    acc += linToOklab(toLinear(uColors[i])) * w;
    wsum += w;
  }
  vec3 col = toSrgb(oklabToLin(acc / wsum));

  // film grain (resolution independent size)
  vec2 gp = floor(gl_FragCoord.xy / max(1.0, uRes.y / 1100.0));
  float n = hash(gp + fract(uSeed * 0.013) * 100.0) - 0.5;
  col += n * uGrain * 0.28;

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`

type GLCtx = {
  gl: WebGL2RenderingContext
  uniforms: Record<string, WebGLUniformLocation | null>
}

const cache = new WeakMap<HTMLCanvasElement | OffscreenCanvas, GLCtx>()

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader error")
  return sh
}

function setup(canvas: HTMLCanvasElement | OffscreenCanvas): GLCtx {
  const existing = cache.get(canvas)
  if (existing) return existing
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false }) as WebGL2RenderingContext | null
  if (!gl) throw new Error("WebGL2 is not supported in this browser.")
  const prog = gl.createProgram()!
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT))
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link error")
  gl.useProgram(prog)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, "aPos")
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const names = ["uRes", "uCount", "uColors", "uPoints", "uBg", "uBlur", "uWarp", "uWarpScale", "uGrain", "uSeed", "uTime"]
  const uniforms: GLCtx["uniforms"] = {}
  for (const n of names) uniforms[n] = gl.getUniformLocation(prog, n)
  const ctx = { gl, uniforms }
  cache.set(canvas, ctx)
  return ctx
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "")
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h
  const n = parseInt(full, 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** Point positions including the gentle drift used in animation mode. */
export function animatedPoints(state: MeshState, time: number) {
  return state.points.map((p, i) => {
    if (!state.animate || time === 0) return p
    const a = i * 1.7 + state.seed
    return {
      ...p,
      x: p.x + Math.sin(time * 0.7 + a) * 0.06,
      y: p.y + Math.cos(time * 0.6 + a * 1.3) * 0.06,
    }
  })
}

export function render(canvas: HTMLCanvasElement | OffscreenCanvas, state: MeshState, time = 0) {
  const { gl, uniforms: u } = setup(canvas)
  gl.viewport(0, 0, canvas.width, canvas.height)
  const pts = animatedPoints(state, time)
  const colors = new Float32Array(MAX_POINTS * 3)
  const points = new Float32Array(MAX_POINTS * 3)
  pts.slice(0, MAX_POINTS).forEach((p, i) => {
    colors.set(hexToRgb(p.color), i * 3)
    points.set([p.x, p.y, p.radius], i * 3)
  })
  gl.uniform2f(u.uRes, canvas.width, canvas.height)
  gl.uniform1i(u.uCount, Math.min(pts.length, MAX_POINTS))
  gl.uniform3fv(u.uColors, colors)
  gl.uniform3fv(u.uPoints, points)
  gl.uniform3fv(u.uBg, hexToRgb(state.background))
  gl.uniform1f(u.uBlur, state.blur)
  gl.uniform1f(u.uWarp, state.warp)
  gl.uniform1f(u.uWarpScale, state.warpScale)
  gl.uniform1f(u.uGrain, state.grain)
  gl.uniform1f(u.uSeed, state.seed)
  gl.uniform1f(u.uTime, time)
  gl.drawArrays(gl.TRIANGLES, 0, 6)
}

/** Renders the gradient at an arbitrary resolution and returns an image blob. */
export async function renderToBlob(
  state: MeshState,
  width: number,
  height: number,
  type: "image/png" | "image/jpeg" | "image/webp",
  time = 0
): Promise<Blob> {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  render(canvas, state, time)
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.95))
  // free the GL context right away – large exports are memory hungry
  cache.get(canvas)?.gl.getExtension("WEBGL_lose_context")?.loseContext()
  if (!blob) throw new Error("Export failed")
  return blob
}
