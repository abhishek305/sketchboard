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
3. ~~**Elbow and curved arrows.**~~ Elbow shipped 2026-11-29, curved 2026-12-15 (one draggable control point). Follow-up: multi-point curves and lines (see Known issues).
4. ~~**Grouping, alignment and distribution.**~~ Shipped 2026-12-01. Ctrl+G to group; align left, centre or right and distribute evenly from the properties panel.
5. ~~**Snapping and smart guides.**~~ Shipped 2026-12-08. Edges and centres of nearby shapes, snap-to-grid when the grid is visible, and connector end points. Still to do: equal-spacing guides (snap to the same gap as neighbours) and snapping while rotating, once rotation exists.
6. ~~**A "clean" style toggle**~~ Shipped 2026-12-22. Font families (hand-drawn, normal, code), Architect sloppiness now draws single crisp strokes, and palette commands switch the selection or the whole board between clean and hand-drawn style. Follow-up: rounded corners for rectangles (Excalidraw "edges" option).

### Tier 2: Whimsical-style structured modes

7. ~~**Flowchart quick-add.**~~ Shipped 2026-11-29 (+ buttons, Ctrl/⌘ + arrows, Alt + arrows to navigate). Hover over a selected shape to show + handles on each side. Clicking one creates a connected copy in that direction with the arrow already bound. Tab adds a sibling, and arrow keys move between connected nodes. This is the core of Whimsical's flowchart speed.
8. **Mind map mode.** Keyboard-first: Enter adds a sibling, Tab adds a child, branches lay themselves out automatically and get coloured per branch, and nodes can collapse and expand. Mind maps are stored as normal elements plus parent links, so they stay editable on the free canvas.
9. **Wireframe kit.** A component library of buttons, inputs, checkboxes, toggles, dropdowns, cards, navbars, browser and phone frames, avatars, image placeholders, tables and icons, in a sketchy low-fidelity look. Drag them onto the canvas.
10. ~~**Sticky notes.**~~ Shipped 2026-12-15 (N, six colours, shrink-to-fit text, Alt+A arrange in grid). Follow-ups: Tab/Enter to add the next note beside the current one, and voting dots for retros.
11. **Frames and boards.** Named frames to organise sections, export a frame on its own, and present frames as slides.
12. **Templates gallery.** Ready-made user flow, sprint retro, system architecture, wireframe page and mind map templates. These are just bundled `.sketchboard.json` files.
13. **Text to diagram, free and offline.** tldraw shipped Mermaid-to-shapes in April 2026. Paste Mermaid, or a simple indented outline, and get an editable flowchart, sequence diagram or mind map, parsed in the browser. It covers most of what "AI flowcharts" do with no API cost.
14. **Optional AI generation.** Off by default. A user can supply their own API key, stored only in their browser, to generate diagrams from a prompt. The project never pays for it and never sends keys anywhere else.

### Tier 3: polish and reach

15. Images: paste, drop and upload, stored as data URLs or in IndexedDB.
16. ~~Export to SVG, copy as PNG to the clipboard, and export with a transparent background.~~ Shipped 2026-12-08. Follow-ups: embed the font in the SVG (it's currently loaded from Google Fonts), dark-background export, and an export dialog with scale and padding.
17. Shareable read-only links with client-side encryption (key in the URL fragment), with the blob stored on a free tier.
18. Element and canvas locking, a minimap, presentation mode, laser pointer. Excalidraw+ invested heavily in presentations in Aug–Oct 2026 (spotlight, animation, presenter notes), so frames-as-slides (item 11) plus a laser pointer is the free answer.
19. Touch and pen: pinch-zoom, palm rejection, pressure-sensitive freedraw.
20. Accessibility: keyboard navigation across elements, screen-reader labels, high-contrast theme.
21. Performance: spatial index for hit testing, and a cached bitmap for static elements so big scenes stay fast.
22. Localisation (i18n) and a PWA so it works offline and can be installed.
23. ~~**Command palette (Ctrl/⌘+K)**~~ Shipped 2026-12-22, with find text on the canvas (Ctrl/⌘+F) in the same box. Follow-ups: find and replace, "next match" with Enter/F3 cycling through all matches, and recently used commands at the top.
24. **Paste tabular data as a rough table**, then optionally as a bar or pie chart. Excalidraw's "table template" issue has 147 votes, and about eight new chart issues landed on Dec 9–10, which suggests charts are shipping there. Medium effort. Needs a table element (also item 25).
25. Quick wins from user requests (Dec 2026 research): find and replace on the canvas (Excalidraw #12990), customizable keybindings (24 votes), a stylus-button eraser (40 votes), dot/notebook grid backgrounds, find text on the canvas (Ctrl/⌘+F jumps between matches), keyboard shortcuts for stroke width and colour, right-drag to pan as Excalidraw+ added in Sep 2026, and a simple table element. Low effort each, so use them to fill a run.
27. **Accessibility pass** (Dec 22 research: Excalidraw got three new a11y issues in one week, #13136, #13142 and #13143). Give every icon button an accessible name, add visible focus rings, add Tab/Shift+Tab to move through elements with a screen-reader announcement, and use a live region for toasts. Low effort, high goodwill. **Next up.**
28. **Paper backgrounds:** dot grid and lined paper, as well as the current square grid. Excalidraw #6773 has 93 reactions. Low effort.
29. **Multi-page PDF export** (Excalidraw #13073): print each frame as a page using the browser's print-to-PDF and a print stylesheet, so no PDF library is needed. Depends on frames (item 11).
26. Import: Mermaid (item 13) first, then reading `.excalidraw` files so people can move over. PDF import is on Excalidraw+'s roadmap, but it needs pdf.js (heavy), so leave it for later.

Positioning note (Dec 2026): Bending Spoons completed its purchase of Miro on Oct 26 and teams are looking at alternatives over likely price changes; tldraw moved multi-page and link sharing to paid plans. "Free forever, no account, everything stays in your browser" is a real differentiator. Say so in the README intro once the clean style and command palette land.

### Later (needs a free-tier backend; decide before building)

- Per-user cloud sync and a "My boards" page (Supabase free tier with Row Level Security).
- Real-time collaboration with live cursors (Yjs plus a free relay).
- Comments on elements.

## Known issues

- Freedraw strokes are smoothed but have no pressure or tapering yet.
- Lines and arrows have at most one bend point (curved) or a computed route (elbow). Free multi-point editing isn't built yet.
- Curved arrows aim both attached ends at the bend point, so a strong bend near one shape can make the other end attach at an odd side. It's acceptable for now, and an "aim at the far shape's centre when the bend is behind it" rule would fix it.
- Sticky notes shrink their text down to 12px, then grow taller. Resizing a note re-fits the text, but undoing the growth after deleting text leaves the note tall.
- No way to edit a single member of a group in place yet (Excalidraw uses double-click to enter a group). Ungroup, edit, regroup for now. Double-clicking a grouped shape still edits its label.
- Lint has two pre-existing `react(refs)` warnings in `App.tsx` (refs read during render for `viewportRef`/`latest`). They're harmless but worth refactoring.
- Major upgrades pending: none (npm 12 is available for the CLI only and doesn't affect the project).
- SVG export references the Kalam font via a Google Fonts `@import`, so offline viewers and some tools (Inkscape, `<img>` tags) fall back to a cursive font. Embedding a subset of the font as base64 would fix this but adds ~100 KB per file.
- Labels in old drawings can overflow their shape until the label is edited, because shapes only grow to fit when the text changes. This shows in exports too.
- "Normal" and "code" fonts use system font stacks, so text widths differ slightly across operating systems. A label measured on a Mac may wrap a little differently on Windows. Bundling a font would fix this, but each one adds weight.
- Ctrl/⌘+F now opens Sketchboard's own find instead of the browser's. That's the same as Excalidraw and Miro, but worth knowing.
- CI hygiene (from Excalidraw #13122, where a fork PR ran a script that stole secrets in a Vercel preview build): Sketchboard has no secrets, but the owner should check that Vercel's "Git fork protection" is on so fork PRs don't build previews without approval.
- Snapping only uses elements near the viewport (by design, for speed), so far-off shapes aren't snap targets.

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

### 2026-12-08: weekly run (snapping, SVG export, copy as PNG)

- **Health:** `npm ci`, build and lint pass (lint: the 3 known warnings, no errors). `npm audit`: 0 vulnerabilities. `npm outdated` showed only patch and minor updates: vite 8.4.0 → 8.4.1, @vitejs/plugin-react 6.3.0 → 6.3.1, oxlint 1.96 → 1.97, all applied. No major upgrades outstanding. No open GitHub issues.
- **Security:** reviewed the new code paths. SVG export builds the document with DOM APIs (`createElementNS`, `textContent`, `setAttribute`) and `XMLSerializer`, so text such as `<script>` in a label comes out as `&lt;script&gt;`, checked in the end-to-end run. Colours reaching SVG attributes are already allow-listed by `sanitize.ts`. The new `snapToObjects` pref is type-checked on load. No new third-party scripts. Exported SVGs with text pull the Kalam font from Google Fonts, the same host the app already uses.
- **Research:** Excalidraw+ (Oct 2026 changelog, published Nov 1): canvas workflow and navigation work, smoother presentations, a fix for frame layering. Its Sep 2026 release added right-drag pan and zoom at the cursor. Its roadmap lists PDF import and an MCP diagram-layout tool. tldraw SDK 5.5–5.6: smart typography, pasting links onto shapes, an MCP server (Nov 24). Miro's November 2026 roundup is published, but its details weren't readable from here. Its What's New lists custom sticky colours and Mermaid icons, with dates unconfirmed. FigJam: nothing new since April. Requests users keep repeating: tables and icon sets, text search across the canvas, stroke-width shortcuts, pen pressure, eraser lag on big scenes, Mermaid and PDF import. The roadmap gains item 23 (quick wins) and item 24 (import). plus.excalidraw.com and tldraw.dev were not reachable from the run environment, so these findings come from search snippets.
- **Shipped:** snapping and smart guides (`src/snapping.ts`). Moving, resizing and drawing shapes snap to nearby edges and centres within 8 screen px, with orange guide lines that have crosses at the ends. Arrow and line ends snap unless they're about to attach to a shape. With the grid visible, positions snap to the 20px grid. Hold Ctrl/⌘ to skip snapping. Alt+S or the menu toggles it, the setting is saved in prefs, and it's on by default. Connectors attached to the moving shapes are excluded as targets.
- **Shipped:** SVG export (`src/svgExport.ts`, reusing the renderer's Rough.js drawables), Copy as PNG (Shift+Alt+C or the menu, using `ClipboardItem` with a promise so Safari keeps the gesture), and a "Transparent background" option for PNG and SVG export. Bundle size: +7 KB raw, +2.5 KB gzip.
- **Data:** no element format change. The new pref field falls back to `true` on older prefs, checked by loading prefs saved without it.
- **Tests:** headless unit checks of the snapping maths: edge and centre snapping, guide extents, grid snapping, points, attached connectors excluded, off-screen elements skipped. A Playwright run against `npm run preview` covered: an old scene loads, draw-time snapping, move snapping, Ctrl-drag bypass, undo and redo, resize, Alt+S persisting and disabling snapping, grid snapping, text tool, freedraw, an arrow attached at both ends, SVG export (escaped text, Rough.js paths, rendered and inspected), transparent PNG (alpha 0), copy as PNG reaching the clipboard, save and reopen a file, help listing the new shortcuts, no console errors.
- **Next:** sticky notes (item 10), clean-style toggle (item 6), curved arrows (item 3), then mind map mode (item 8). Use quick wins from item 23 to fill any gaps.

### 2026-12-15: weekly run (sticky notes, curved arrows, arrange in grid)

- **Health:** `npm ci`, build and lint pass (lint: the 3 known warnings, no errors). `npm audit`: 0 vulnerabilities. `npm outdated` showed only patch updates: vite 8.4.1 → 8.4.3, oxlint 1.97 → 1.98, @types/node and @types/react patches, all applied. No major upgrades outstanding. No open GitHub issues or PRs.
- **Security:** opening a huge file or pasting a huge clipboard could freeze the tab in `JSON.parse` and text layout. Files over 50 MB are now refused with a message, clipboard text over 50 MB is ignored, and pasted text is capped at 100k characters, matching the sanitizer's cap. Reviewed the new code: the sticky colour pref goes through the existing colour allow-list, the new `sticky` type and `curved` arrow type are allow-listed in `sanitize.ts`, and SVG export of note labels stays DOM-built and escaped (checked with a `<script>` label). No new dependencies or third-party scripts.
- **Research:** tldraw 5.7 (Dec 2) added a command palette (Cmd/Ctrl+K), task lists in rich text and reworked flipping. Its 5.6.x releases allowed app links (VS Code, Slack, Figma) and added a prompt before opening unknown ones. Excalidraw OSS: no release since v0.18.1. New issues include about eight on charts (Dec 9–10: pie charts, values on bars, editing pasted chart data), find and replace (#12990), image alt text, lines binding to shapes and text autocomplete. The top-voted issues are still self-hosting (149), table template (147), coloured text ranges, highlighting and LaTeX. Miro's November roundup (Dec 4) added Follow-me across boards, Timeline/Kanban bulk edit and a Matrix view, all seen in snippets only. FigJam: the Figma agent is generally available on paid plans (Nov 23, unconfirmed). Complaints: tldraw paywalled multi-page and sharing, tldraw has no solid fills, Excalidraw lacks tables and icons. Not reachable from the run environment: plus.excalidraw.com (so the Excalidraw+ November changelog is unknown), community.miro.com, Hacker News search and Reddit. Roadmap gains items 23 (command palette) and 24 (tables and charts), plus a positioning note.
- **Shipped:** sticky notes. The `N`/`9` tool: click for a 200×200 note centred on the pointer, or drag to size it. The text editor opens straight away. Six note colours are kept apart from shape colours and remembered in prefs. Text shrinks to fit (down to 12px) before the note grows downwards. Notes cast a soft offset shadow and have no outline. They take labels, arrows, quick-add and alignment like other shapes, and export to PNG and SVG at the fitted font size.
- **Shipped:** curved arrows and lines, a third "Arrow type". A curve has one control point, shown as a middle handle when selected, which can be dragged (with snapping) to bend it. Attached ends aim at the bend. When an attached shape moves, the bend keeps its position relative to the chord (rotated and scaled with it). Switching to straight collapses the curve, and switching back adds a default bow. Drawn as a Rough.js path of the Catmull-Rom curve, with hit testing, bounds and the arrowhead using the same sampled curve.
- **Shipped:** arrange in grid (`Alt+A`, or a button in the Align section). It tidies two or more units, groups counting as one, into a roughly square grid in reading order, starting from the selection's top-left.
- **Data:** new element type `sticky` and `arrowType: "curved"`. Older drawings and files load unchanged (checked with an old-format scene that also had a junk element). The new pref `stickyColor` falls back to yellow when missing or invalid. Bundle: +5 KB raw, +1.8 KB gzip.
- **Tests:** a Playwright run against `npm run preview` covered: an old scene loads with junk dropped, draw/move/resize a rectangle, undo/redo, the text tool, a sticky by click (editor opens, 200×200, yellow, text fits), a note colour change that doesn't leak into shape style, a drag-sized sticky using the last colour, Alt+A grid layout, a curved arrow bound at both ends, dragging the bend, moving an attached shape (arrow follows, stays curved, and the route is stable at rest), straight↔curved switching, SVG export (escaped text, note label), PNG export, save and reopen a file, autosave across reload, the 100k cap on pasted text, help listing the new shortcuts, and no console errors. Screenshots checked by eye.
- **Next:** clean-style toggle with font families (item 6), command palette and canvas text search (items 23 and 25), then mind map mode (item 8). Tables and charts from pasted data (item 24) after that.

### 2026-12-22: weekly run (font families, clean style, command palette, find on canvas)

- **Health:** `npm ci`, build and lint pass (lint: the 3 known warnings, no errors). `npm audit`: 0 vulnerabilities. `npm outdated` showed vite 8.4.3 → 8.4.5, oxlint 1.98 → 1.99 and typescript 7.0.2 → 7.1.2 (a minor TypeScript release). All three applied, and the build typechecks cleanly on 7.1. No major upgrades outstanding. No open GitHub issues or PRs.
- **Security:** reviewed sanitizer coverage for the new field. `fontFamily` is allow-listed (`hand`/`normal`/`code`) and maps to fixed CSS font stacks, so a hostile file can't inject CSS through the canvas `font` string, the textarea style or the SVG `font-family` attribute. Tested with `"Arial; } body{display:none"`, which falls back to hand. Command palette results are rendered as React text: a label like `<img src=x onerror=…>` shows as text and nothing runs (tested). The search input is capped at 200 characters and text results at 30, so huge scenes stay responsive. No new dependencies or third-party scripts. No other issues found in the existing paste, open and export paths.
- **Research** (most vendor sites, including plus.excalidraw.com, tldraw.dev and whimsical.com, weren't reachable from the run environment, so this comes from search snippets and GitHub issue titles): nothing new since Dec 15 from Excalidraw+ (latest changelog Nov 1, which promises collaboration updates "next month"), tldraw (5.7 is still the latest), Miro or FigJam. Whimsical's undated feed lists a minimap, a pressure-sensitive pen, more Mermaid diagram types and editable paste from Miro/FigJam. Excalidraw issues opened Dec 14–21: accessibility (#13136, #13142, #13143), PDF export (#13073), copy-as-SVG ignoring dark mode (#13082), pasting a chart with a decimal blanking the canvas (#13069), stale find results after renaming a frame (#13114), and a fork PR stealing secrets in a Vercel preview (#13122). Long-standing top requests: table template (+328), grid backgrounds (+93), stylus eraser (+74). Roadmap gains items 27 (accessibility, next up), 28 (paper backgrounds) and 29 (PDF export).
- **Shipped:** font families. Hand-drawn (Kalam), normal (system sans-serif) and code (system monospace), set per element in a new **Font** section of the panel. Changing the font re-measures free text and re-fits labels and sticky notes. The live text editor, PNG and SVG export all use the element's font.
- **Shipped:** a clean style. Architect sloppiness now draws single strokes and single-pass fills, so it really is crisp. New palette commands, "Clean style" and "Hand-drawn style", apply to the selection, or to the whole board when nothing is selected. Clean means Architect lines, the normal font and solid fills for filled shapes. Both can be undone.
- **Shipped:** command palette (`Ctrl/⌘ + K`, also in the menu). It lists about 50 actions grouped into Tools, Edit, Arrange, Style, View and File, each with its shortcut, and only shows selection actions when something is selected. Fuzzy matching ranks substrings first, then subsequences with bonuses for word starts. Typing 2+ characters also lists matching text on the canvas (free text, labels and notes). Selecting one centres the view on it and selects it. Find on canvas (`Ctrl/⌘ + F`) is the same box with text results only. Keyboard: ↑/↓, Enter, Esc. Uses ARIA combobox/listbox roles.
- **Data:** new optional style field `fontFamily`. Old elements and prefs without it load as `hand` (checked with an old-format scene). Bundle: +9 KB raw, +2.7 KB gzip.
- **Tests:** a 25-step Playwright run against `npm run preview` covered: an old scene loads with junk dropped and gets the hand font, draw, resize, move, undo/redo, the text tool, switching to the code font (text re-measured), Ctrl+K opens the palette, "clean" ranks Clean style first and applies to the whole board (solid fills, Architect, normal font), undoing the clean style, the fuzzy subsequence `expsvg` → Export SVG, Esc closes, Ctrl+F finds a shape label and jumps to it, an XSS label shown as text, running a View command from the palette, save and reopen a file (fontFamily kept), SVG export (monospace family, escaped text), a hostile fontFamily falls back, help lists the palette, no console errors. Screenshots of the palette and the clean board checked by eye.
- **Next:** accessibility pass (item 27), mind map mode (item 8), paper backgrounds (item 28) as a quick win, then tables from pasted data (item 24).
