# Sketchboard

An open-source, hand-drawn style virtual whiteboard. Sketch diagrams, wireframes and ideas right in your browser — no account, no backend. Your drawing is saved locally in your browser.

Inspired by [Excalidraw](https://excalidraw.com) and built from scratch with React, TypeScript, Vite and [Rough.js](https://roughjs.com). Not affiliated with Excalidraw.

## Features

- **Tools:** rectangle, diamond, ellipse, arrow, line, freehand draw, text, eraser, hand (pan)
- **Styling:** stroke & background colors (plus custom picker), hachure / cross-hatch / solid fills, stroke width, solid / dashed / dotted strokes, sloppiness, font size, opacity
- **Editing:** select, marquee multi-select, move, resize from 8 handles (Shift keeps proportions), Alt+drag to duplicate, layer ordering, copy / cut / paste, undo / redo
- **Canvas:** infinite pan & zoom (scroll, Ctrl/⌘ + scroll, Space + drag), optional grid, zoom-to-fit
- **Files:** autosave to localStorage, save/open `.sketchboard.json`, export PNG (whole scene or selection)
- **Dark mode** and keyboard shortcuts for everything (press `?` in the app)

## Getting started

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

Build for production:

```bash
npm run build
npm run preview
```

## Project structure

| File | What it does |
| --- | --- |
| `src/App.tsx` | App state, pointer/keyboard interactions, history, UI shell |
| `src/renderer.ts` | Canvas rendering with Rough.js, selection overlay, PNG export |
| `src/geometry.ts` | Coordinates, bounds, hit testing, resize math |
| `src/PropertiesPanel.tsx` | Style panel for the active tool / selection |
| `src/HelpDialog.tsx` | Keyboard shortcut reference |
| `src/types.ts` | Element and style types |

## Contributing

Issues and pull requests are welcome. Ideas for what to build next: elbow/curved arrows with bindings, images, live collaboration, SVG export, shape libraries.

## License

[MIT](LICENSE)
