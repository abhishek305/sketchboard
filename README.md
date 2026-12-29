# Sketchboard

An open-source, hand-drawn style virtual whiteboard. Sketch diagrams, wireframes and ideas right in your browser — no account, no backend. Your drawing is saved locally in your browser.

## Features

- **Tools:** rectangle, diamond, ellipse, arrow, line, freehand draw, text, sticky note, eraser, hand (pan)
- **Sticky notes:** press `N` and click to drop a note, or drag to size it. Pick from six note colours, and the text shrinks to fit as you type. `Alt + A` arranges a selection of notes (or anything else) into a tidy grid
- **Styling:** stroke & background colors (plus custom picker), hachure / cross-hatch / solid fills, stroke width, solid / dashed / dotted strokes, sloppiness, font (hand-drawn, normal or code), font size, opacity
- **Sketch or polished, same file:** the *Architect* sloppiness draws crisp single lines, and one command (`Ctrl/⌘ + K` → "clean style") switches the whole board, or just the selection, to clean lines, solid fills and a normal font. Switch back to hand-drawn just as easily
- **Command palette:** `Ctrl/⌘ + K` opens a searchable list of every action with its shortcut, with fuzzy matching (type `expsvg` for Export SVG). It also finds text on the canvas; `Ctrl/⌘ + F` searches text only and jumps to the match
- **Connected diagrams:** arrows and lines attach to shapes and follow them when you move or resize; drag an arrow's end onto a shape to attach it
- **Flowcharts in seconds:** select a shape and click a **+** on any side (or press `Ctrl/⌘` + arrow key) to add a connected copy with an arrow and start typing its label; `Alt` + arrow keys jump between connected shapes
- **Elbow and curved arrows:** switch any arrow or line to right-angled routing or a smooth curve in the style panel. Drag a curved arrow's middle handle to bend it; the bend keeps its shape when attached shapes move. Quick-add connectors are elbow by default
- **Labels in shapes:** double-click a rectangle, diamond or ellipse (or press Enter) to type a centred label that wraps, and the shape grows to fit
- **Grouping & alignment:** `Ctrl/⌘ + G` groups a selection so it moves, resizes and copies as one (`Ctrl/⌘ + Shift + G` ungroups); align left, centre, right, top, middle or bottom and distribute evenly from the style panel or the keyboard
- **Snapping & smart guides:** shapes snap to the edges and centres of nearby shapes while you move, resize or draw them, with orange guides showing what lines up; arrow and line ends snap too. With the grid on, things also snap to the grid. Hold `Ctrl/⌘` to place freely, or toggle snapping with `Alt + S`
- **Editing:** select, marquee multi-select, move, resize from 8 handles (Shift keeps proportions), Alt+drag to duplicate, layer ordering, copy / cut / paste, undo / redo
- **Canvas:** infinite pan & zoom (scroll, Ctrl/⌘ + scroll, Space + drag), zoom-to-fit, an optional minimap (`Alt + M`) that shows the whole board and jumps the view wherever you click or drag, and a choice of paper: plain, square grid, dot grid or lined (**Menu → Paper**, toggle with `Ctrl/⌘ + '`)
- **Keyboard and screen-reader friendly:** `Tab` / `Shift + Tab` on the canvas steps through elements in reading order (an attached arrow comes right after the shape it starts from), and each one is announced, e.g. *Arrow from “Start” to “End”, 2 of 3*. Every button has an accessible name, focus rings show where you are, notifications are read out, and animations respect reduced-motion settings
- **Files:** autosave to localStorage, save/open `.sketchboard.json`, export PNG or SVG (whole scene or selection, optionally with a transparent background), and copy as PNG straight to the clipboard (`Shift + Alt + C`) for pasting into docs and slides. Opened files and pasted data are validated, and anything unreadable is skipped rather than breaking the board
- **Dark mode** and keyboard shortcuts for everything (press `?` in the app)

## Using Sketchboard

1. **Pick a tool** from the top toolbar, or press its key (`R` rectangle, `D` diamond, `O` ellipse, `A` arrow, `L` line, `P` draw, `T` text, `N` sticky note, `E` eraser, `V` select, `H` hand).
2. **Click and drag** on the canvas to draw. Hold `Shift` for squares, circles and 15° angle snapping.
3. **Style it** in the left panel: colours, fill, stroke width/style, sloppiness, font, font size and opacity. Changes apply to the selection and become the default for new shapes.
4. **Select and edit** with `V`: click a shape, drag a box to select several, drag to move, pull the handles to resize, `Alt` + drag to duplicate. Double-click text to edit it, or double-click a shape to give it a label.
5. **Connect shapes**: draw an arrow (`A`) from one shape to another. Both ends attach and stay attached when you move things around. Select an arrow and drag either end to re-attach it. To build a flowchart fast, select a shape and click a **+** next to it (or press `Ctrl/⌘` + an arrow key): you get a connected shape, ready for its label.
6. **Tidy up**: select a few things and press `Ctrl/⌘` + `G` to group them. With two or more selected, use the **Align** buttons in the left panel (or `Ctrl/⌘` + `Shift` + an arrow key) to line them up, and with three or more, distribute them evenly (`Alt` + `H` / `Alt` + `V`). `Alt` + `A` lays the selection out in a neat grid, which is handy after a brainstorm with sticky notes.
7. **Line things up**: while you drag, shapes snap to the edges and centres of their neighbours and orange guides appear. Hold `Ctrl/⌘` to drop something exactly where the pointer is, or press `Alt` + `S` (or **Menu → Turn off snapping**) to switch it off. Pick a paper with a grid (**Menu → Paper**: grid, dots or lined) to snap to it as well.
8. **Move around**: scroll to pan, `Ctrl/⌘` + scroll to zoom, `Space` + drag to pan, `Shift` + `1` to fit everything on screen. On a big board, press `Alt` + `M` for a minimap and click or drag in it to jump around.
9. **Keep your work**: everything autosaves in your browser. Use **Menu → Save to file** to download a `.sketchboard.json` you can reopen later with **Menu → Open**, or **Export PNG** / **Export SVG** for an image. **Copy as PNG** (`Shift` + `Alt` + `C`) puts the selection, or the whole drawing, on the clipboard.

Can't remember where something is? Press `Ctrl/⌘` + `K` and type what you want, or `Ctrl/⌘` + `F` to find text on the board. Press `?` in the app for the full shortcut list.

**Keyboard only?** Press `Tab` to focus the canvas, then `Tab` / `Shift` + `Tab` to step through elements, arrow keys to move the selection, `Enter` to edit its text and `Delete` to remove it. Tabbing past the last element moves on to the rest of the page.

> Drawings are stored in your browser's local storage. Clearing site data or switching browsers/devices will not carry them over, so save to a file for anything important.

## Running locally

Requirements: Node.js 20+ and npm.

```bash
git clone https://github.com/abhishek305/sketchboard.git
cd sketchboard
npm install
npm run dev        # http://localhost:5173
```

Other scripts:

```bash
npm run build      # type-check and build to dist/
npm run preview    # serve the production build
npm run lint       # lint with oxlint
```

## Deploying

Sketchboard is a static site, so any static host works. On Vercel, import the repo and keep the defaults (framework **Vite**, build `npm run build`, output `dist`).

## Project structure

| File | What it does |
| --- | --- |
| `src/App.tsx` | App state, pointer/keyboard interactions, history, UI shell |
| `src/renderer.ts` | Canvas rendering with Rough.js, selection overlay, PNG export |
| `src/svgExport.ts` | SVG export |
| `src/geometry.ts` | Coordinates, bounds, hit testing, resize math |
| `src/PropertiesPanel.tsx` | Style panel for the active tool / selection |
| `src/HelpDialog.tsx` | Keyboard shortcut reference |
| `src/CommandPalette.tsx` | Command palette and find-on-canvas |
| `src/groups.ts` | Grouping, alignment and distribution |
| `src/snapping.ts` | Object and grid snapping, smart guides |
| `src/Minimap.tsx` | Overview of the whole board for navigation |
| `src/a11y.ts` | Keyboard navigation order and screen-reader descriptions |
| `src/sanitize.ts` | Validation and migration of loaded, opened and pasted scenes |
| `src/types.ts` | Element and style types |

## Contributing

Contributions of all sizes are welcome: bug reports, docs fixes, new tools, performance work. Read [CONTRIBUTING.md](CONTRIBUTING.md) to get set up, then pick an issue labelled `good first issue` or open one to discuss your idea.

**Roadmap:** see [MAINTENANCE.md](MAINTENANCE.md). Up next: mind map mode, tables from pasted data, a wireframe kit, templates and text-to-diagram, so sketching and structured diagrams live in one app.

## License

[MIT](LICENSE)
