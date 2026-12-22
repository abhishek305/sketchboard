import { useEffect, useMemo, useRef, useState } from "react";
import type { SceneElement } from "./types";

export interface Command {
  id: string;
  label: string;
  section: string;
  shortcut?: string;
  /** Extra words to match on, e.g. synonyms. */
  keywords?: string;
  run: () => void;
}

type Item =
  | { kind: "command"; command: Command; score: number }
  | { kind: "element"; element: SceneElement; snippet: string };

const MAX_TEXT_RESULTS = 30;

/**
 * Fuzzy subsequence score: every query character must appear in order. Matches at word
 * starts and consecutive runs score higher. Returns -1 when there's no match.
 */
const fuzzyScore = (query: string, target: string): number => {
  const q = query.toLowerCase();
  const t = target.toLowerCase();
  if (!q) return 0;
  if (t.includes(q)) return 100 - t.indexOf(q) + q.length * 2;
  let score = 0;
  let ti = 0;
  let run = 0;
  for (const ch of q) {
    if (ch === " ") continue;
    const found = t.indexOf(ch, ti);
    if (found < 0) return -1;
    run = found === ti ? run + 1 : 0;
    const wordStart = found === 0 || /[\s\-/(]/.test(t[found - 1]);
    score += 1 + run * 2 + (wordStart ? 3 : 0);
    ti = found + 1;
  }
  return score;
};

const snippetFor = (text: string, query: string) => {
  const flat = text.replace(/\s+/g, " ").trim();
  const i = flat.toLowerCase().indexOf(query.toLowerCase());
  if (i < 0) return flat.slice(0, 60);
  const start = Math.max(0, i - 20);
  return (start > 0 ? "…" : "") + flat.slice(start, start + 60) + (start + 60 < flat.length ? "…" : "");
};

const TYPE_LABEL: Record<string, string> = {
  text: "Text",
  sticky: "Note",
  rectangle: "Rectangle",
  diamond: "Diamond",
  ellipse: "Ellipse",
};

interface Props {
  commands: Command[];
  elements: SceneElement[];
  /** "find" shows only text on the canvas. */
  mode: "commands" | "find";
  onJump: (el: SceneElement) => void;
  onClose: () => void;
}

export function CommandPalette({ commands, elements, mode, onJump, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), []);

  const items = useMemo<Item[]>(() => {
    const q = query.trim();
    const out: Item[] = [];
    if (mode === "commands") {
      const scored = commands
        .map((command) => {
          const s = Math.max(fuzzyScore(q, command.label), fuzzyScore(q, `${command.section} ${command.keywords ?? ""}`) - 20);
          return { kind: "command" as const, command, score: s };
        })
        .filter((c) => c.score >= 0);
      if (q) scored.sort((a, b) => b.score - a.score);
      out.push(...scored);
    }
    if (q.length >= (mode === "find" ? 1 : 2)) {
      const lower = q.toLowerCase();
      let n = 0;
      for (const element of elements) {
        if (!element.text || !element.text.toLowerCase().includes(lower)) continue;
        out.push({ kind: "element", element, snippet: snippetFor(element.text, q) });
        if (++n >= MAX_TEXT_RESULTS) break;
      }
    }
    return out;
  }, [query, commands, elements, mode]);

  const current = Math.min(active, Math.max(0, items.length - 1));

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const choose = (item: Item | undefined) => {
    if (!item) return;
    onClose();
    if (item.kind === "command") item.command.run();
    else onJump(item.element);
  };

  let lastSection = "";
  return (
    <div className="backdrop palette-backdrop" onPointerDown={onClose}>
      <div
        className="island palette"
        role="dialog"
        aria-modal="true"
        aria-label={mode === "find" ? "Find on canvas" : "Command palette"}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          className="palette-input"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={items.length ? `palette-item-${current}` : undefined}
          placeholder={mode === "find" ? "Find text on the canvas…" : "Type a command or search text on the canvas…"}
          value={query}
          maxLength={200}
          spellCheck={false}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((current + 1) % Math.max(1, items.length)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((current - 1 + items.length) % Math.max(1, items.length)); }
            else if (e.key === "Enter") { e.preventDefault(); choose(items[current]); }
            else if (e.key === "Escape") { e.preventDefault(); onClose(); }
          }}
        />
        <div className="palette-list" id="palette-list" role="listbox" ref={listRef}>
          {items.length === 0 && (
            <div className="palette-empty">{query.trim() ? "No matches" : "Start typing to find text on the canvas"}</div>
          )}
          {items.map((item, i) => {
            const section = item.kind === "command" ? item.command.section : "On canvas";
            const header = section !== lastSection ? section : null;
            lastSection = section;
            return (
              <div key={item.kind === "command" ? item.command.id : `el-${item.element.id}`}>
                {header && <div className="palette-section">{header}</div>}
                <div
                  id={`palette-item-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={i === current}
                  className={`palette-item ${i === current ? "active" : ""}`}
                  onPointerMove={() => i !== current && setActive(i)}
                  onClick={() => choose(item)}
                >
                  {item.kind === "command" ? (
                    <>
                      <span>{item.command.label}</span>
                      {item.command.shortcut && <kbd>{item.command.shortcut}</kbd>}
                    </>
                  ) : (
                    <>
                      <span className="palette-snippet">{item.snippet}</span>
                      <span className="palette-type">{TYPE_LABEL[item.element.type] ?? item.element.type}</span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="palette-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
          <span><kbd>Enter</kbd> run</span>
          <span><kbd>Esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}
