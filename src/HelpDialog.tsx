import { useEffect, useRef } from "react";
import { REPO_URL } from "./config";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? "⌘" : "Ctrl";

const GROUPS: { title: string; rows: [string, string[]][] }[] = [
  {
    title: "Tools",
    rows: [
      ["Hand (pan)", ["H"]],
      ["Selection", ["V", "1"]],
      ["Rectangle", ["R", "2"]],
      ["Diamond", ["D", "3"]],
      ["Ellipse", ["O", "4"]],
      ["Arrow", ["A", "5"]],
      ["Line", ["L", "6"]],
      ["Draw", ["P", "7"]],
      ["Text", ["T", "8"]],
      ["Sticky note", ["N", "9"]],
      ["Eraser", ["E", "0"]],
      ["Keep tool active", ["Q"]],
    ],
  },
  {
    title: "Editor",
    rows: [
      ["Undo", [`${MOD} Z`]],
      ["Redo", [`${MOD} Shift Z`]],
      ["Copy / Cut / Paste", [`${MOD} C`, `${MOD} X`, `${MOD} V`]],
      ["Duplicate", [`${MOD} D`, "Alt + drag"]],
      ["Select all", [`${MOD} A`]],
      ["Delete", ["Delete"]],
      ["Move selection", ["Arrows", "Shift + Arrows"]],
      ["Bring forward / to front", [`${MOD} ]`, `${MOD} Shift ]`]],
      ["Send backward / to back", [`${MOD} [`, `${MOD} Shift [`]],
      ["Edit text / add label to a shape", ["Double-click", "Enter"]],
      ["Attach arrow to a shape", ["Draw or drag its end onto the shape"]],
      ["Add connected shape (flowchart)", [`${MOD} Arrow`, "Click +"]],
      ["Jump to connected shape", ["Alt Arrow"]],
      ["Group / ungroup", [`${MOD} G`, `${MOD} Shift G`]],
      ["Align left / right / top / bottom", [`${MOD} Shift Arrow`]],
      ["Distribute horizontally / vertically", ["Alt H", "Alt V"]],
      ["Arrange selection in a grid", ["Alt A"]],
      ["Bend a curved arrow", ["Drag its middle handle"]],
      ["Toggle snapping to shapes", ["Alt S"]],
      ["Skip snapping while dragging", [`Hold ${MOD}`]],
      ["Copy as PNG", ["Shift Alt C"]],
      ["Font: hand-drawn, normal or code", ["Properties panel"]],
      ["Clean or hand-drawn style for the board", [`${MOD} K`, "then type “clean”"]],
    ],
  },
  {
    title: "View",
    rows: [
      ["Pan", ["Space + drag", "Scroll"]],
      ["Zoom", [`${MOD} + scroll`, `${MOD} +`, `${MOD} −`]],
      ["Reset zoom", [`${MOD} 0`]],
      ["Zoom to fit", ["Shift 1"]],
      ["Show or hide the minimap", ["Alt M"]],
      ["Paper: grid, dots or lined", ["Menu", `${MOD} K`, "“paper”"]],
      ["Show or hide the background", [`${MOD} '`]],
      ["Command palette (every action)", [`${MOD} K`]],
      ["Find text on the canvas", [`${MOD} F`]],
      ["This dialog", ["?"]],
    ],
  },
  {
    title: "Keyboard and screen readers",
    rows: [
      ["Select next / previous element", ["Tab", "Shift Tab"]],
      ["Leave the canvas", ["Tab past the last element"]],
      ["Edit the selected element's text", ["Enter"]],
      ["Clear selection", ["Esc"]],
    ],
  },
];

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // move focus into the dialog, and give it back to whatever had it on close
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => previous?.focus?.();
  }, []);
  return (
    <div className="backdrop" onPointerDown={onClose}>
      <div
        className="island dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <header>
          <h2 id="help-title">Keyboard shortcuts</h2>
          <button ref={closeRef} className="icon-btn" aria-label="Close" onClick={onClose}>✕</button>
        </header>
        <div className="help-grid">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h3>{g.title}</h3>
              {g.rows.map(([label, keys]) => (
                <div className="help-row" key={label}>
                  <span>{label}</span>
                  <span className="keys">
                    {keys.map((k) => <kbd key={k}>{k}</kbd>)}
                  </span>
                </div>
              ))}
            </section>
          ))}
        </div>
        <footer>
          Sketchboard is open source under the MIT license ·{" "}
          <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
        </footer>
      </div>
    </div>
  );
}
