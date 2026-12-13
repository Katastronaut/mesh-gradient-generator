/**
 * Shader style: a 3D noise shape – a plane, a sphere or a water surface – coloured by its
 * position, lit and seen through a perspective camera, rendered as a still in plain WebGL.
 *
 * - Shapes: plane = a 10 × 10 sheet of 1 × 192 cells (every row a straight line between its
 *   ends); water = the same sheet in 192 × 192 cells; sphere = a unit icosphere (64
 *   subdivisions). See shader-geometry.ts.
 * - Plane / water: each vertex is pushed along the normal (0, 0, 1) by
 *   0.75 · noise(0.43 · position · density + time · speed) · strength, with classic 3D Perlin
 *   noise scaled by 2.2. Base colour mix(ramp(smoothstep(−3, 3, x)), last, z) of the
 *   displaced position, unclamped.
 * - Sphere: each vertex is pushed along its normal by
 *   periodicNoise((normal + time · speed) · density, period 10) · strength, then turned about
 *   the y-axis by sin(v · frequency + time · speed) · amplitude ("spiral"; v = latitude
 *   texture coordinate). Base colour mix(last, ramp(smoothstep(−1, 1, y)), |position|).
 * - Colours: 3 to 6. The last one is mixed in by the wave height (plane, water) or by the
 *   distance from the centre (sphere); the others form the ramp, evenly spaced stops with
 *   linear blends: left → right across the plane and water, top → bottom on the sphere. With
 *   three colours this is exactly mix(c1, c2, t) (plane, water) and mix(c2, c1, t) (sphere).
 * - Light: one ambient light of intensity brightness · π on a physically based material
 *   (metalness 0.2): the visible colour is irradiance · (1/π) · base · (1 − metalness).
 * - The colour is written as computed: no tone mapping, no sRGB encoding. Colours are
 *   hex / 255. Alpha is 1 on the shape; the canvas is transparent elsewhere.
 * - Camera: perspective, field of view `fov` (vertical), near 0.1, far 1000, placed on a sphere
 *   around the origin (azimuth, polar, distance) looking at the origin. The plane and water
 *   use `distance` with zoom 1; the sphere is always seen from distance 14 and uses
 *   4 × `zoom` (base size: at zoom 1 the default sphere covers a 2 : 1 canvas).
 *   The shape sits at position and is turned by rotation (degrees, Euler XYZ). Drawn
 *   double-sided with depth test and multisampling.
 *
 * No animation: the picture is the frame at `time`.
 *
 * The canvas is transparent where the shape does not reach.
 */

import { grid, icosphere, type Mesh } from "./shader-geometry"
import { attribute, buffer, program, type GL } from "./shader-gl"

export type ShaderShape = "plane" | "sphere" | "water"

export type ShaderParams = {
  shape: ShaderShape
  /** the frame; the noise is sampled at time · speed */
  time: number
  speed: number
  /** how far the noise pushes the surface */
  strength: number
  /** how fine the noise is */
  density: number
  /** sphere only: how often the spiral turns along the latitude */
  frequency: number
  /** sphere only: how far the spiral turns ("Spiral") */
  amplitude: number
  /** light intensity (ambient intensity / π) */
  brightness: number
  positionX: number
  positionY: number
  positionZ: number
  /** degrees */
  rotationX: number
  rotationY: number
  rotationZ: number
  /** camera, degrees */
  azimuth: number
  polar: number
  /** camera distance – plane and water */
  distance: number
  /** camera zoom – sphere */
  zoom: number
  fov: number
}

export const SHADER_SHAPES: ShaderShape[] = ["plane", "sphere", "water"]

/** The default look of the style. */
export const SHADER_DEFAULTS: ShaderParams = {
  shape: "plane",
  time: 0,
  speed: 0.4,
  strength: 4,
  density: 1.2,
  frequency: 5.5,
  amplitude: 1,
  brightness: 1.2,
  positionX: 0,
  positionY: 0,
  positionZ: 0,
  rotationX: 0,
  rotationY: 10,
  rotationZ: 50,
  azimuth: 180,
  polar: 90,
  distance: 13.1,
  zoom: 1,
  fov: 10,
}
export const SHADER_DEFAULT_COLORS = ["#ff5005", "#dbba95", "#d0bce1"]
export const SHADER_MIN_COLORS = 3
export const SHADER_MAX_COLORS = 6
const MAX_STOPS = SHADER_MAX_COLORS - 1

/**
 * At a field of view of 180° tan(fov / 2) is infinite and the whole picture collapses into
 * its centre; 179° is the widest that still forms a picture.
 */
export const MAX_FOV = 179

const METALNESS = 0.2
const NEAR = 0.1
const FAR = 1000
/** the sphere's camera distance */
const SPHERE_DISTANCE = 14
/** The sphere's base magnification: user zoom 1 = 4× (a power of two, so the scaling is exact). */
const SPHERE_ZOOM = 4

// ---------------------------------------------------------------------------
// GLSL
// ---------------------------------------------------------------------------

const NOISE = /* glsl */ `
// Classic 3D Perlin noise (gradient noise on the integer lattice, permutation by the
// polynomial (34x² + x) mod 289, gradients on an octahedron, quintic fade), scaled by 2.2.
vec3 wrap289(vec3 v) { return v - floor(v * (1.0 / 289.0)) * 289.0; }
vec4 wrap289(vec4 v) { return v - floor(v * (1.0 / 289.0)) * 289.0; }
vec4 hash289(vec4 v) { return wrap289(((v * 34.0) + 1.0) * v); }
vec4 invLength(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
vec3 quintic(vec3 t) { return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }

// noise at offset f0 inside the lattice cell between corners cell0 and cell1
float lattice(vec3 cell0, vec3 cell1, vec3 f0) {
  vec3 f1 = f0 - vec3(1.0);

  vec4 ix = vec4(cell0.x, cell1.x, cell0.x, cell1.x);
  vec4 iy = vec4(cell0.yy, cell1.yy);
  vec4 ixy = hash289(hash289(ix) + iy);
  vec4 h0 = hash289(ixy + cell0.zzzz);
  vec4 h1 = hash289(ixy + cell1.zzzz);

  vec4 gx0 = h0 * (1.0 / 7.0);
  vec4 gy0 = fract(floor(gx0) * (1.0 / 7.0)) - 0.5;
  gx0 = fract(gx0);
  vec4 gz0 = vec4(0.5) - abs(gx0) - abs(gy0);
  vec4 s0 = step(gz0, vec4(0.0));
  gx0 -= s0 * (step(0.0, gx0) - 0.5);
  gy0 -= s0 * (step(0.0, gy0) - 0.5);

  vec4 gx1 = h1 * (1.0 / 7.0);
  vec4 gy1 = fract(floor(gx1) * (1.0 / 7.0)) - 0.5;
  gx1 = fract(gx1);
  vec4 gz1 = vec4(0.5) - abs(gx1) - abs(gy1);
  vec4 s1 = step(gz1, vec4(0.0));
  gx1 -= s1 * (step(0.0, gx1) - 0.5);
  gy1 -= s1 * (step(0.0, gy1) - 0.5);

  vec3 g000 = vec3(gx0.x, gy0.x, gz0.x);
  vec3 g100 = vec3(gx0.y, gy0.y, gz0.y);
  vec3 g010 = vec3(gx0.z, gy0.z, gz0.z);
  vec3 g110 = vec3(gx0.w, gy0.w, gz0.w);
  vec3 g001 = vec3(gx1.x, gy1.x, gz1.x);
  vec3 g101 = vec3(gx1.y, gy1.y, gz1.y);
  vec3 g011 = vec3(gx1.z, gy1.z, gz1.z);
  vec3 g111 = vec3(gx1.w, gy1.w, gz1.w);

  vec4 n0 = invLength(vec4(dot(g000, g000), dot(g010, g010), dot(g100, g100), dot(g110, g110)));
  g000 *= n0.x;
  g010 *= n0.y;
  g100 *= n0.z;
  g110 *= n0.w;
  vec4 n1 = invLength(vec4(dot(g001, g001), dot(g011, g011), dot(g101, g101), dot(g111, g111)));
  g001 *= n1.x;
  g011 *= n1.y;
  g101 *= n1.z;
  g111 *= n1.w;

  float v000 = dot(g000, f0);
  float v100 = dot(g100, vec3(f1.x, f0.yz));
  float v010 = dot(g010, vec3(f0.x, f1.y, f0.z));
  float v110 = dot(g110, vec3(f1.xy, f0.z));
  float v001 = dot(g001, vec3(f0.xy, f1.z));
  float v101 = dot(g101, vec3(f1.x, f0.y, f1.z));
  float v011 = dot(g011, vec3(f0.x, f1.yz));
  float v111 = dot(g111, f1);

  vec3 w = quintic(f0);
  vec4 vz = mix(vec4(v000, v100, v010, v110), vec4(v001, v101, v011, v111), w.z);
  vec2 vyz = mix(vz.xy, vz.zw, w.y);
  return 2.2 * mix(vyz.x, vyz.y, w.x);
}

float perlin3(vec3 p) {
  vec3 cell0 = floor(p);
  vec3 cell1 = cell0 + vec3(1.0);
  return lattice(wrap289(cell0), wrap289(cell1), fract(p));
}

// the same noise repeating every \`period\` units
float perlin3Periodic(vec3 p, vec3 period) {
  vec3 cell0 = mod(floor(p), period);
  vec3 cell1 = mod(cell0 + vec3(1.0), period);
  return lattice(wrap289(cell0), wrap289(cell1), fract(p));
}
`

const SHEET_VERTEX = /* glsl */ `
attribute vec3 aPosition;

uniform mat4 uModelView;
uniform mat4 uProjection;
uniform float uTime;
uniform float uSpeed;
uniform float uDensity;
uniform float uStrength;

varying vec3 vPos;
${NOISE}
void main() {
  float t = uTime * uSpeed;
  float push = 0.75 * perlin3(0.43 * aPosition * uDensity + t);
  // the sheet's normal is (0, 0, 1)
  vec3 pos = aPosition + vec3(0.0, 0.0, 1.0) * push * uStrength;
  vPos = pos;
  gl_Position = uProjection * uModelView * vec4(pos, 1.0);
}
`

const SPHERE_VERTEX = /* glsl */ `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec2 aUv;

uniform mat4 uModelView;
uniform mat4 uProjection;
uniform float uTime;
uniform float uSpeed;
uniform float uDensity;
uniform float uStrength;
uniform float uFrequency;
uniform float uAmplitude;

varying vec3 vPos;
${NOISE}
vec3 turnY(vec3 v, float angle) {
  float s = sin(angle);
  float c = cos(angle);
  return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c) * v;
}

void main() {
  float t = uTime * uSpeed;
  float push = perlin3Periodic((aNormal + t) * uDensity, vec3(10.0)) * uStrength;
  float angle = sin(aUv.y * uFrequency + t) * uAmplitude;
  vec3 pos = aPosition + (aNormal * push);
  pos = turnY(pos, angle);
  vPos = pos;
  gl_Position = uProjection * uModelView * vec4(pos, 1.);
}
`

const fragment = (sphere: boolean) => /* glsl */ `
${sphere ? "#define SPHERE" : ""}
uniform vec3 uRamp[${MAX_STOPS}]; // ramp colours in order of t
uniform float uStops; // number of ramp colours, 2 … ${MAX_STOPS}
uniform vec3 uLast; // wave / centre colour
uniform float uAmbient; // ambient light intensity
uniform float uMetalness;

varying vec3 vPos;

// evenly spaced stops; with two stops exactly mix(uRamp[0], uRamp[1], t)
vec3 ramp(float t) {
  float s = t * (uStops - 1.0);
  float i = min(floor(s), uStops - 2.0);
  float f = s - i;
  vec3 a = uRamp[0];
  vec3 b = uRamp[1];
  for (int k = 1; k < ${MAX_STOPS - 1}; k++) {
    if (float(k) == i) {
      a = uRamp[k];
      b = uRamp[k + 1];
    }
  }
  return mix(a, b, f);
}

vec3 baseColor() {
#ifdef SPHERE
  float distanceToCenter = distance(vPos, vec3(0, 0, 0));
  return mix(uLast, ramp(smoothstep(-1.0, 1.0, vPos.y)), distanceToCenter);
#else
  return mix(ramp(smoothstep(-3.0, 3.0, vPos.x)), uLast, vPos.z);
#endif
}
${AMBIENT_LIGHT}
`

const AMBIENT_LIGHT = /* glsl */ `
void main() {
  vec3 base = baseColor();
  vec3 albedo = base * (1.0 - uMetalness);
  vec3 light = vec3(uAmbient) * (0.3183098861837907 * albedo); // irradiance · Lambert
  gl_FragColor = vec4(light, 1.0);
}
`

// ---------------------------------------------------------------------------
// Matrices (column-major, like WebGL)
// ---------------------------------------------------------------------------

// The matrices are built in float64 step by step (Euler → quaternion → compose for the shape;
// spherical → lookAt → quaternion → compose → inverse for the camera), then stored as float32.

type Mat4 = number[]
type Vec3 = [number, number, number]
type Quat = [number, number, number, number] // x, y, z, w
const RAD = Math.PI / 180
/** degrees → radians */
const toRad = (deg: number) => (deg / 180) * Math.PI

function multiply(a: Mat4, b: Mat4): Mat4 {
  const r = new Array(16).fill(0)
  for (let c = 0; c < 4; c++)
    for (let row = 0; row < 4; row++) {
      let v = 0
      for (let k = 0; k < 4; k++) v += a[k * 4 + row] * b[c * 4 + k]
      r[c * 4 + row] = v
    }
  return r
}

/** Quaternion of the Euler angles (radians), order XYZ. */
function eulerXYZ(x: number, y: number, z: number): Quat {
  const [c1, c2, c3] = [Math.cos(x / 2), Math.cos(y / 2), Math.cos(z / 2)]
  const [s1, s2, s3] = [Math.sin(x / 2), Math.sin(y / 2), Math.sin(z / 2)]
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3]
}

/** Translation · rotation (scale 1). */
function compose(p: Vec3, [x, y, z, w]: Quat): Mat4 {
  const [x2, y2, z2] = [x + x, y + y, z + z]
  const [xx, xy, xz] = [x * x2, x * y2, x * z2]
  const [yy, yz, zz] = [y * y2, y * z2, z * z2]
  const [wx, wy, wz] = [w * x2, w * y2, w * z2]
  // prettier-ignore
  return [
    1 - (yy + zz), xy + wz, xz - wy, 0,
    xy - wz, 1 - (xx + zz), yz + wx, 0,
    xz + wy, yz - wx, 1 - (xx + yy), 0,
    p[0], p[1], p[2], 1,
  ]
}

/** Quaternion of a pure rotation matrix. */
function quatFromRotation(m: Mat4): Quat {
  const [m11, m12, m13] = [m[0], m[4], m[8]]
  const [m21, m22, m23] = [m[1], m[5], m[9]]
  const [m31, m32, m33] = [m[2], m[6], m[10]]
  const trace = m11 + m22 + m33
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0)
    return [(m32 - m23) * s, (m13 - m31) * s, (m21 - m12) * s, 0.25 / s]
  }
  if (m11 > m22 && m11 > m33) {
    const s = 2.0 * Math.sqrt(1.0 + m11 - m22 - m33)
    return [0.25 * s, (m12 + m21) / s, (m13 + m31) / s, (m32 - m23) / s]
  }
  if (m22 > m33) {
    const s = 2.0 * Math.sqrt(1.0 + m22 - m11 - m33)
    return [(m12 + m21) / s, 0.25 * s, (m23 + m32) / s, (m13 - m31) / s]
  }
  const s = 2.0 * Math.sqrt(1.0 + m33 - m11 - m22)
  return [(m13 + m31) / s, (m23 + m32) / s, 0.25 * s, (m21 - m12) / s]
}

/** General 4 × 4 inverse (cofactors / determinant). */
function invert(te: Mat4): Mat4 {
  const [n11, n21, n31, n41, n12, n22, n32, n42, n13, n23, n33, n43, n14, n24, n34, n44] = te
  const t11 = n23 * n34 * n42 - n24 * n33 * n42 + n24 * n32 * n43 - n22 * n34 * n43 - n23 * n32 * n44 + n22 * n33 * n44
  const t12 = n14 * n33 * n42 - n13 * n34 * n42 - n14 * n32 * n43 + n12 * n34 * n43 + n13 * n32 * n44 - n12 * n33 * n44
  const t13 = n13 * n24 * n42 - n14 * n23 * n42 + n14 * n22 * n43 - n12 * n24 * n43 - n13 * n22 * n44 + n12 * n23 * n44
  const t14 = n14 * n23 * n32 - n13 * n24 * n32 - n14 * n22 * n33 + n12 * n24 * n33 + n13 * n22 * n34 - n12 * n23 * n34
  const det = n11 * t11 + n21 * t12 + n31 * t13 + n41 * t14
  if (det === 0) return new Array(16).fill(0)
  const k = 1 / det
  // prettier-ignore
  return [
    t11 * k,
    (n24 * n33 * n41 - n23 * n34 * n41 - n24 * n31 * n43 + n21 * n34 * n43 + n23 * n31 * n44 - n21 * n33 * n44) * k,
    (n22 * n34 * n41 - n24 * n32 * n41 + n24 * n31 * n42 - n21 * n34 * n42 - n22 * n31 * n44 + n21 * n32 * n44) * k,
    (n23 * n32 * n41 - n22 * n33 * n41 - n23 * n31 * n42 + n21 * n33 * n42 + n22 * n31 * n43 - n21 * n32 * n43) * k,
    t12 * k,
    (n13 * n34 * n41 - n14 * n33 * n41 + n14 * n31 * n43 - n11 * n34 * n43 - n13 * n31 * n44 + n11 * n33 * n44) * k,
    (n14 * n32 * n41 - n12 * n34 * n41 - n14 * n31 * n42 + n11 * n34 * n42 + n12 * n31 * n44 - n11 * n32 * n44) * k,
    (n12 * n33 * n41 - n13 * n32 * n41 + n13 * n31 * n42 - n11 * n33 * n42 - n12 * n31 * n43 + n11 * n32 * n43) * k,
    t13 * k,
    (n14 * n23 * n41 - n13 * n24 * n41 - n14 * n21 * n43 + n11 * n24 * n43 + n13 * n21 * n44 - n11 * n23 * n44) * k,
    (n12 * n24 * n41 - n14 * n22 * n41 + n14 * n21 * n42 - n11 * n24 * n42 - n12 * n21 * n44 + n11 * n22 * n44) * k,
    (n13 * n22 * n41 - n12 * n23 * n41 - n13 * n21 * n42 + n11 * n23 * n42 + n12 * n21 * n43 - n11 * n22 * n43) * k,
    t14 * k,
    (n13 * n24 * n31 - n14 * n23 * n31 + n14 * n21 * n33 - n11 * n24 * n33 - n13 * n21 * n34 + n11 * n23 * n34) * k,
    (n14 * n22 * n31 - n12 * n24 * n31 - n14 * n21 * n32 + n11 * n24 * n32 + n12 * n21 * n34 - n11 * n22 * n34) * k,
    (n12 * n23 * n31 - n13 * n22 * n31 + n13 * n21 * n32 - n11 * n23 * n32 - n12 * n21 * n33 + n11 * n22 * n33) * k,
  ]
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const lengthSq = (v: Vec3) => v[0] * v[0] + v[1] * v[1] + v[2] * v[2]
/** v · (1 / |v|), or v when |v| = 0 */
const normalize = (v: Vec3): Vec3 => {
  const k = 1 / (Math.sqrt(lengthSq(v)) || 1)
  return [v[0] * k, v[1] * k, v[2] * k]
}

/** Camera distance and zoom: the sphere is always seen from SPHERE_DISTANCE and zooms instead. */
const camera = (p: ShaderParams) => (p.shape === "sphere" ? { distance: SPHERE_DISTANCE, zoom: SPHERE_ZOOM * p.zoom } : { distance: p.distance, zoom: 1 })

/** The shape: position, then rotation in degrees (Euler XYZ). */
function modelMatrix(p: ShaderParams): Mat4 {
  return compose([p.positionX, p.positionY, p.positionZ], eulerXYZ(toRad(p.rotationX), toRad(p.rotationY), toRad(p.rotationZ)))
}

/** Camera on a sphere around the origin (y up), looking at the origin: the view matrix. */
function viewMatrix(p: ShaderParams): Mat4 {
  const target: Vec3 = [0, 0, 0]
  const EPS = 0.000001
  const { distance } = camera(p)
  const phi = Math.max(EPS, Math.min(Math.PI - EPS, toRad(p.polar)))
  const theta = toRad(p.azimuth)
  const sinPhiR = Math.sin(phi) * distance
  const eye: Vec3 = [sinPhiR * Math.sin(theta), Math.cos(phi) * distance, sinPhiR * Math.cos(theta)]
  // lookAt: z from the target to the eye, x = up × z, y = z × x
  const up: Vec3 = [0, 1, 0]
  const toEye: Vec3 = [eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]
  let z: Vec3 = lengthSq(toEye) === 0 ? [toEye[0], toEye[1], 1] : toEye
  z = normalize(z)
  let x = cross(up, z)
  if (lengthSq(x) === 0) {
    z = normalize([z[0], z[1], z[2] + 0.0001]) // up and z parallel: the nudge for up = y
    x = cross(up, z)
  }
  x = normalize(x)
  const y = cross(z, x)
  // prettier-ignore
  const rotation = [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, 0, 0, 0, 1]
  return invert(compose(eye, quatFromRotation(rotation)))
}

/**
 * The part of the camera picture that is drawn into a viewport of w × h pixels: the window
 * whose left/top edge is at x/y and whose size is sx/sy – fractions of the picture's width and
 * height. The picture has the canvas aspect; the window may reach past its edges, where the
 * camera's picture plane goes on. The whole picture is x = y = 0, sx = sy = 1.
 */
type View = { aspect: number; x: number; y: number; sx: number; sy: number; w: number; h: number }

/** Perspective projection of `view`. */
function projectionMatrix(p: ShaderParams, view: View): Mat4 {
  let top = (NEAR * Math.tan(RAD * 0.5 * p.fov)) / camera(p).zoom
  let height = 2 * top
  let width = view.aspect * height
  let left = -0.5 * width
  left += view.x * width
  top -= view.y * height
  width *= view.sx
  height *= view.sy
  const right = left + width
  const bottom = top - height
  const x = (2 * NEAR) / (right - left)
  const y = (2 * NEAR) / (top - bottom)
  const a = (right + left) / (right - left)
  const b = (top + bottom) / (top - bottom)
  const c = -(FAR + NEAR) / (FAR - NEAR)
  const d = (-2 * FAR * NEAR) / (FAR - NEAR)
  // prettier-ignore
  return [
    x, 0, 0, 0,
    0, y, 0, 0,
    a, b, c, -1,
    0, 0, d, 0,
  ]
}

/** "#rrggbb" or "#rrggbbaa" → [r, g, b] / 255; the opacity is not used by the shader. */
/**
 * Splits the colours into the ramp (in order of t) and the last, wave / centre colour.
 * Colour 1 sits at the left of the plane and water (t = 0) and at the top of the sphere (t = 1).
 */
function shaderColors(colors: string[], shape: ShaderShape) {
  const list = colors.slice(0, SHADER_MAX_COLORS)
  while (list.length < SHADER_MIN_COLORS) list.push(SHADER_DEFAULT_COLORS[list.length])
  const ramp = list.slice(0, -1)
  return { ramp: shape === "sphere" ? ramp.reverse() : ramp, last: list[list.length - 1] }
}

function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "")
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255 || 0) as [number, number, number]
}

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------

type Geometry = { mesh: Mesh; position: WebGLBuffer; normal?: WebGLBuffer; uv?: WebGLBuffer; index?: WebGLBuffer }

type Renderer = {
  canvas: HTMLCanvasElement
  gl: GL
  programs: Map<string, WebGLProgram>
  geometries: Map<ShaderShape, Geometry>
  /** tile size */
  max: number
  /** largest viewport: up to this size a picture is drawn with one projection, tiles only move the viewport */
  dims: [number, number]
  maxTexture: number
}

let renderer: Renderer | null = null

function getRenderer(): Renderer {
  if (renderer && !renderer.gl.isContextLost()) return renderer
  const canvas = document.createElement("canvas")
  // antialias on, transparent, premultiplied alpha
  const attrs: WebGLContextAttributes = { antialias: true, alpha: true, premultipliedAlpha: true, depth: true, preserveDrawingBuffer: true }
  const gl: GL | null = canvas.getContext("webgl2", attrs) ?? canvas.getContext("webgl", attrs)
  if (!gl) throw new Error("WebGL is not available in this browser.")
  const dims = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array
  const max = Math.min(4096, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number, dims[0], dims[1])
  renderer = {
    canvas,
    gl,
    programs: new Map(),
    geometries: new Map(),
    max,
    dims: [dims[0], dims[1]],
    maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
  }
  return renderer
}

function geometry(r: Renderer, shape: ShaderShape): Geometry {
  let g = r.geometries.get(shape)
  if (!g) {
    const { gl } = r
    const mesh = shape === "sphere" ? icosphere(64) : shape === "water" ? grid(192, 192) : grid(1, 192)
    g = { mesh, position: buffer(gl, mesh.positions) }
    if (mesh.normals) g.normal = buffer(gl, mesh.normals)
    if (mesh.uvs) g.uv = buffer(gl, mesh.uvs)
    if (mesh.indices) {
      g.index = gl.createBuffer()!
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.index)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW)
    }
    r.geometries.set(shape, g)
  }
  return g
}

function shapeProgram(r: Renderer, shape: ShaderShape): WebGLProgram {
  const sphere = shape === "sphere"
  const key = sphere ? "sphere" : "sheet"
  let p = r.programs.get(key)
  if (!p) {
    p = program(r.gl, sphere ? SPHERE_VERTEX : SHEET_VERTEX, fragment(sphere), ["aPosition", "aNormal", "aUv"])
    r.programs.set(key, p)
  }
  return p
}

/**
 * Draws the window `view` of the picture into the bound framebuffer, its viewport (w × h)
 * placed at `origin` (pixels from the bottom left; negative to draw a tile of a larger
 * viewport).
 */
function draw(r: Renderer, colors: string[], p: ShaderParams, view: View, origin = { x: 0, y: 0 }) {
  const { gl } = r
  const ambient = p.brightness * Math.PI
  const prog = shapeProgram(r, p.shape)
  gl.viewport(origin.x, origin.y, view.w, view.h)
  gl.useProgram(prog)
  const u = (n: string) => gl.getUniformLocation(prog, n)
  const modelView = multiply(viewMatrix(p), modelMatrix(p))
  gl.uniformMatrix4fv(u("uModelView"), false, new Float32Array(modelView))
  gl.uniformMatrix4fv(u("uProjection"), false, new Float32Array(projectionMatrix(p, view)))
  gl.uniform1f(u("uTime"), p.time)
  gl.uniform1f(u("uSpeed"), p.speed)
  gl.uniform1f(u("uDensity"), p.density)
  gl.uniform1f(u("uStrength"), p.strength)
  gl.uniform1f(u("uFrequency"), p.frequency)
  gl.uniform1f(u("uAmplitude"), p.amplitude)
  const { ramp, last } = shaderColors(colors, p.shape)
  const stops = new Float32Array(3 * MAX_STOPS)
  ramp.forEach((c, i) => stops.set(rgb(c), 3 * i))
  gl.uniform3fv(u("uRamp"), stops)
  gl.uniform1f(u("uStops"), ramp.length)
  gl.uniform3fv(u("uLast"), rgb(last))
  gl.uniform1f(u("uAmbient"), ambient)
  gl.uniform1f(u("uMetalness"), METALNESS)

  const g = geometry(r, p.shape)
  attribute(gl, 0, g.position, 3)
  if (g.normal) attribute(gl, 1, g.normal, 3)
  else gl.disableVertexAttribArray(1)
  if (g.uv) attribute(gl, 2, g.uv, 2)
  else gl.disableVertexAttribArray(2)

  gl.disable(gl.SCISSOR_TEST)
  gl.disable(gl.CULL_FACE) // double-sided
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  gl.depthMask(true)
  gl.disable(gl.BLEND)
  gl.clearColor(0, 0, 0, 0)
  gl.clearDepth(1)
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  if (g.index) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.index)
    gl.drawElements(gl.TRIANGLES, g.mesh.count, g.mesh.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0)
  } else gl.drawArrays(gl.TRIANGLES, 0, g.mesh.count)
}

/** Binds the default framebuffer (multisampled canvas) at w × h. */
function onCanvas(r: Renderer, w: number, h: number) {
  r.gl.bindFramebuffer(r.gl.FRAMEBUFFER, null)
  if (r.canvas.width !== w) r.canvas.width = w
  if (r.canvas.height !== h) r.canvas.height = h
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

/**
 * Renders the shape at width × height and returns it on a canvas. `pad` adds that many pixels
 * of the camera picture beyond each edge (the picture plane goes on there), for a blur that
 * reads past the canvas edges. Pictures larger than
 * the GPU's single-pass limit are drawn in tiles: each tile moves the viewport of the one
 * whole-picture projection, so it holds exactly the pixels of a single pass (beyond the
 * largest viewport, each tile gets its own window of the picture instead).
 */
export function renderShader(
  colors: string[],
  p: ShaderParams,
  width: number,
  height: number,
  aspect = width / height,
  pad = { x: 0, y: 0 },
): HTMLCanvasElement {
  const r = getRenderer()
  const out = document.createElement("canvas")
  const W = (out.width = width + 2 * pad.x)
  const H = (out.height = height + 2 * pad.y)
  const ctx = out.getContext("2d")!
  // the tile (x, y, w, h) of the output, as a window of the picture
  const view = (x: number, y: number, w: number, h: number): View => ({
    aspect,
    x: (x - pad.x) / width,
    y: (y - pad.y) / height,
    sx: w / width,
    sy: h / height,
    w,
    h,
  })
  const whole = W <= r.dims[0] && H <= r.dims[1]
  const tile = (x: number, y: number, w: number, h: number) =>
    whole ? draw(r, colors, p, view(0, 0, W, H), { x: -x, y: -(H - y - h) }) : draw(r, colors, p, view(x, y, w, h))
  for (let y = 0; y < H; y += r.max)
    for (let x = 0; x < W; x += r.max) {
      const w = Math.min(r.max, W - x)
      const h = Math.min(r.max, H - y)
      onCanvas(r, w, h)
      tile(x, y, w, h)
      ctx.drawImage(r.canvas, 0, 0, w, h, x, y, w, h)
    }
  return out
}

const cache = new Map<string, string>()

/** PNG data URL of the shader at width × height (plus `pad`, see renderShader), cached. */
export function shaderDataURL(colors: string[], p: ShaderParams, width: number, height: number, aspect = width / height, pad = { x: 0, y: 0 }): string {
  const key = JSON.stringify([colors.slice(0, SHADER_MAX_COLORS).map((c) => c.slice(0, 7)), p, width, height, aspect, pad])
  const hit = cache.get(key)
  if (hit) return hit
  const url = renderShader(colors, p, width, height, aspect, pad).toDataURL("image/png")
  cache.set(key, url)
  if (cache.size > 8) cache.delete(cache.keys().next().value!)
  return url
}

