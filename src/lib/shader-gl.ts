/** Small WebGL helpers for the shader renderer. */

export type GL = WebGLRenderingContext | WebGL2RenderingContext

export const isGL2 = (gl: GL): gl is WebGL2RenderingContext => typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext

const PRECISION = "precision highp float;\nprecision highp int;\n"

/**
 * WebGL2 gets a GLSL ES 3.00 header: `attribute`/`varying`/`gl_FragColor` mapped to their
 * 3.00 forms, high precision by default. WebGL1 is the fallback for browsers without WebGL2.
 */
function header(gl: GL, type: number) {
  if (!isGL2(gl)) return PRECISION
  return type === gl.VERTEX_SHADER
    ? `#version 300 es\n#define attribute in\n#define varying out\n${PRECISION}`
    : `#version 300 es\n#define varying in\nlayout(location = 0) out highp vec4 pc_fragColor;\n#define gl_FragColor pc_fragColor\n${PRECISION}`
}

function compile(gl: GL, type: number, src: string) {
  const s = gl.createShader(type)!
  gl.shaderSource(s, header(gl, type) + src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "Shader compile failed")
  return s
}

/** Compiles and links a program; `attributes` get locations 0, 1, 2, … in order. */
export function program(gl: GL, vertex: string, fragment: string, attributes: string[]): WebGLProgram {
  const p = gl.createProgram()!
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vertex))
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fragment))
  attributes.forEach((name, i) => gl.bindAttribLocation(p, i, name))
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "Shader link failed")
  return p
}

/** Uploads `data` as a static vertex buffer and points attribute `index` at it. */
export function attribute(gl: GL, index: number, buffer: WebGLBuffer, size: number) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.enableVertexAttribArray(index)
  gl.vertexAttribPointer(index, size, gl.FLOAT, false, 0, 0)
}

export function buffer(gl: GL, data: Float32Array) {
  const b = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, b)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  return b
}
