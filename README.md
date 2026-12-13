# Mesh Gradient Generator

A free, open-source mesh gradient generator: create liquid, warped mesh gradients with noise, right in the browser.
**No login. No watermark. No limits.**

**Live:** https://katastronaut.github.io/mesh-gradient-generator/

## Features

Built to match the workflow of the MagicPattern mesh gradient tool, minus the login wall and the watermark.

- **Generate New**: one click for a new palette and composition
- **Colors**
  - Custom palette of 2 to 8 colors, each with its own picker (saturation, hue, alpha, HEX/RGBA, eyedropper, tints and shades)
  - **Randomize colors** and **Choose Palette** (20 presets)
  - **Adjust color position**: drag every color point on the canvas, even outside the canvas edges
  - Round shuffle button under the canvas for new positions
- **Render styles**: *Flow* (curved shapes, crisp folds and wide glows), *Mesh* (angular shapes, one shared blur) and *Shader*: a 3D sheet rendered with WebGL, bent by noise and colored from the first three colors by position and depth, so it runs into vivid reds, golds and cyans; the sheet always fills the canvas. Controls: **Strength**, **Density**, **Time** (Random picks a new one), **Light**, object **Position** and **Rotation**, and a **Camera** with distance, zoom, azimuth and polar angle. Static, not animated.
- **Filters**: grain (type *Noise Image* or *SVG Filter*), blur, contrast, brightness, hue (with 0/15/30/45/60/90° shortcuts), reset
- **Canvas size**: social-media size presets (Facebook, Instagram, YouTube, X, LinkedIn, wallpapers), width/height with aspect lock, scale 0.5x/1x/2x, 15 ratios, vertical/horizontal orientation
- **Export** as PNG, JPG or SVG at any size, **no watermark and no login**
- Figma-style properties panel (Design · Canvas · Layout · Fill · Effects · Export): drag a field label to scrub its value, arrow keys step (Shift ×10)
- **Random** button under the canvas shuffles the color positions
- The canvas opens at 100 % zoom; zoom with **⌘ / ⇧ + scroll wheel** (or pinch), or from the zoom menu in the panel
- Undo/redo, light/dark theme, autosave in the browser, share link in the URL

## Tech

- [React 19](https://react.dev) + TypeScript + [Vite](https://vite.dev)
- [shadcn/ui](https://ui.shadcn.com) (Radix, Nova style) + [Tailwind CSS 4](https://tailwindcss.com)
- Rendering: a single SVG (organic blobs + Gaussian blur + color filters + grain) is used for the preview and for every export, so the download is identical to what you see. The Shader style renders its sheet with a small WebGL renderer written for this project and embeds it in that same SVG as an image

## Development

```bash
npm install
npm run dev
```

Production build: `npm run build` (output in `dist/`). Every push to `main` deploys automatically to GitHub Pages via GitHub Actions.

## License

MIT
