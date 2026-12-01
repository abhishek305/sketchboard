# Sketchboard maintenance log

This file is the maintainer's memory between runs: vision, roadmap, what shipped, known issues.
The weekly maintainer routine reads it first and adds a dated entry at the bottom.

## Vision

One free, open-source place for both **freeform sketching** and **structured diagramming**, so people don't have to switch between a hand-drawn whiteboard and a tool for flowcharts, mind maps and wireframes.

Constraints: runs entirely in the browser, free to host (Vercel Hobby), no paid APIs or secrets, old drawings always keep loading.

## Roadmap

Ranked by user value against effort. Build from the top unless a bug or security fix comes first.

### Tier 1: foundations everything else needs

1. ~~**Arrows that bind to shapes.**~~ Shipped 2026-11-29. Arrow ends attach to a shape's edge and follow it when the shape moves or resizes. Flowcharts and mind maps both depend on this.
2. ~~**Text inside shapes.**~~ Shipped 2026-11-29. Double-click a rectangle, diamond or ellipse to type a centred label that wraps and moves with the shape.
3. **Elbow and curved arrows.** Elbow shipped 2026-11-29; curved still to do. Right-angle routing, as in a tidy flowchart, plus smooth curves, with draggable midpoints.
4. ~~**Grouping, alignment and distribution.**~~ Shipped 2026-12-01. Ctrl+G to group; align left, centre or right and distribute evenly from the properties panel.
5. **Snapping and smart guides** to other shapes' edges and centres, plus snap-to-grid. Excalidraw is now extending its snapping to lines and arrows, so include connector end points from the start. **Next up.**
6. **A "clean" style toggle** that switches between hand-drawn and crisp shapes, per element or for the whole board. This makes the same file work as a sketch or as a polished diagram.

### Tier 2: Whimsical-style structured modes

7. ~~**Flowchart quick-add.**~~ Shipped 2026-11-29 (+ buttons, Ctrl/⌘ + arrows, Alt + arrows to navigate). Hover over a selected shape to show + handles on each side. Clicking one creates a connected copy in that direction with the arrow already bound. Tab adds a sibling, and arrow keys move between connected nodes. This is the core of Whimsical's flowchart speed.
8. **Mind map mode.** Keyboard-first: Enter adds a sibling, Tab adds a child, branches lay themselves out automatically and get coloured per branch, and nodes can collapse and expand. Mind maps are stored as normal elements plus parent links, so they stay editable on the free canvas.
9. **Wireframe kit.** A component library of buttons, inputs, checkboxes, toggles, dropdowns, cards, navbars, browser and phone frames, avatars, image placeholders, tables and icons, in a sketchy low-fidelity look. Drag them onto the canvas.
10. **Sticky notes.** Coloured, auto-sizing text notes for brainstorming, with a quick way to grid-arrange a selection. Excalidraw+ shipped these in September 2026 (shortcut N, own palette, auto-fit text), so they're now expected. Promote to the next run.
11. **Frames and boards.** Named frames to organise sections, export a frame on its own, and present frames as slides.
12. **Templates gallery.** Ready-made user flow, sprint retro, system architecture, wireframe page and mind map templates. These are just bundled `.sketchboard.json` files.
13. **Text to diagram, free and offline.** tldraw shipped Mermaid-to-shapes in April 2026. Paste Mermaid, or a simple indented outline, and get an editable flowchart, sequence diagram or mind map, parsed in the browser. It covers most of what "AI flowcharts" do with no API cost.
14. **Optional AI generation.** Off by default. A user can supply their own API key, stored only in their browser, to generate diagrams from a prompt. The project never pays for it and never sends keys anywhere else.

### Tier 3: polish and reach

15. Images: paste, drop and upload, stored as data URLs or in IndexedDB.
16. Export to SVG, copy as PNG to the clipboard, and export with a transparent background. Low effort (Rough.js has an SVG renderer), high value for docs and slides. Good filler for a run.
17. Shareable read-only links with client-side encryption (key in the URL fragment), with the blob stored on a free tier.
18. Element and canvas locking, a minimap, presentation mode, laser pointer. Excalidraw+ invested heavily in presentations in Aug–Oct 2026 (spotlight, animation, presenter notes), so frames-as-slides (item 11) plus a laser pointer is the free answer.
19. Touch and pen: pinch-zoom, palm rejection, pressure-sensitive freedraw.
20. Accessibility: keyboard navigation across elements, screen-reader labels, high-contrast theme.
21. Performance: spatial index for hit testing, and a cached bitmap for static elements so big scenes stay fast.
22. Localisation (i18n) and a PWA so it works offline and can be installed.

### Later (needs a free-tier backend; decide before building)

- Per-user cloud sync and a "My boards" page (Supabase free tier with Row Level Security).
- Real-time collaboration with live cursors (Yjs plus a free relay).
- Comments on elements.

## Known issues

- Freedraw strokes are smoothed but have no pressure or tapering yet.
- Lines and arrows have only two points; multi-point editing isn't built yet.
- No way to edit a single member of a group in place yet (Excalidraw uses double-click to enter a group). Ungroup, edit, regroup for now. Double-clicking a grouped shape still edits its label.
- Lint has two pre-existing `react(refs)` warnings in `App.tsx` (refs read during render for `viewportRef`/`latest`). They're harmless but worth refactoring.
- Major upgrades pending: none (npm 12 is available for the CLI only and doesn't affect the project).

## Log

### 2026-11-29: initial release

- Shipped: rectangle, diamond, ellipse, arrow, line, freedraw, text and eraser tools; a style panel; select, move, resize and layering; undo and redo; pan and zoom; dark mode; grid; local autosave; JSON save and open; PNG export; help dialog.
- Deployed to Vercel at https://sketchboard-eight.vercel.app.
- Research: Whimsical's strengths are speed of structured diagrams (flowchart quick-add, keyboard mind maps), a wireframe component kit, templates, and AI generation from text. Excalidraw users value simplicity and that it's free. Plan: get the Tier 1 foundations in, then Whimsical-style modes on the same canvas.
- Next: Tier 1 items 1 and 2 (bound arrows, text inside shapes).

### 2026-11-29: bound arrows and shape labels

- Shipped: arrows and lines attach to rectangles, diamonds, ellipses and text. Ends route to the outline, aimed at the other shape's centre, and follow moves, resizes and label growth. Selected arrows show end-point handles that can be dragged to re-attach or detach. Moving an arrow on its own detaches it. Copies keep their attachments only when the target shape is copied too, and deleting a shape leaves its arrows free.
- Shipped: centred, wrapping labels inside rectangles, diamonds and ellipses (double-click or Enter). The shape grows to fit and font size applies.
- Data: new optional fields `startBinding`, `endBinding`, and `text` on shapes. Older drawings load unchanged.
- Known gaps: arrows aim centre-to-centre, so there's no fixed attachment point yet; there are no labels on arrows yet.
- Next: Tier 1 item 3 (elbow and curved arrows), then item 7 (flowchart quick-add), which builds directly on bindings.

### 2026-11-29: elbow arrows and flowchart quick-add

- Shipped: an "Arrow type" option (straight or elbow) for arrows and lines. Elbow routes attach at the midpoint of the shape side facing the other end and use H-V-H, V-H-V or L-shaped paths. Aligned shapes get a single straight segment. Switching back to straight collapses the route to two points.
- Shipped: flowchart quick-add. A selected shape shows + buttons on its four sides; clicking one, or pressing Ctrl/⌘ + an arrow key, adds a same-style copy 80px away joined by an elbow arrow and opens its label editor. Siblings stack alternately either side, so they don't overlap. Alt + arrow keys select the connected shape in that direction.
- Tests: headless checks of the routing (segments right-angled, results stable, aligned and vertical cases, collapse to straight, deleted targets dropped), plus a click-through in the browser (+ button, ⌘↓, ⌥↑/⌥←, a second branch stacking).
- Fixed before release: a CSS insertion briefly gave the dark-mode canvas the + button's styles. It was caught in testing and never deployed.
- Known gaps: elbow routes don't avoid other shapes in their path; there are no curved arrows yet; quick-add always copies the source shape's type, with no choice of shape yet.
- Next: Tier 1 item 4 (grouping, alignment, distribution) and item 6 (clean style toggle), then mind map mode (item 8).

### 2026-12-01: weekly run (security hardening, grouping, alignment)

- **Health:** `npm ci`, build and lint pass (lint: warnings only, no errors). `npm audit`: 0 vulnerabilities. `npm outdated`: only oxlint 1.95 → 1.96 (minor), applied. No major upgrades outstanding. No open GitHub issues.
- **Security:** scenes from localStorage, opened files and the clipboard were only loosely checked (an id, a type string and a numeric x), and saved prefs were spread in unchecked. A file with an unknown type, non-array `points`, an object as `text` or `Infinity` coordinates could crash rendering, and because the bad scene was autosaved, the board stayed broken after reload. Fixed with `src/sanitize.ts`, which rebuilds every element from an allow-list: enums checked, numbers finite and clamped, colours limited to hex/named/rgb/hsl, so nothing like `url()` gets into CSS, string and array lengths capped, duplicate ids dropped and dangling bindings cleared. Prefs are validated the same way. Partly bad files now load the good elements and say how many were skipped. There's no HTML injection surface (text is drawn on canvas, and the editor is a React-controlled textarea). JSON.parse plus field copying rules out prototype pollution. The only third-party resource is Google Fonts.
- **Research:** Excalidraw+ changelog for Jul–Oct 2026: Autoshape (sketch-to-clean-shape), sticky notes (N), bucket fill, a new export engine, and a big push on presentations (spotlight, animation, presenter notes). The core Excalidraw repo has a PR extending snapping to lines and arrows. tldraw: SDK 5.x, an offline desktop app with offline multiplayer, Mermaid-to-shapes (Apr 2026), and agent/MCP integrations. Roadmap re-ranked: snapping, sticky notes and SVG export move up; presentations via frames noted.
- **Shipped:** input validation and migration layer (above). Grouping: Ctrl/⌘+G and Ctrl/⌘+Shift+G, nested groups, click or marquee selects the whole group, copies get fresh group ids, quick-add shapes don't inherit a group. Align (six modes) and distribute (horizontal and vertical) from a new Align section in the panel or Ctrl/⌘+Shift+Arrow and Alt+H/V. Groups count as one unit, and attached arrows follow their shapes. Data: new optional `groupIds` (innermost first). Older drawings load unchanged.
- **Tests:** headless unit checks for the sanitizer (hostile and broken input) and the group, align and distribute maths. A Playwright run against `npm run preview` covered: an old-format scene loads with junk dropped, draw, text, move, resize, undo and redo, group, move group, ungroup, align top, distribute (equal gaps), duplicate gets its own group, save and reopen file with groups, hostile file sanitized with a toast, help dialog lists the new shortcuts, no console errors.
- **Next:** snapping and smart guides (item 5), sticky notes (item 10), SVG export and copy-as-PNG (item 16), clean-style toggle (item 6). Then mind map mode.
