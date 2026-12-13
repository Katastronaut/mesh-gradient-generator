/**
 * Meshes of the three shader shapes: computed in float64, stored as float32, in a fixed vertex
 * order, so every vertex lands on the same float32 value on every run.
 */

export type Mesh = {
  positions: Float32Array
  /** only the sphere needs them; the plane's normal is (0, 0, 1) everywhere */
  normals?: Float32Array
  uvs?: Float32Array
  /** triangle list; without indices the vertices are drawn in order */
  indices?: Uint16Array | Uint32Array
  count: number
}

/** A 10 × 10 grid of `cols` × `rows` cells in the xy-plane (three's PlaneGeometry). */
export function grid(cols: number, rows: number): Mesh {
  const size = 10
  const half = size / 2
  const cw = size / cols
  const ch = size / rows
  const pos: number[] = []
  for (let iy = 0; iy <= rows; iy++) {
    const y = iy * ch - half
    for (let ix = 0; ix <= cols; ix++) pos.push(ix * cw - half, -y, 0)
  }
  const stride = cols + 1
  const idx: number[] = []
  for (let iy = 0; iy < rows; iy++)
    for (let ix = 0; ix < cols; ix++) {
      const a = ix + stride * iy
      const b = ix + stride * (iy + 1)
      const c = ix + 1 + stride * (iy + 1)
      const d = ix + 1 + stride * iy
      idx.push(a, b, d, b, c, d)
    }
  const positions = new Float32Array(pos)
  const indices = positions.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)
  return { positions, indices, count: idx.length }
}

type V3 = [number, number, number]

/** a + (b − a) · k, per component */
const lerp = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
const scale = (v: V3, k: number): V3 => [v[0] * k, v[1] * k, v[2] * k]
/** v / |v| (as v · (1 / |v|)), v itself if |v| = 0 */
const unit = (v: V3): V3 => scale(v, 1 / (Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1))
const azimuth = (v: V3) => Math.atan2(v[2], -v[0])
const inclination = (v: V3) => Math.atan2(-v[1], Math.sqrt(v[0] * v[0] + v[2] * v[2]))

/**
 * Unit sphere: an icosahedron whose 20 faces are each cut into `detail + 1` rows of triangles,
 * every vertex pushed out to radius 1 (three's IcosahedronGeometry(1, detail)). Not indexed:
 * three vertices per triangle. Normals are the normalised positions; uvs are longitude /
 * latitude with the seam fixed per triangle.
 */
export function icosphere(detail: number): Mesh {
  const t = (1 + Math.sqrt(5)) / 2
  // prettier-ignore
  const corners = [-1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, 0, 0, -1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, t, 0, -1, t, 0, 1, -t, 0, -1, -t, 0, 1]
  // prettier-ignore
  const faces = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
    3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1]
  const corner = (i: number): V3 => [corners[i * 3], corners[i * 3 + 1], corners[i * 3 + 2]]

  const verts: number[] = []
  const put = (v: V3) => verts.push(v[0], v[1], v[2])
  const cols = detail + 1
  for (let f = 0; f < faces.length; f += 3) {
    const a = corner(faces[f])
    const b = corner(faces[f + 1])
    const c = corner(faces[f + 2])
    // rows of points from edge a–b towards corner c
    const v: V3[][] = []
    for (let i = 0; i <= cols; i++) {
      v[i] = []
      const aj = lerp(a, c, i / cols)
      const bj = lerp(b, c, i / cols)
      const rows = cols - i
      for (let j = 0; j <= rows; j++) v[i][j] = j === 0 && i === cols ? aj : lerp(aj, bj, j / rows)
    }
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < 2 * (cols - i) - 1; j++) {
        const k = Math.floor(j / 2)
        if (j % 2 === 0) {
          put(v[i][k + 1])
          put(v[i + 1][k])
          put(v[i][k])
        } else {
          put(v[i][k + 1])
          put(v[i + 1][k + 1])
          put(v[i + 1][k])
        }
      }
  }
  // onto the unit sphere (radius 1)
  for (let i = 0; i < verts.length; i += 3) {
    const u = unit([verts[i], verts[i + 1], verts[i + 2]])
    verts[i] = u[0]
    verts[i + 1] = u[1]
    verts[i + 2] = u[2]
  }
  // longitude / latitude
  const uv: number[] = []
  const at = (i: number): V3 => [verts[i], verts[i + 1], verts[i + 2]]
  for (let i = 0; i < verts.length; i += 3) {
    const p = at(i)
    uv.push(azimuth(p) / 2 / Math.PI + 0.5, 1 - (inclination(p) / Math.PI + 0.5))
  }
  // per triangle: u = 1 on the far side of the seam becomes 0; the poles take the triangle's longitude
  for (let i = 0, j = 0; i < verts.length; i += 9, j += 6) {
    const tri = [at(i), at(i + 3), at(i + 6)]
    const before = [uv[j], uv[j + 2], uv[j + 4]]
    const centroid = scale([tri[0][0] + tri[1][0] + tri[2][0], tri[0][1] + tri[1][1] + tri[2][1], tri[0][2] + tri[1][2] + tri[2][2]], 1 / 3)
    const azi = azimuth(centroid)
    for (let k = 0; k < 3; k++) {
      if (azi < 0 && before[k] === 1) uv[j + 2 * k] = before[k] - 1
      if (tri[k][0] === 0 && tri[k][2] === 0) uv[j + 2 * k] = azi / 2 / Math.PI + 0.5
    }
  }
  // triangles across the seam: their small u go round once more
  for (let i = 0; i < uv.length; i += 6) {
    const x = [uv[i], uv[i + 2], uv[i + 4]]
    if (Math.max(...x) > 0.9 && Math.min(...x) < 0.1) for (let k = 0; k < 3; k++) if (x[k] < 0.2) uv[i + 2 * k] += 1
  }

  const positions = new Float32Array(verts)
  // normals: the stored (float32) positions, normalised once more
  const normals = new Float32Array(verts)
  for (let i = 0; i < normals.length; i += 3) {
    const n = unit([normals[i], normals[i + 1], normals[i + 2]])
    normals[i] = n[0]
    normals[i + 1] = n[1]
    normals[i + 2] = n[2]
  }
  return { positions, normals, uvs: new Float32Array(uv), count: positions.length / 3 }
}
