# Mesh Gradient Generator

A free, open-source mesh gradient generator: create liquid, warped mesh gradients with noise, right in the browser.
**No login. No watermark. No limits.**

**Live:** https://katastronaut.github.io/mesh-gradient-generator/

## Features

- **Interactive canvas** – drag color points, double-click to add new ones (up to 12), Del to remove
- **16 premade palettes** plus a generator for harmonious random palettes
- **Generate new** (space bar) – random palette, positions and effects with one click
- **Effects** – blur/softness, liquid warp (strength + frequency), seed, noise/grain
- **Animation** – gently flowing gradient with adjustable speed
- **Aspect ratios** – 16:9, 4:3, 3:2, 1:1, 4:5, 9:16, 21:9
- **Export**
  - PNG, JPG, WebP up to 5K (5120px), with no watermark
  - SVG (scalable, native gradients and filters)
  - CSS (`radial-gradient` layers, ready to copy)
  - Video (8s WebM of the animation)
- **Save without an account** – gradients are kept in the browser's localStorage
- **Share links** – the full state lives in the URL
- **Undo/redo** (⌘Z / ⇧⌘Z), light and dark mode

## Tech

- [React 19](https://react.dev) + TypeScript + [Vite](https://vite.dev)
- [shadcn/ui](https://ui.shadcn.com) (Radix, Nova style) + [Tailwind CSS 4](https://tailwindcss.com)
- Rendering with a WebGL2 shader: colors are blended in OKLab, warped with simplex-noise domain warping, plus film grain

## Development

```bash
npm install
npm run dev
```

Production build: `npm run build` (output in `dist/`). Every push to `main` deploys automatically to GitHub Pages via GitHub Actions.

## License

MIT
