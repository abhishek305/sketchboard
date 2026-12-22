# Contributing to Sketchboard

Thanks for helping out! This guide covers how to get set up and how to get a change merged.

## Ground rules

- Be kind and constructive. Assume good intent.
- For anything bigger than a small fix, **open an issue first** so we can agree on the approach before you spend time on it.
- Keep pull requests focused: one feature or fix per PR.

## Setup

```bash
git clone https://github.com/abhishek305/sketchboard.git
cd sketchboard
npm install
npm run dev
```

Open http://localhost:5173. The dev server reloads as you edit.

## Workflow

1. Fork the repo and create a branch from `main`:
   `git checkout -b feat/curved-arrows` (use `fix/…`, `feat/…`, `docs/…`, `refactor/…`).
2. Make your change.
3. Check that it builds and lints cleanly:
   ```bash
   npm run build
   npm run lint
   ```
4. Test by hand in the browser: draw, select, resize, undo/redo, and reload the page to check the scene still loads. Try dark mode and a narrow (phone-size) window if you touched the UI.
5. Commit with a clear message, e.g. `feat: add curved arrows` or `fix: text editor loses focus on fast typing`.
6. Push and open a pull request. Describe **what** changed and **why**, link the issue, and attach a screenshot or GIF for visual changes.

## Where things live

| File | Responsibility |
| --- | --- |
| `src/App.tsx` | App state, pointer and keyboard interactions, undo history, UI shell |
| `src/renderer.ts` | Drawing the scene on canvas with Rough.js, selection overlay, PNG export |
| `src/geometry.ts` | Coordinate conversion, bounds, hit testing, resize math |
| `src/PropertiesPanel.tsx` | Style controls for the current tool or selection |
| `src/HelpDialog.tsx` | Keyboard shortcut reference |
| `src/CommandPalette.tsx` | Command palette (Ctrl/⌘ K) and find on canvas (Ctrl/⌘ F); add new actions to `paletteCommands` in `App.tsx` |
| `src/groups.ts` | Grouping, alignment and distribution |
| `src/sanitize.ts` | Validates (and migrates) every scene loaded from storage, files or the clipboard |
| `src/types.ts` | Element and style types, defaults |

### Adding a new shape or tool

1. Add the type to `ElementType` / `Tool` in `src/types.ts`.
2. Draw it in `buildDrawables` (or a custom draw function) in `src/renderer.ts`.
3. Teach `hitTest` in `src/geometry.ts` how to detect clicks on it.
4. Add it to `TOOLS` in `src/App.tsx` with an icon in `src/icons.tsx`, and to the shortcut list in `src/HelpDialog.tsx`.
5. Decide which style controls apply to it in `src/PropertiesPanel.tsx`.

## Code style

- TypeScript strict mode: no `any` unless there's no reasonable alternative.
- Keep scene elements immutable: return a new object and bump `version` whenever an element changes, so the render cache stays correct.
- Prefer small, pure helpers in `geometry.ts` over logic inside event handlers.
- New element fields must be optional, and `src/sanitize.ts` must accept them (and migrate older data), so existing drawings keep loading.
- Don't add dependencies without discussing it in the issue first.

## Reporting bugs

Open an issue with steps to reproduce, what you expected, what happened, your browser and OS, and, if possible, the `.sketchboard.json` file (Menu → Save to file) that shows the problem.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
