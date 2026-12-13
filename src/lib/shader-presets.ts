import type { ShaderParams } from "./shader"

export type ShaderPreset = { name: string; colors: [string, string, string]; params: ShaderParams }

type Values = Omit<ShaderParams, "fov">

const preset = (name: string, colors: [string, string, string], v: Values): ShaderPreset => ({ name, colors, params: { ...v, fov: 45 } })

/** Ready-made looks: colours, shape, light and camera together (the effects are left as they are). */
export const SHADER_PRESETS: ShaderPreset[] = [
  preset("Halo", ["#ff5005", "#dbba95", "#d0bce1"], {
    shape: "plane", time: 0, speed: 0.4, strength: 4, density: 1.3, frequency: 5.5, amplitude: 1,
    brightness: 1.2,
    positionX: -1.4, positionY: 0, positionZ: 0, rotationX: 0, rotationY: 10, rotationZ: 50,
    azimuth: 180, polar: 90, distance: 3.6, zoom: 1,
  }),
  preset("Pensive", ["#809bd6", "#910aff", "#af38ff"], {
    shape: "sphere", time: 0, speed: 0.3, strength: 0.4, density: 0.8, frequency: 5.5, amplitude: 7,
    brightness: 1.5,
    positionX: 0, positionY: 0, positionZ: 0, rotationX: 0, rotationY: 0, rotationZ: 140,
    azimuth: 250, polar: 140, distance: 1.5, zoom: 3.125,
  }),
  preset("Mint", ["#94ffd1", "#6bf5ff", "#ffffff"], {
    shape: "water", time: 0, speed: 0.2, strength: 3.4, density: 1.2, frequency: 0, amplitude: 0,
    brightness: 1.2,
    positionX: 0, positionY: 0.9, positionZ: -0.3, rotationX: 45, rotationY: 0, rotationZ: 0,
    azimuth: 170, polar: 70, distance: 4.4, zoom: 1,
  }),
  preset("Nighty night", ["#606080", "#8d7dca", "#212121"], {
    shape: "water", time: 8, speed: 0.3, strength: 1.5, density: 1.5, frequency: 0, amplitude: 0,
    brightness: 1,
    positionX: 0, positionY: 0, positionZ: 0, rotationX: 50, rotationY: 0, rotationZ: -60,
    azimuth: 180, polar: 80, distance: 2.8, zoom: 9.1,
  }),
  preset("Viola", ["#ffffff", "#ffbb00", "#0700ff"], {
    shape: "sphere", time: 0, speed: 0.1, strength: 1, density: 1.1, frequency: 5.5, amplitude: 1.4,
    brightness: 1.1,
    positionX: 0, positionY: 0, positionZ: 0, rotationX: 0, rotationY: 0, rotationZ: 0,
    azimuth: 0, polar: 140, distance: 7.1, zoom: 4.325,
  }),
  preset("Universe", ["#5606ff", "#fe8989", "#000000"], {
    shape: "water", time: 0.2, speed: 0.1, strength: 2.4, density: 1.1, frequency: 5.5, amplitude: 0,
    brightness: 1.1,
    positionX: -0.5, positionY: 0.1, positionZ: 0, rotationX: 0, rotationY: 0, rotationZ: 235,
    azimuth: 180, polar: 115, distance: 3.9, zoom: 1,
  }),
  preset("Sunset", ["#ff7a33", "#33a0ff", "#ffc53d"], {
    shape: "sphere", time: 0, speed: 0.1, strength: 0.4, density: 1.1, frequency: 5.5, amplitude: 1.4,
    brightness: 1.5,
    positionX: 0, positionY: -0.15, positionZ: 0, rotationX: 0, rotationY: 0, rotationZ: 0,
    azimuth: 60, polar: 90, distance: 7.1, zoom: 3.825,
  }),
  preset("Mandarin", ["#ff6a1a", "#c73c00", "#fd4912"], {
    shape: "water", time: 0.2, speed: 0.2, strength: 3, density: 1.8, frequency: 5.5, amplitude: 0,
    brightness: 1.2,
    positionX: 0, positionY: -2.1, positionZ: 0, rotationX: 0, rotationY: 0, rotationZ: 225,
    azimuth: 180, polar: 95, distance: 2.4, zoom: 1,
  }),
  preset("Cotton candy", ["#ebedff", "#f3f2f8", "#dbf8ff"], {
    shape: "water", time: 0.2, speed: 0.3, strength: 3, density: 1, frequency: 5.5, amplitude: 0,
    brightness: 1.2,
    positionX: 0, positionY: 1.8, positionZ: 0, rotationX: 0, rotationY: 0, rotationZ: -90,
    azimuth: 180, polar: 120, distance: 2.9, zoom: 1,
  }),
]
