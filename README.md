# Mesh Gradient Generator

A free, open-source mesh gradient generator: create liquid, warped mesh gradients with noise, right in the browser.
**No login. No watermark. No limits.**

**Live:** https://katastronaut.github.io/mesh-gradient-generator/

## Features

- **Colors**
  - Custom palette of 2 to 8 colors, each with its own picker (saturation, hue, alpha, HEX/RGBA, eyedropper, tints and shades)
  - **Randomize colors** and **Choose Palette** (20 presets)
  - **Adjust color position**: drag every color point on the canvas, even outside the canvas edges
  - Round shuffle button under the canvas for new positions
- **Gradient style** toolbar at the bottom of the canvas: **Mesh**, **Flow** or **Shader**
- **Shader style**: a 3D noise shape – **Plane**, **Sphere** or **Water** – drawn in plain WebGL and rendered as a still
  - 3 to 6 colors: the last one shows where the waves rise (plane, water) or towards the centre (sphere); the others blend across the shape
  - 9 shader presets (Halo, Pensive, Mint, Nighty night, Viola, Universe, Sunset, Mandarin, Cotton candy)
  - Settings: Movements, Strength, Density, Light, Spiral (sphere), camera Orbit/Tilt/Distance (Zoom for the sphere), Position and Rotation
  - Random picks a new frame
  - Effects and grain apply on top of the shader; the canvas stays transparent where the shape does not reach
- **Effects**: blur, contrast, brightness, hue, reset
- **Grain**: noise overlay with intensity (opacity) and size, reset
- **Canvas size**: social-media size presets (Facebook, Instagram, YouTube, X, LinkedIn, wallpapers), width/height with aspect lock, scale 0.5x/1x/2x, 15 ratios, landscape/portrait orientation
- **Export** from the panel as PNG, JPG, SVG or CSS at any size, **no watermark and no login**
- Figma-style properties panel (Canvas · Layout · Fill · Shader · Effects · Grain · Export): drag a field label to scrub its value, arrow keys step (Shift ×10)
- **Random** button under the canvas shuffles the color positions
- Zoom with **⌘ / ⇧ + scroll wheel** (or pinch), or from the zoom menu at the top of the panel
- Undo/redo, light/dark/system theme, share link in the URL

## Tech

- [React 19](https://react.dev) + TypeScript + [Vite](https://vite.dev)
- [shadcn/ui](https://ui.shadcn.com) (Radix, Nova style) + [Tailwind CSS 4](https://tailwindcss.com)
- Rendering: a single SVG (organic blobs + Gaussian blur + color filters + grain) is used for the preview and for every export, so the download is identical to what you see. The Shader style is drawn with WebGL (`src/lib/shader*.ts`) at the export size and placed in the same SVG; without effects, PNG/JPG exports are the WebGL output itself

## Development

```bash
npm install
npm run dev
```

Production build: `npm run build` (output in `dist/`). Every push to `main` deploys automatically to GitHub Pages via GitHub Actions.

## License

MIT
