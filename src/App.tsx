import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type {
  Bounds,
  ElementType,
  HandleId,
  Point,
  SceneElement,
  StyleProps,
  Tool,
  Viewport,
} from "./types";
import { Minimap } from "./Minimap";
import { describeElement, describeStop, navigationStops } from "./a11y";
import { DEFAULT_STYLE, GRID_STYLES, LINE_HEIGHT } from "./types";
import type { GridStyle } from "./types";
import {
  HANDLE_CURSORS,
  STICKY_SIZE,
  applyLabel,
  boundsContain,
  defaultBow,
  isCurved,
  detachFromStatic,
  getBindableAt,
  getLabelBox,
  isConnector,
  isContainer,
  updateBindings,
  fontString,
  getCommonBounds,
  getElementAt,
  getElementBounds,
  getHandleAt,
  hitTest,
  measureText,
  randomId,
  randomSeed,
  resizeElements,
  sceneToScreen,
  screenToScene,
  snapAngle,
  syncLinearSize,
  translateElement,
} from "./geometry";
import { exportToPngBlob, renderScene } from "./renderer";
import { exportToSvg } from "./svgExport";
import { Icons } from "./icons";
import { PropertiesPanel } from "./PropertiesPanel";
import { HelpDialog } from "./HelpDialog";
import type { Command } from "./CommandPalette";
import { CommandPalette } from "./CommandPalette";
import { sanitizeScene, sanitizeStyle } from "./sanitize";
import type { AlignMode, DistributeMode } from "./groups";
import {
  alignSelection,
  arrangeInGrid,
  distributeSelection,
  expandToGroups,
  groupMembers,
  groupSelection,
  remapGroups,
  selectionUnits,
  ungroupSelection,
} from "./groups";
import type { SnapContext, SnapLine } from "./snapping";
import { createSnapContext, snapBox, snapPoint } from "./snapping";

const STORAGE_KEY = "sketchboard:scene:v1";
const PREFS_KEY = "sketchboard:prefs:v1";
const FILE_TYPE = "sketchboard";
const CLIPBOARD_TYPE = "sketchboard/clipboard";
/** Bigger files would freeze the tab while parsing; real drawings are far smaller. */
const MAX_FILE_BYTES = 50 * 1024 * 1024;
/** Same cap as text in saved drawings (see sanitize.ts). */
const MAX_PASTED_TEXT = 100_000;
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
import { REPO_URL, STICKY_COLORS } from "./config";

const TOOLS: { id: Tool; label: string; key: string; num?: string }[] = [
  { id: "hand", label: "Hand (pan)", key: "H" },
  { id: "select", label: "Selection", key: "V", num: "1" },
  { id: "rectangle", label: "Rectangle", key: "R", num: "2" },
  { id: "diamond", label: "Diamond", key: "D", num: "3" },
  { id: "ellipse", label: "Ellipse", key: "O", num: "4" },
  { id: "arrow", label: "Arrow", key: "A", num: "5" },
  { id: "line", label: "Line", key: "L", num: "6" },
  { id: "freedraw", label: "Draw", key: "P", num: "7" },
  { id: "text", label: "Text", key: "T", num: "8" },
  { id: "sticky", label: "Sticky note", key: "N", num: "9" },
  { id: "eraser", label: "Eraser", key: "E", num: "0" },
];

const TOOL_HINTS: Partial<Record<Tool, string>> = {
  rectangle: "Click and drag to draw · hold Shift for a square",
  diamond: "Click and drag to draw · hold Shift to keep proportions",
  ellipse: "Click and drag to draw · hold Shift for a circle",
  arrow: "Click and drag · hold Shift to snap angles",
  line: "Click and drag · hold Shift to snap angles",
  freedraw: "Click and drag to sketch freely",
  text: "Click anywhere to add text",
  sticky: "Click to add a note · drag to choose its size",
  eraser: "Drag across elements to erase them",
  hand: "Drag to move around the canvas",
};

type Interaction =
  | { kind: "none" }
  | { kind: "pan"; sx: number; sy: number; scrollX: number; scrollY: number }
  | { kind: "create"; id: string; origin: Point }
  | { kind: "move"; origin: Point; originals: SceneElement[] }
  | { kind: "resize"; handle: HandleId; bounds: Bounds; originals: SceneElement[] }
  | { kind: "marquee"; origin: Point; base: Set<string> }
  | { kind: "erase"; last: Point }
  | { kind: "point"; id: string; index: number };

const PAPER_LABELS: Record<GridStyle, string> = { grid: "Grid", dots: "Dots", lined: "Lined" };

interface Prefs {
  theme: "light" | "dark";
  showGrid: boolean;
  gridStyle: GridStyle;
  showMinimap: boolean;
  snapToObjects: boolean;
  style: StyleProps;
  stickyColor: string;
}

const loadScene = (): SceneElement[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? sanitizeScene(JSON.parse(raw)).elements : [];
  } catch {
    return [];
  }
};

const loadPrefs = (): Prefs => {
  const fallback: Prefs = {
    theme: window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light",
    showGrid: false,
    gridStyle: "grid",
    showMinimap: false,
    snapToObjects: true,
    style: DEFAULT_STYLE,
    stickyColor: STICKY_COLORS[0],
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    const saved: unknown = raw ? JSON.parse(raw) : null;
    if (!saved || typeof saved !== "object") return fallback;
    const { theme, showGrid, gridStyle, showMinimap, snapToObjects, style, stickyColor } = saved as Record<string, unknown>;
    return {
      theme: theme === "dark" || theme === "light" ? theme : fallback.theme,
      showGrid: typeof showGrid === "boolean" ? showGrid : fallback.showGrid,
      showMinimap: typeof showMinimap === "boolean" ? showMinimap : fallback.showMinimap,
      gridStyle: GRID_STYLES.includes(gridStyle as GridStyle) ? (gridStyle as GridStyle) : fallback.gridStyle,
      snapToObjects: typeof snapToObjects === "boolean" ? snapToObjects : fallback.snapToObjects,
      style: style && typeof style === "object" ? sanitizeStyle(style as Record<string, unknown>) : fallback.style,
      // reuse the style sanitizer's colour allow-list
      stickyColor: sanitizeStyle({ backgroundColor: stickyColor }, { ...DEFAULT_STYLE, backgroundColor: fallback.stickyColor }).backgroundColor,
    };
  } catch {
    return fallback;
  }
};

const download = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Copies elements with new ids; arrows stay attached only to shapes copied with them. */
const cloneElements = (els: SceneElement[], dx: number, dy: number) => {
  const ids = new Map(els.map((e) => [e.id, randomId()]));
  return remapGroups(els.map((e) => ({
    ...e,
    id: ids.get(e.id)!,
    seed: randomSeed(),
    x: e.x + dx,
    y: e.y + dy,
    version: 1,
    points: e.points?.map((p) => [...p] as Point),
    startBinding: e.startBinding ? ids.get(e.startBinding) ?? null : e.startBinding,
    endBinding: e.endBinding ? ids.get(e.endBinding) ?? null : e.endBinding,
  })));
};

type Direction = "up" | "down" | "left" | "right";
const DIRECTION_KEYS: Record<string, Direction> = {
  arrowup: "up",
  arrowdown: "down",
  arrowleft: "left",
  arrowright: "right",
};

const ALIGN_KEYS: Record<string, AlignMode> = {
  arrowup: "top",
  arrowdown: "bottom",
  arrowleft: "left",
  arrowright: "right",
};


export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [initialPrefs] = useState(loadPrefs);
  const [elements, setElementsState] = useState<SceneElement[]>(loadScene);
  const [selectedIds, setSelectedState] = useState<Set<string>>(() => new Set());
  const [tool, setTool] = useState<Tool>("select");
  const [toolLocked, setToolLocked] = useState(false);
  const [style, setStyle] = useState<StyleProps>(initialPrefs.style);
  const [stickyColor, setStickyColor] = useState(initialPrefs.stickyColor);
  const [viewport, setViewport] = useState<Viewport>({ scrollX: 0, scrollY: 0, zoom: 1 });
  const [theme, setTheme] = useState<Prefs["theme"]>(initialPrefs.theme);
  const [showGrid, setShowGrid] = useState(initialPrefs.showGrid);
  const [gridStyle, setGridStyle] = useState(initialPrefs.gridStyle);
  const [showMinimap, setShowMinimap] = useState(initialPrefs.showMinimap);
  const [snapToObjects, setSnapToObjects] = useState(initialPrefs.snapToObjects);
  const [snapLines, setSnapLines] = useState<SnapLine[]>([]);
  const [transparentExport, setTransparentExport] = useState(false);
  const [marquee, setMarquee] = useState<Bounds | null>(null);
  const [erasingIds, setErasingIds] = useState<Set<string>>(() => new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [paletteMode, setPaletteMode] = useState<"commands" | "find" | null>(null);
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [cursor, setCursor] = useState("default");
  const [isInteracting, setIsInteracting] = useState(false);
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
  const [toast, setToast] = useState<string | null>(null);
  const [liveMessage, setLiveMessage] = useState("");
  const [bindTargetId, setBindTargetId] = useState<string | null>(null);

  const elementsRef = useRef(elements);
  const selectedRef = useRef(selectedIds);
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const interaction = useRef<Interaction>({ kind: "none" });
  const snapshot = useRef<SceneElement[] | null>(null);
  const past = useRef<SceneElement[][]>([]);
  const future = useRef<SceneElement[][]>([]);
  const spaceDown = useRef(false);
  const lastPointer = useRef<Point>([window.innerWidth / 2, window.innerHeight / 2]);
  const clipboard = useRef<SceneElement[]>([]);
  const snapCtx = useRef<SnapContext | null>(null);

  // ---------- state helpers ----------

  const setElements = useCallback((next: SceneElement[]) => {
    // keep arrows glued to the shapes they're attached to
    const routed = updateBindings(next);
    elementsRef.current = routed;
    setElementsState(routed);
  }, []);

  const setSelected = useCallback((next: Set<string>) => {
    selectedRef.current = next;
    setSelectedState(next);
  }, []);

  const syncHistoryState = () =>
    setHistoryState({ canUndo: past.current.length > 0, canRedo: future.current.length > 0 });

  const pushHistory = useCallback((prev: SceneElement[]) => {
    past.current.push(prev);
    if (past.current.length > 200) past.current.shift();
    future.current = [];
    syncHistoryState();
  }, []);

  /** Replace the scene and record an undo step. */
  const commit = useCallback(
    (next: SceneElement[]) => {
      pushHistory(elementsRef.current);
      setElements(next);
    },
    [pushHistory, setElements],
  );

  const undo = () => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(elementsRef.current);
    setElements(prev);
    const ids = new Set(prev.map((e) => e.id));
    setSelected(new Set([...selectedRef.current].filter((id) => ids.has(id))));
    syncHistoryState();
  };

  const redo = () => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(elementsRef.current);
    setElements(next);
    syncHistoryState();
  };

  const setPaper = (g: GridStyle) => {
    setGridStyle(g);
    setShowGrid(true);
  };

  /** Says something to screen readers through the polite live region. */
  const announce = (msg: string) => {
    // clear first so repeating the same message is announced again
    setLiveMessage("");
    window.setTimeout(() => setLiveMessage(msg), 30);
  };

  const showToast = (msg: string) => {
    announce(msg);
    setToast(msg);
    window.setTimeout(() => setToast(null), 2000);
  };

  // ---------- persistence ----------

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(elements));
      } catch {
        /* storage may be full or blocked */
      }
    }, 300);
    return () => window.clearTimeout(t);
  }, [elements]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ theme, showGrid, gridStyle, showMinimap, snapToObjects, style, stickyColor }));
    } catch {
      /* ignore */
    }
  }, [theme, showGrid, gridStyle, showMinimap, snapToObjects, style, stickyColor]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // ---------- canvas sizing & rendering ----------

  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const [fontsReady, setFontsReady] = useState(0);
  useEffect(() => {
    document.fonts?.ready.then(() => {
      // re-measure text once the hand-drawn font is available
      const els = elementsRef.current;
      if (els.some((e) => e.type === "text")) {
        setElements(
          els.map((e) =>
            e.type === "text" ? { ...e, ...measureText(e.text ?? "", e.fontSize, e.fontFamily), version: e.version + 1 } : e,
          ),
        );
      }
      setFontsReady((n) => n + 1);
    });
  }, [setElements]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(size.w * dpr);
    canvas.height = Math.floor(size.h * dpr);
    canvas.style.width = `${size.w}px`;
    canvas.style.height = `${size.h}px`;
  }, [size]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const frame = requestAnimationFrame(() =>
      renderScene(canvas, {
        elements,
        selectedIds,
        viewport,
        marquee,
        editingId,
        erasingIds,
        showGrid,
        gridStyle,
        hideHandles: isInteracting && interaction.current.kind === "create",
        bindTargetId,
        snapLines,
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [elements, selectedIds, viewport, marquee, editingId, erasingIds, showGrid, gridStyle, size, fontsReady, isInteracting, bindTargetId, snapLines]);

  // ---------- viewport ----------

  const zoomAt = useCallback((screen: Point, nextZoom: number) => {
    const vp = viewportRef.current;
    const zoom = Math.min(10, Math.max(0.1, nextZoom));
    const [sx, sy] = screenToScene(screen[0], screen[1], vp);
    setViewport({ zoom, scrollX: screen[0] / zoom - sx, scrollY: screen[1] / zoom - sy });
  }, []);

  const zoomToFit = () => {
    const b = getCommonBounds(elementsRef.current);
    if (!b) {
      setViewport({ scrollX: 0, scrollY: 0, zoom: 1 });
      return;
    }
    const pad = 80;
    const zoom = Math.min(
      2,
      Math.max(0.1, Math.min((size.w - pad * 2) / (b.x2 - b.x1 || 1), (size.h - pad * 2) / (b.y2 - b.y1 || 1))),
    );
    setViewport({
      zoom,
      scrollX: size.w / 2 / zoom - (b.x1 + b.x2) / 2,
      scrollY: size.h / 2 / zoom - (b.y1 + b.y2) / 2,
    });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const vp = viewportRef.current;
      if (e.ctrlKey || e.metaKey) {
        zoomAt([e.clientX, e.clientY], vp.zoom * Math.exp(-e.deltaY * 0.01));
      } else {
        const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
        setViewport({ ...vp, scrollX: vp.scrollX - dx / vp.zoom, scrollY: vp.scrollY - dy / vp.zoom });
      }
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  // ---------- element creation ----------

  const newElement = (type: ElementType, x: number, y: number): SceneElement => ({
    ...style,
    id: randomId(),
    type,
    x,
    y,
    width: 0,
    height: 0,
    seed: randomSeed(),
    version: 1,
    ...(type === "line" || type === "arrow"
      ? { points: [[0, 0], [0, 0]] as Point[] }
      : type === "freedraw"
        ? { points: [[0, 0]] as Point[] }
        : {}),
    ...(type === "text" ? { text: "", backgroundColor: "transparent" } : {}),
    ...(type === "sticky"
      ? { backgroundColor: stickyColor, fillStyle: "solid" as const, strokeStyle: "solid" as const, strokeColor: style.strokeColor }
      : {}),
  });

  const startTextEditing = (el: SceneElement, isNew: boolean) => {
    snapshot.current = elementsRef.current;
    if (isNew) setElements([...elementsRef.current, el]);
    setSelected(new Set([el.id]));
    setEditingId(el.id);
  };

  const finishTextEditing = () => {
    const id = editingId;
    if (!id) return;
    setEditingId(null);
    const before = snapshot.current;
    snapshot.current = null;
    const el = elementsRef.current.find((e) => e.id === id);
    if (!el) return;
    if (isContainer(el)) {
      // an empty label just removes the label, never the shape
      if (!el.text?.trim() && el.text !== undefined) {
        setElements(elementsRef.current.map((e) => (e.id === id ? { ...e, text: undefined, version: e.version + 1 } : e)));
      }
      if (before && before !== elementsRef.current) pushHistory(before);
      return;
    }
    if (!el.text?.trim()) {
      setElements(elementsRef.current.filter((e) => e.id !== id));
      setSelected(new Set());
      // only record if the element existed before editing started
      if (before && before.some((e) => e.id === id)) pushHistory(before);
      if (!toolLocked) setTool("select");
      return;
    }
    if (before && before !== elementsRef.current) pushHistory(before);
    if (!toolLocked) setTool("select");
  };

  useEffect(() => {
    if (editingId) {
      const ta = textareaRef.current;
      if (ta) {
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
      }
    }
  }, [editingId]);

  // ---------- pointer handling ----------

  const scenePoint = (e: { clientX: number; clientY: number }) =>
    screenToScene(e.clientX, e.clientY, viewportRef.current);

  const tolerance = () => 8 / viewportRef.current.zoom;

  /** The end point of a single selected line/arrow under the pointer, if any. */
  const getEndpointAt = (selected: SceneElement[], p: Point) => {
    if (selected.length !== 1 || !isConnector(selected[0])) return null;
    const el = selected[0];
    const pts = el.points ?? [];
    const r = 10 / viewportRef.current.zoom;
    // a curve's middle handle bends it
    for (const index of isCurved(el) ? [pts.length - 1, 0, 1] : [pts.length - 1, 0]) {
      const [px, py] = pts[index];
      if (Math.hypot(p[0] - (el.x + px), p[1] - (el.y + py)) <= r) return { id: el.id, index };
    }
    return null;
  };

  /** Shape an arrow end at `p` would attach to (ignores the arrow itself). */
  const bindCandidate = (p: Point, selfId: string) => {
    const els = elementsRef.current.filter((e) => e.id !== selfId);
    return getBindableAt(els, p, 4 / viewportRef.current.zoom);
  };

  // ---------- snapping ----------

  /** Starts a snapping session for a drag that moves or reshapes `movingIds`. */
  const beginSnap = (movingIds: Set<string>) => {
    if (!snapToObjects && !showGrid) {
      snapCtx.current = null;
      return;
    }
    const vp = viewportRef.current;
    const m = 200 / vp.zoom;
    const view: Bounds = {
      x1: -vp.scrollX - m,
      y1: -vp.scrollY - m,
      x2: -vp.scrollX + size.w / vp.zoom + m,
      y2: -vp.scrollY + size.h / vp.zoom + m,
    };
    snapCtx.current = createSnapContext(snapToObjects ? elementsRef.current : [], movingIds, view, showGrid);
  };

  /** Snapping is skipped while Ctrl/⌘ is held. */
  const activeSnap = (e: { ctrlKey: boolean; metaKey: boolean }) =>
    e.ctrlKey || e.metaKey ? null : snapCtx.current;

  const snapThreshold = () => 8 / viewportRef.current.zoom;

  const snapP = (e: { ctrlKey: boolean; metaKey: boolean }, p: Point): Point => {
    const ctx = activeSnap(e);
    if (!ctx) {
      setSnapLines([]);
      return p;
    }
    const r = snapPoint(ctx, p, snapThreshold());
    setSnapLines(r.guides);
    return r.point;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (editingId) {
      textareaRef.current?.blur();
      return;
    }
    setMenuOpen(false);
    if (e.button === 2) return;
    (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
    const p = scenePoint(e);
    const els = elementsRef.current;
    snapshot.current = els;
    setIsInteracting(true);

    if (e.button === 1 || tool === "hand" || spaceDown.current) {
      const vp = viewportRef.current;
      interaction.current = { kind: "pan", sx: e.clientX, sy: e.clientY, scrollX: vp.scrollX, scrollY: vp.scrollY };
      setCursor("grabbing");
      return;
    }

    switch (tool) {
      case "select": {
        const selected = els.filter((el) => selectedRef.current.has(el.id));
        const bounds = getCommonBounds(selected);
        const endpoint = getEndpointAt(selected, p);
        if (endpoint) {
          interaction.current = { kind: "point", id: endpoint.id, index: endpoint.index };
          beginSnap(new Set([endpoint.id]));
          return;
        }
        if (bounds && !(selected.length === 1 && isConnector(selected[0]))) {
          const handle = getHandleAt(bounds, p, viewportRef.current.zoom);
          if (handle) {
            interaction.current = { kind: "resize", handle, bounds, originals: selected };
            beginSnap(new Set(selected.map((s) => s.id)));
            return;
          }
        }
        const hit = getElementAt(els, p, tolerance());
        let sel = selectedRef.current;
        if (hit) {
          // grouped elements are picked up together with the rest of their group
          const members = groupMembers(els, hit);
          if (e.shiftKey) {
            sel = new Set(sel);
            const remove = sel.has(hit.id);
            for (const id of members) {
              if (remove) sel.delete(id);
              else sel.add(id);
            }
          } else if (!sel.has(hit.id)) {
            sel = new Set(members);
          }
          setSelected(sel);
          if (sel.has(hit.id)) {
            let originals = els.filter((el) => sel.has(el.id));
            if (e.altKey) {
              // Alt+drag duplicates the selection
              const copies = cloneElements(originals, 0, 0);
              setElements([...els, ...copies]);
              originals = copies;
              setSelected(new Set(copies.map((c) => c.id)));
            }
            interaction.current = { kind: "move", origin: p, originals };
            beginSnap(new Set(originals.map((o) => o.id)));
          } else {
            interaction.current = { kind: "none" };
          }
          return;
        }
        // clicking inside the bounding box of a multi-selection drags it
        if (bounds && !e.shiftKey && selected.length > 1 && boundsContain(bounds, { x1: p[0], y1: p[1], x2: p[0], y2: p[1] })) {
          interaction.current = { kind: "move", origin: p, originals: selected };
          beginSnap(new Set(selected.map((s) => s.id)));
          return;
        }
        const base = e.shiftKey ? new Set(sel) : new Set<string>();
        setSelected(base);
        interaction.current = { kind: "marquee", origin: p, base };
        return;
      }
      case "eraser": {
        interaction.current = { kind: "erase", last: p };
        eraseAlong(p, p);
        return;
      }
      case "text": {
        const el = newElement("text", p[0], p[1] - (style.fontSize * LINE_HEIGHT) / 2);
        Object.assign(el, measureText("", el.fontSize, el.fontFamily));
        interaction.current = { kind: "none" };
        // keep the canvas from taking focus away from the new textarea
        e.preventDefault();
        startTextEditing(el, true);
        return;
      }
      default: {
        let origin = p;
        const startBinding = tool === "arrow" || tool === "line" ? getBindableAt(els, p, 0)?.id ?? null : null;
        if (tool !== "freedraw") {
          beginSnap(new Set());
          if (!startBinding) origin = snapP(e, p);
        }
        const el = newElement(tool, origin[0], origin[1]);
        if (tool === "arrow" || tool === "line") el.startBinding = startBinding;
        setElements([...els, el]);
        setSelected(new Set());
        interaction.current = { kind: "create", id: el.id, origin };
      }
    }
  };

  const eraseAlong = (a: Point, b: Point) => {
    const tol = tolerance();
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (tol / 2)));
    let changed = false;
    const next = new Set(erasingIdsRef.current);
    for (const el of elementsRef.current) {
      if (next.has(el.id)) continue;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const pt: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        if (hitTest(el, pt, tol)) {
          next.add(el.id);
          changed = true;
          break;
        }
      }
    }
    if (changed) {
      erasingIdsRef.current = next;
      setErasingIds(next);
    }
  };
  const erasingIdsRef = useRef<Set<string>>(new Set());

  const updateHoverCursor = (p: Point) => {
    if (spaceDown.current || tool === "hand") return setCursor("grab");
    if (tool === "text") return setCursor("text");
    if (tool !== "select") return setCursor("crosshair");
    const els = elementsRef.current;
    const selected = els.filter((el) => selectedRef.current.has(el.id));
    if (getEndpointAt(selected, p)) return setCursor("pointer");
    const bounds = getCommonBounds(selected);
    if (bounds && !(selected.length === 1 && isConnector(selected[0]))) {
      const handle = getHandleAt(bounds, p, viewportRef.current.zoom);
      if (handle) return setCursor(HANDLE_CURSORS[handle]);
    }
    setCursor(getElementAt(els, p, tolerance()) ? "move" : "default");
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    lastPointer.current = [e.clientX, e.clientY];
    let p = scenePoint(e);
    const it = interaction.current;
    const els = elementsRef.current;

    switch (it.kind) {
      case "none":
        updateHoverCursor(p);
        return;
      case "pan": {
        const vp = viewportRef.current;
        setViewport({
          ...vp,
          scrollX: it.scrollX + (e.clientX - it.sx) / vp.zoom,
          scrollY: it.scrollY + (e.clientY - it.sy) / vp.zoom,
        });
        return;
      }
      case "create": {
        const [ox, oy] = it.origin;
        const creating = els.find((el) => el.id === it.id);
        if (creating && creating.type !== "freedraw") {
          // arrows that are about to attach don't snap: the attachment decides where they end
          const attaching = isConnector(creating) && !e.shiftKey && bindCandidate(p, creating.id);
          if (attaching || (isConnector(creating) && e.shiftKey)) setSnapLines([]);
          else p = snapP(e, p);
        }
        setElements(
          els.map((el) => {
            if (el.id !== it.id) return el;
            let dx = p[0] - ox;
            let dy = p[1] - oy;
            if (el.type === "freedraw") {
              const pts = el.points ?? [];
              const last = pts[pts.length - 1];
              if (last && Math.hypot(dx - last[0], dy - last[1]) < 1 / viewportRef.current.zoom) return el;
              return syncLinearSize({ ...el, points: [...pts, [dx, dy]], version: el.version + 1 });
            }
            if (el.type === "line" || el.type === "arrow") {
              if (e.shiftKey) [dx, dy] = snapAngle(dx, dy);
              const target = bindCandidate([ox + dx, oy + dy], el.id);
              const endBinding = target && target.id !== el.startBinding ? target.id : null;
              setBindTargetId(endBinding);
              // the start is re-routed by updateBindings, so restore the raw origin first
              return syncLinearSize({
                ...el,
                x: ox,
                y: oy,
                points: el.arrowType === "curved" ? [[0, 0], defaultBow([0, 0], [dx, dy]), [dx, dy]] : [[0, 0], [dx, dy]],
                endBinding,
                version: el.version + 1,
              });
            }
            if (e.shiftKey) {
              const s = Math.max(Math.abs(dx), Math.abs(dy));
              dx = Math.sign(dx || 1) * s;
              dy = Math.sign(dy || 1) * s;
            }
            return {
              ...el,
              x: Math.min(ox, ox + dx),
              y: Math.min(oy, oy + dy),
              width: Math.abs(dx),
              height: Math.abs(dy),
              version: el.version + 1,
            };
          }),
        );
        return;
      }
      case "move": {
        let dx = p[0] - it.origin[0];
        let dy = p[1] - it.origin[1];
        const ctx = activeSnap(e);
        const ob = ctx ? getCommonBounds(it.originals) : null;
        if (ctx && ob) {
          const r = snapBox(ctx, { x1: ob.x1 + dx, y1: ob.y1 + dy, x2: ob.x2 + dx, y2: ob.y2 + dy }, snapThreshold());
          dx += r.dx;
          dy += r.dy;
          setSnapLines(r.guides);
        } else setSnapLines([]);
        const movingIds = new Set(it.originals.map((o) => o.id));
        const moved = new Map(
          it.originals.map((o) => [o.id, translateElement(detachFromStatic(o, movingIds), dx, dy)]),
        );
        setElements(els.map((el) => moved.get(el.id) ?? el));
        return;
      }
      case "resize": {
        p = snapP(e, p);
        const resizingIds = new Set(it.originals.map((o) => o.id));
        const resized = new Map(
          resizeElements(it.originals, it.bounds, it.handle, p, e.shiftKey).map((r) => [
            r.id,
            detachFromStatic(r, resizingIds),
          ]),
        );
        setElements(els.map((el) => resized.get(el.id) ?? el));
        return;
      }
      case "marquee": {
        const m: Bounds = {
          x1: Math.min(it.origin[0], p[0]),
          y1: Math.min(it.origin[1], p[1]),
          x2: Math.max(it.origin[0], p[0]),
          y2: Math.max(it.origin[1], p[1]),
        };
        setMarquee(m);
        const next = new Set(it.base);
        for (const el of els) if (boundsContain(m, getElementBounds(el))) next.add(el.id);
        setSelected(expandToGroups(els, next));
        return;
      }
      case "erase": {
        eraseAlong(it.last, p);
        it.last = p;
        return;
      }
      case "point": {
        setElements(
          els.map((el) => {
            if (el.id !== it.id || !el.points) return el;
            const pts = el.points.map(([px, py]) => [el.x + px, el.y + py] as Point);
            if (it.index !== 0 && it.index !== pts.length - 1) {
              // a curve's control point: no attaching, just (optionally snapped) movement
              pts[it.index] = snapP(e, p);
              const [ox, oy] = pts[0];
              return syncLinearSize({
                ...el,
                x: ox,
                y: oy,
                points: pts.map(([px, py]) => [px - ox, py - oy] as Point),
                version: el.version + 1,
              });
            }
            const other = pts[it.index === 0 ? pts.length - 1 : 0];
            let target: Point = p;
            if (e.shiftKey) {
              const [sx, sy] = snapAngle(p[0] - other[0], p[1] - other[1]);
              target = [other[0] + sx, other[1] + sy];
            }
            const candidate = bindCandidate(target, el.id);
            if (!candidate && !e.shiftKey) target = snapP(e, target);
            else setSnapLines([]);
            pts[it.index] = target;
            const otherBinding = it.index === 0 ? el.endBinding : el.startBinding;
            const binding = candidate && candidate.id !== otherBinding ? candidate.id : null;
            setBindTargetId(binding);
            const [ox, oy] = pts[0];
            return syncLinearSize({
              ...el,
              x: ox,
              y: oy,
              points: pts.map(([px, py]) => [px - ox, py - oy] as Point),
              ...(it.index === 0 ? { startBinding: binding } : { endBinding: binding }),
              version: el.version + 1,
            });
          }),
        );
        return;
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const it = interaction.current;
    interaction.current = { kind: "none" };
    setIsInteracting(false);
    snapCtx.current = null;
    setSnapLines([]);
    const before = snapshot.current;
    snapshot.current = null;
    const els = elementsRef.current;

    switch (it.kind) {
      case "pan":
        updateHoverCursor(scenePoint(e));
        break;
      case "create": {
        setBindTargetId(null);
        const el = els.find((x) => x.id === it.id);
        if (!el) break;
        const up = scenePoint(e);
        const tiny =
          el.type === "freedraw"
            ? false
            : isConnector(el)
              ? Math.hypot(up[0] - it.origin[0], up[1] - it.origin[1]) < 3
              : el.width < 3 && el.height < 3;
        if (el.type === "sticky") {
          // a click places a standard-size note centred on the pointer
          const placed = tiny
            ? { ...el, x: it.origin[0] - STICKY_SIZE / 2, y: it.origin[1] - STICKY_SIZE / 2, width: STICKY_SIZE, height: STICKY_SIZE, version: el.version + 1 }
            : { ...el, width: Math.max(el.width, 40), height: Math.max(el.height, 40) };
          setElements(els.map((x) => (x.id === el.id ? placed : x)));
          if (before) pushHistory(before);
          if (!toolLocked) setTool("select");
          startTextEditing(placed, false);
          break;
        }
        if (tiny) {
          setElements(els.filter((x) => x.id !== it.id));
          break;
        }
        if (before) pushHistory(before);
        if (el.type !== "freedraw") {
          setSelected(new Set([el.id]));
          if (!toolLocked) setTool("select");
        }
        break;
      }
      case "erase": {
        const ids = erasingIdsRef.current;
        if (ids.size) {
          commit(els.filter((el) => !ids.has(el.id)));
          setSelected(new Set([...selectedRef.current].filter((id) => !ids.has(id))));
        }
        erasingIdsRef.current = new Set();
        setErasingIds(new Set());
        break;
      }
      case "marquee":
        setMarquee(null);
        break;
      case "point":
        setBindTargetId(null);
        if (before && before !== els) pushHistory(before);
        break;
      case "move":
      case "resize":
        if (before && before !== els) pushHistory(before);
        break;
    }
  };

  const onDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool !== "select" && tool !== "text") return;
    const p = scenePoint(e);
    const hit = getElementAt(elementsRef.current, p, tolerance());
    // double-clicking inside a shape (even an unfilled one) edits its label
    const container = hit && isContainer(hit) ? hit : getBindableAt(elementsRef.current, p, 0);
    if (hit?.type === "text") {
      startTextEditing(hit, false);
    } else if (container && isContainer(container)) {
      startTextEditing(container, false);
    } else if (!hit) {
      const el = newElement("text", p[0], p[1] - (style.fontSize * LINE_HEIGHT) / 2);
      Object.assign(el, measureText("", el.fontSize, el.fontFamily));
      startTextEditing(el, true);
    }
  };

  // ---------- actions ----------

  const selectedElements = elements.filter((el) => selectedIds.has(el.id));

  const deleteSelected = () => {
    if (!selectedRef.current.size) return;
    commit(elementsRef.current.filter((el) => !selectedRef.current.has(el.id)));
    setSelected(new Set());
  };

  // ---------- flowchart quick-add ----------

  /** The one selected shape that can grow a flowchart, if any. */
  const flowSource = () => {
    const sel = elementsRef.current.filter((el) => selectedRef.current.has(el.id));
    return sel.length === 1 && isContainer(sel[0]) ? sel[0] : null;
  };

  /**
   * Adds a copy of the selected shape next to it in `dir`, connected by an elbow arrow,
   * then starts editing the new shape's label. Siblings are stacked so they don't overlap.
   */
  const quickAdd = (dir: Direction) => {
    const src = flowSource();
    if (!src) return;
    const gap = 80;
    const horizontal = dir === "left" || dir === "right";
    let x = dir === "right" ? src.x + src.width + gap : dir === "left" ? src.x - gap - src.width : src.x;
    let y = dir === "down" ? src.y + src.height + gap : dir === "up" ? src.y - gap - src.height : src.y;
    const els = elementsRef.current;
    const overlaps = (cx: number, cy: number) =>
      els.some((el) => {
        if (isConnector(el)) return false;
        const b = getElementBounds(el);
        const m = 16;
        return cx < b.x2 + m && cx + src.width > b.x1 - m && cy < b.y2 + m && cy + src.height > b.y1 - m;
      });
    // try the spot in line first, then alternate either side of it
    const step = horizontal ? src.height + 40 : src.width + 40;
    const baseX = x, baseY = y;
    for (let i = 1; i < 12 && overlaps(x, y); i++) {
      const offset = Math.ceil(i / 2) * step * (i % 2 ? 1 : -1);
      x = horizontal ? baseX : baseX + offset;
      y = horizontal ? baseY + offset : baseY;
    }
    const shape: SceneElement = {
      ...src,
      id: randomId(),
      seed: randomSeed(),
      x,
      y,
      text: undefined,
      groupIds: undefined,
      version: 1,
    };
    const arrow: SceneElement = {
      ...newElement("arrow", src.x + src.width / 2, src.y + src.height / 2),
      strokeColor: src.strokeColor,
      strokeWidth: src.strokeWidth,
      strokeStyle: "solid",
      roughness: src.roughness,
      arrowType: "elbow",
      startBinding: src.id,
      endBinding: shape.id,
    };
    commit([...els, shape, arrow]);
    startTextEditing(elementsRef.current.find((e) => e.id === shape.id)!, false);
  };

  /** Moves the selection to the connected shape that lies in `dir`. */
  const navigateFlow = (dir: Direction) => {
    const src = flowSource();
    if (!src) return;
    const els = elementsRef.current;
    const byId = new Map(els.map((e) => [e.id, e]));
    const cx = src.x + src.width / 2, cy = src.y + src.height / 2;
    let best: SceneElement | null = null;
    let bestDist = Infinity;
    for (const el of els) {
      if (!isConnector(el)) continue;
      const otherId =
        el.startBinding === src.id ? el.endBinding : el.endBinding === src.id ? el.startBinding : null;
      const other = otherId ? byId.get(otherId) : undefined;
      if (!other) continue;
      const dx = other.x + other.width / 2 - cx;
      const dy = other.y + other.height / 2 - cy;
      const inDir =
        dir === "right" ? dx > Math.abs(dy) * 0.5 :
        dir === "left" ? -dx > Math.abs(dy) * 0.5 :
        dir === "down" ? dy > Math.abs(dx) * 0.5 : -dy > Math.abs(dx) * 0.5;
      const dist = Math.hypot(dx, dy);
      if (inDir && dist < bestDist) {
        best = other;
        bestDist = dist;
      }
    }
    if (best) {
      setSelected(new Set([best.id]));
      announce(describeElement(best, byId));
    }
  };

  /**
   * Tab / Shift+Tab on the canvas: select the next or previous element (groups as one),
   * scroll it into view and announce it. Returns false past either end, so focus can
   * leave the canvas instead of being trapped.
   */
  const focusStep = (dir: 1 | -1): boolean => {
    const els = elementsRef.current;
    const stops = navigationStops(els);
    if (!stops.length) return false;
    const sel = selectedRef.current;
    let current = -1;
    if (sel.size) current = stops.findIndex((st) => st.ids.some((id) => sel.has(id)));
    const next = current === -1 ? (dir === 1 ? 0 : stops.length - 1) : current + dir;
    if (next < 0 || next >= stops.length) {
      setSelected(new Set());
      return false;
    }
    const stop = stops[next];
    setTool("select");
    setSelected(new Set(stop.ids));
    const b = getCommonBounds(els.filter((e) => stop.ids.includes(e.id))) ?? getElementBounds(stop.lead);
    const vp = viewportRef.current;
    const [sx1, sy1] = sceneToScreen(b.x1, b.y1, vp);
    const [sx2, sy2] = sceneToScreen(b.x2, b.y2, vp);
    if (sx1 < 0 || sy1 < 0 || sx2 > size.w || sy2 > size.h) {
      setViewport({ zoom: vp.zoom, scrollX: size.w / 2 / vp.zoom - (b.x1 + b.x2) / 2, scrollY: size.h / 2 / vp.zoom - (b.y1 + b.y2) / 2 });
    }
    announce(describeStop(stop, next, stops.length, new Map(els.map((e) => [e.id, e]))));
    return true;
  };

  const duplicateSelected = () => {
    const sel = elementsRef.current.filter((el) => selectedRef.current.has(el.id));
    if (!sel.length) return;
    const copies = cloneElements(sel, 16, 16);
    commit([...elementsRef.current, ...copies]);
    setSelected(new Set(copies.map((c) => c.id)));
  };

  const copySelected = async (cut = false) => {
    const sel = elementsRef.current.filter((el) => selectedRef.current.has(el.id));
    if (!sel.length) return;
    clipboard.current = sel;
    try {
      await navigator.clipboard.writeText(JSON.stringify({ type: CLIPBOARD_TYPE, elements: sel }));
    } catch {
      /* clipboard permissions may be denied; internal clipboard still works */
    }
    if (cut) deleteSelected();
  };

  const pasteElements = (source: SceneElement[]) => {
    const b = getCommonBounds(source);
    if (!b) return;
    const [cx, cy] = screenToScene(lastPointer.current[0], lastPointer.current[1], viewportRef.current);
    const copies = cloneElements(source, cx - (b.x1 + b.x2) / 2, cy - (b.y1 + b.y2) / 2);
    commit([...elementsRef.current, ...copies]);
    setSelected(new Set(copies.map((c) => c.id)));
    setTool("select");
  };

  const pasteText = (raw: string) => {
    const text = raw.slice(0, MAX_PASTED_TEXT);
    const [x, y] = screenToScene(lastPointer.current[0], lastPointer.current[1], viewportRef.current);
    const el = { ...newElement("text", x, y), text, ...measureText(text, style.fontSize, style.fontFamily) };
    commit([...elementsRef.current, el]);
    setSelected(new Set([el.id]));
  };

  const reorder = (mode: "front" | "forward" | "backward" | "back") => {
    const els = [...elementsRef.current];
    const sel = selectedRef.current;
    if (!sel.size) return;
    let next: SceneElement[];
    if (mode === "front") next = [...els.filter((e) => !sel.has(e.id)), ...els.filter((e) => sel.has(e.id))];
    else if (mode === "back") next = [...els.filter((e) => sel.has(e.id)), ...els.filter((e) => !sel.has(e.id))];
    else {
      next = els;
      if (mode === "forward") {
        for (let i = next.length - 2; i >= 0; i--) {
          if (sel.has(next[i].id) && !sel.has(next[i + 1].id)) [next[i], next[i + 1]] = [next[i + 1], next[i]];
        }
      } else {
        for (let i = 1; i < next.length; i++) {
          if (sel.has(next[i].id) && !sel.has(next[i - 1].id)) [next[i], next[i - 1]] = [next[i - 1], next[i]];
        }
      }
    }
    commit(next);
  };

  const changeStyle = (patch: Partial<StyleProps>) => {
    const sel = selectedRef.current;
    const chosen = elementsRef.current.filter((el) => sel.has(el.id));
    // sticky notes keep their own colour, so picking one doesn't fill the next rectangle
    const stickyOnly = chosen.length ? chosen.every((el) => el.type === "sticky") : tool === "sticky";
    const { backgroundColor, ...rest } = patch;
    if (stickyOnly && backgroundColor) setStickyColor(backgroundColor);
    setStyle((s) => ({ ...s, ...(stickyOnly ? rest : patch) }));
    if (!sel.size) return;
    commit(
      elementsRef.current.map((el) => {
        if (!sel.has(el.id)) return el;
        const next = { ...el, ...patch, version: el.version + 1 };
        if (el.type === "text") {
          next.backgroundColor = "transparent";
          if (patch.fontSize || patch.fontFamily) Object.assign(next, measureText(el.text ?? "", next.fontSize, next.fontFamily));
        }
        if (isContainer(el) && el.text && (patch.fontSize || patch.fontFamily)) return applyLabel(next, el.text);
        return next;
      }),
    );
  };

  const nudge = (dx: number, dy: number) => {
    const sel = selectedRef.current;
    if (!sel.size) return;
    commit(
      elementsRef.current.map((el) => (sel.has(el.id) ? translateElement(detachFromStatic(el, sel), dx, dy) : el)),
    );
  };

  // ---------- grouping & alignment ----------

  const groupSelected = () => {
    const sel = selectedRef.current;
    if (selectionUnits(elementsRef.current, sel).length < 2) return;
    commit(groupSelection(elementsRef.current, sel));
  };

  const ungroupSelected = () => {
    const sel = selectedRef.current;
    if (!elementsRef.current.some((el) => sel.has(el.id) && el.groupIds?.length)) return;
    commit(ungroupSelection(elementsRef.current, sel));
  };

  const align = (mode: AlignMode) => {
    const next = alignSelection(elementsRef.current, selectedRef.current, mode);
    if (next !== elementsRef.current) commit(next);
  };

  const distribute = (mode: DistributeMode) => {
    const next = distributeSelection(elementsRef.current, selectedRef.current, mode);
    if (next !== elementsRef.current) commit(next);
  };

  const arrangeGrid = () => {
    const next = arrangeInGrid(elementsRef.current, selectedRef.current);
    if (next !== elementsRef.current) commit(next);
  };

  const clearCanvas = () => {
    if (!elementsRef.current.length) return;
    if (!window.confirm("Clear the whole canvas? You can undo this.")) return;
    commit([]);
    setSelected(new Set());
    setMenuOpen(false);
  };

  const saveToFile = () => {
    const data = { type: FILE_TYPE, version: 1, source: window.location.origin, elements: elementsRef.current };
    download(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), "drawing.sketchboard.json");
    setMenuOpen(false);
  };

  const openFile = async (file: File) => {
    if (file.size > MAX_FILE_BYTES) {
      showToast("That file is too large to open (over 50 MB)");
      return;
    }
    try {
      const data = JSON.parse(await file.text());
      const raw = Array.isArray(data) ? data : data?.elements;
      if (!Array.isArray(raw)) throw new Error("bad file");
      const { elements: els, dropped } = sanitizeScene(raw);
      if (!els.length && raw.length) throw new Error("bad file");
      commit(els);
      setSelected(new Set());
      setTimeout(zoomToFit);
      showToast(
        `Loaded ${els.length} element${els.length === 1 ? "" : "s"}` +
          (dropped ? ` · skipped ${dropped} that couldn't be read` : ""),
      );
    } catch {
      showToast("Couldn't open that file");
    }
  };

  /** The selection if there is one, otherwise the whole scene. */
  const exportTargets = () => {
    const sel = elementsRef.current.filter((el) => selectedRef.current.has(el.id));
    return sel.length ? sel : elementsRef.current;
  };
  const exportBackground = () => (transparentExport ? null : "#ffffff");

  const exportPng = async () => {
    setMenuOpen(false);
    const blob = await exportToPngBlob(exportTargets(), 2, 24, exportBackground());
    if (!blob) return showToast("Nothing to export yet");
    download(blob, "drawing.png");
  };

  const exportSvg = () => {
    setMenuOpen(false);
    const svg = exportToSvg(exportTargets(), { background: exportBackground() });
    if (!svg) return showToast("Nothing to export yet");
    download(new Blob([svg], { type: "image/svg+xml" }), "drawing.svg");
  };

  const copyAsPng = async () => {
    setMenuOpen(false);
    const targets = exportTargets();
    if (!targets.length) return showToast("Nothing to copy yet");
    if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
      return showToast("This browser can't copy images · use Export PNG instead");
    }
    try {
      // pass a promise so Safari keeps the user gesture while the image renders
      const blob = exportToPngBlob(targets, 2, 24, exportBackground()).then((b) => {
        if (!b) throw new Error("empty");
        return b;
      });
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      showToast("Copied as PNG");
    } catch {
      showToast("Couldn't copy the image · use Export PNG instead");
    }
  };

  const toggleSnap = () => {
    setSnapToObjects(!snapToObjects);
    showToast(snapToObjects ? "Snapping off" : "Snapping on · hold Ctrl/⌘ to skip it");
  };

  const selectTool = (t: Tool) => {
    setTool(t);
    if (t !== "select") setSelected(new Set());
    setCursor(t === "hand" ? "grab" : t === "text" ? "text" : t === "select" ? "default" : "crosshair");
  };

  // ---------- clean / hand-drawn style ----------

  /** Restyles the selection, or the whole board when nothing is selected. */
  const setBoardStyle = (clean: boolean) => {
    const sel = selectedRef.current;
    const all = sel.size === 0;
    if (!elementsRef.current.length) return;
    const patch = (el: SceneElement): SceneElement => {
      const next: SceneElement = {
        ...el,
        roughness: clean ? 0 : 1,
        fontFamily: clean ? "normal" : "hand",
        version: el.version + 1,
      };
      if (clean && el.fillStyle !== "solid" && el.backgroundColor !== "transparent") next.fillStyle = "solid";
      if (el.type === "text") Object.assign(next, measureText(el.text ?? "", next.fontSize, next.fontFamily));
      if (isContainer(el) && el.text) return applyLabel(next, el.text);
      return next;
    };
    commit(elementsRef.current.map((el) => (all || sel.has(el.id) ? patch(el) : el)));
    setStyle((st) => ({ ...st, roughness: clean ? 0 : 1, fontFamily: clean ? "normal" : "hand" }));
    showToast(`${all ? "Whole board" : "Selection"} switched to ${clean ? "clean" : "hand-drawn"} style`);
  };

  // ---------- command palette & find ----------

  /** Selects an element and scrolls it into the middle of the screen. */
  const jumpTo = (el: SceneElement) => {
    const b = getElementBounds(el);
    const { zoom } = viewportRef.current;
    setViewport({ zoom, scrollX: size.w / 2 / zoom - (b.x1 + b.x2) / 2, scrollY: size.h / 2 / zoom - (b.y1 + b.y2) / 2 });
    setTool("select");
    setSelected(new Set([el.id]));
  };

  const openPalette = (mode: "commands" | "find") => {
    setMenuOpen(false);
    setHelpOpen(false);
    setPaletteMode(mode);
  };

  // ---------- keyboard & clipboard ----------

  const editText = (el: SceneElement) => startTextEditing(el, false);
  const actions = { openPalette, undo, redo, deleteSelected, duplicateSelected, copySelected, pasteElements, pasteText, nudge, selectTool, reorder, zoomToFit, zoomAt, editText, quickAdd, navigateFlow, flowSource, groupSelected, ungroupSelected, align, distribute, arrangeGrid, toggleSnap, copyAsPng, focusStep };
  const latest = useRef(actions);
  latest.current = actions;

  useEffect(() => {
    const isTyping = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const a = latest.current;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (key === "tab" && !mod && !e.altKey) {
        // only while the canvas (or nothing) has focus, so Tab still moves through the UI
        const active = document.activeElement;
        if (active !== canvasRef.current && active !== document.body) return;
        if (a.focusStep(e.shiftKey ? -1 : 1)) {
          e.preventDefault();
          canvasRef.current?.focus();
        }
        return;
      }
      if (key === " " && !spaceDown.current) {
        spaceDown.current = true;
        setCursor("grab");
        e.preventDefault();
        return;
      }
      if (mod) {
        if (key === "z") { e.preventDefault(); if (e.shiftKey) a.redo(); else a.undo(); }
        else if (key === "y") { e.preventDefault(); a.redo(); }
        else if (key === "d") { e.preventDefault(); a.duplicateSelected(); }
        else if (key === "a") { e.preventDefault(); setSelected(new Set(elementsRef.current.map((el) => el.id))); setTool("select"); }
        else if (key === "c") a.copySelected();
        else if (key === "x") a.copySelected(true);
        else if (key === "=" || key === "+") { e.preventDefault(); a.zoomAt([window.innerWidth / 2, window.innerHeight / 2], viewportRef.current.zoom * 1.2); }
        else if (key === "-") { e.preventDefault(); a.zoomAt([window.innerWidth / 2, window.innerHeight / 2], viewportRef.current.zoom / 1.2); }
        else if (key === "0") { e.preventDefault(); a.zoomAt([window.innerWidth / 2, window.innerHeight / 2], 1); }
        else if (e.code === "BracketRight") { e.preventDefault(); a.reorder(e.shiftKey ? "front" : "forward"); }
        else if (e.code === "BracketLeft") { e.preventDefault(); a.reorder(e.shiftKey ? "back" : "backward"); }
        else if (key === "k") { e.preventDefault(); a.openPalette("commands"); }
        else if (e.code === "Quote") { e.preventDefault(); setShowGrid((v) => !v); }
        else if (key === "f") { e.preventDefault(); a.openPalette("find"); }
        else if (key === "g") { e.preventDefault(); if (e.shiftKey) a.ungroupSelected(); else a.groupSelected(); }
        else if (e.shiftKey && ALIGN_KEYS[key]) { e.preventDefault(); a.align(ALIGN_KEYS[key]); }
        else if (DIRECTION_KEYS[key] && a.flowSource()) { e.preventDefault(); a.quickAdd(DIRECTION_KEYS[key]); }
        return;
      }
      if (e.altKey) {
        // e.code, because Alt changes the typed character on macOS
        if (e.code === "KeyH") { e.preventDefault(); a.distribute("horizontal"); return; }
        if (e.code === "KeyV") { e.preventDefault(); a.distribute("vertical"); return; }
        if (e.code === "KeyA") { e.preventDefault(); a.arrangeGrid(); return; }
        if (e.code === "KeyS") { e.preventDefault(); a.toggleSnap(); return; }
        if (e.code === "KeyM") { e.preventDefault(); setShowMinimap((v) => !v); return; }
        if (e.code === "KeyC" && e.shiftKey) { e.preventDefault(); a.copyAsPng(); return; }
        if (DIRECTION_KEYS[key] && a.flowSource()) { e.preventDefault(); a.navigateFlow(DIRECTION_KEYS[key]); }
        return;
      }
      if (key === "delete" || key === "backspace") { e.preventDefault(); a.deleteSelected(); return; }
      if (key === "escape") { setSelected(new Set()); setMenuOpen(false); setHelpOpen(false); a.selectTool("select"); return; }
      if (key === "?" ) { setHelpOpen((v) => !v); return; }
      if (key === "enter") {
        const sel = elementsRef.current.filter((el) => selectedRef.current.has(el.id));
        if (sel.length === 1 && (sel[0].type === "text" || isContainer(sel[0]))) {
          e.preventDefault();
          a.editText(sel[0]);
        }
        return;
      }
      if (e.shiftKey && key === "!") { a.zoomToFit(); return; }
      const step = e.shiftKey ? 10 : 1;
      if (key === "arrowleft") { e.preventDefault(); a.nudge(-step, 0); return; }
      if (key === "arrowright") { e.preventDefault(); a.nudge(step, 0); return; }
      if (key === "arrowup") { e.preventDefault(); a.nudge(0, -step); return; }
      if (key === "arrowdown") { e.preventDefault(); a.nudge(0, step); return; }
      if (key === "q") { setToolLocked((v) => !v); return; }
      const t = TOOLS.find((x) => x.key.toLowerCase() === key || x.num === key);
      if (t) a.selectTool(t.id);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === " ") {
        spaceDown.current = false;
        setCursor("default");
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping(e.target)) return;
      const text = e.clipboardData?.getData("text/plain") ?? "";
      e.preventDefault();
      // a huge clipboard would freeze the tab in JSON.parse and text layout
      if (text.length > MAX_FILE_BYTES) return;
      try {
        const data = JSON.parse(text);
        if (data?.type === CLIPBOARD_TYPE && Array.isArray(data.elements)) {
          const { elements } = sanitizeScene(data.elements);
          if (elements.length) latest.current.pasteElements(elements);
          return;
        }
      } catch {
        /* not our JSON */
      }
      if (text.trim()) latest.current.pasteText(text);
      else if (clipboard.current.length) latest.current.pasteElements(clipboard.current);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("paste", onPaste);
    };
  }, [setSelected]);

  // ---------- render ----------

  const editingEl = editingId ? elements.find((e) => e.id === editingId) : null;
  const quickAddSource =
    tool === "select" && !editingId && !isInteracting && selectedElements.length === 1 && isContainer(selectedElements[0])
      ? selectedElements[0]
      : null;

  /** Positions the text editor over free text, or centred inside a shape for labels. */
  const textEditorStyle = (el: SceneElement): React.CSSProperties => {
    const base: React.CSSProperties = {
      font: fontString(el.fontSize * viewport.zoom, el.fontFamily),
      lineHeight: LINE_HEIGHT,
      color: el.strokeColor,
      opacity: el.opacity / 100,
    };
    if (isContainer(el)) {
      const box = getLabelBox(el);
      const [left, top] = sceneToScreen(box.cx - box.maxWidth / 2, box.cy - box.height / 2, viewport);
      return {
        ...base,
        font: fontString(box.fontSize * viewport.zoom, el.fontFamily),
        left,
        top,
        width: box.maxWidth * viewport.zoom,
        height: box.height * viewport.zoom,
        textAlign: "center",
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
      };
    }
    const [left, top] = sceneToScreen(el.x, el.y, viewport);
    return {
      ...base,
      left,
      top,
      width: (el.width + el.fontSize) * viewport.zoom,
      height: el.height * viewport.zoom,
    };
  };
  const MOD = isMac ? "⌘" : "Ctrl";
  const hasSel = selectedElements.length > 0;
  const paletteCommands: Command[] = paletteMode !== "commands" ? [] : [
    ...TOOLS.map((t) => ({ id: `tool-${t.id}`, section: "Tools", label: `${t.label} tool`, shortcut: t.key, run: () => selectTool(t.id) })),
    { id: "lock", section: "Tools", label: toolLocked ? "Release tool lock" : "Keep tool active after drawing", shortcut: "Q", run: () => setToolLocked((v) => !v) },
    { id: "undo", section: "Edit", label: "Undo", shortcut: `${MOD} Z`, run: undo },
    { id: "redo", section: "Edit", label: "Redo", shortcut: `${MOD} Shift Z`, run: redo },
    { id: "select-all", section: "Edit", label: "Select all", shortcut: `${MOD} A`, run: () => { setTool("select"); setSelected(new Set(elementsRef.current.map((el) => el.id))); } },
    ...(hasSel
      ? [
          { id: "duplicate", section: "Edit", label: "Duplicate selection", shortcut: `${MOD} D`, run: duplicateSelected },
          { id: "delete", section: "Edit", label: "Delete selection", shortcut: "Delete", keywords: "remove", run: deleteSelected },
          { id: "front", section: "Arrange", label: "Bring to front", shortcut: `${MOD} Shift ]`, keywords: "layer order", run: () => reorder("front") },
          { id: "back", section: "Arrange", label: "Send to back", shortcut: `${MOD} Shift [`, keywords: "layer order", run: () => reorder("back") },
          { id: "group", section: "Arrange", label: "Group selection", shortcut: `${MOD} G`, run: groupSelected },
          { id: "ungroup", section: "Arrange", label: "Ungroup", shortcut: `${MOD} Shift G`, run: ungroupSelected },
          { id: "align-left", section: "Arrange", label: "Align left", shortcut: `${MOD} Shift ←`, run: () => align("left") },
          { id: "align-right", section: "Arrange", label: "Align right", shortcut: `${MOD} Shift →`, run: () => align("right") },
          { id: "align-top", section: "Arrange", label: "Align top", shortcut: `${MOD} Shift ↑`, run: () => align("top") },
          { id: "align-bottom", section: "Arrange", label: "Align bottom", shortcut: `${MOD} Shift ↓`, run: () => align("bottom") },
          { id: "align-cx", section: "Arrange", label: "Align centres horizontally", run: () => align("centerX") },
          { id: "align-cy", section: "Arrange", label: "Align centres vertically", run: () => align("centerY") },
          { id: "dist-h", section: "Arrange", label: "Distribute horizontally", shortcut: "Alt H", keywords: "spacing", run: () => distribute("horizontal") },
          { id: "dist-v", section: "Arrange", label: "Distribute vertically", shortcut: "Alt V", keywords: "spacing", run: () => distribute("vertical") },
          { id: "grid-arrange", section: "Arrange", label: "Arrange in a grid", shortcut: "Alt A", keywords: "tidy layout", run: arrangeGrid },
        ]
      : []),
    { id: "clean", section: "Style", label: hasSel ? "Clean style for selection" : "Clean style for whole board", keywords: "architect crisp normal font solid sans", run: () => setBoardStyle(true) },
    { id: "hand", section: "Style", label: hasSel ? "Hand-drawn style for selection" : "Hand-drawn style for whole board", keywords: "sketchy rough artist kalam", run: () => setBoardStyle(false) },
    { id: "font-hand", section: "Style", label: "Font: hand-drawn", run: () => changeStyle({ fontFamily: "hand" }) },
    { id: "font-normal", section: "Style", label: "Font: normal", keywords: "sans serif", run: () => changeStyle({ fontFamily: "normal" }) },
    { id: "font-code", section: "Style", label: "Font: code", keywords: "monospace", run: () => changeStyle({ fontFamily: "code" }) },
    { id: "find", section: "View", label: "Find text on canvas", shortcut: `${MOD} F`, keywords: "search", run: () => setTimeout(() => openPalette("find")) },
    { id: "fit", section: "View", label: "Zoom to fit", shortcut: "Shift 1", run: zoomToFit },
    { id: "zoom-reset", section: "View", label: "Reset zoom to 100%", shortcut: `${MOD} 0`, run: () => zoomAt([size.w / 2, size.h / 2], 1) },
    { id: "theme", section: "View", label: theme === "dark" ? "Light mode" : "Dark mode", keywords: "theme", run: () => setTheme(theme === "dark" ? "light" : "dark") },
    { id: "grid", section: "View", label: showGrid ? "Hide background grid" : "Show background grid", shortcut: `${MOD} '`, keywords: "paper", run: () => setShowGrid((v) => !v) },
    ...GRID_STYLES.map((g) => ({
      id: `paper-${g}`,
      section: "View",
      label: `Paper: ${PAPER_LABELS[g].toLowerCase()}`,
      keywords: "grid background notebook",
      run: () => setPaper(g),
    })),
    { id: "minimap", section: "View", label: showMinimap ? "Hide minimap" : "Show minimap", shortcut: "Alt M", keywords: "overview navigator map", run: () => setShowMinimap((v) => !v) },
    { id: "snap", section: "View", label: snapToObjects ? "Turn off snapping" : "Turn on snapping", shortcut: "Alt S", keywords: "magnet guides", run: toggleSnap },
    { id: "help", section: "View", label: "Help & keyboard shortcuts", shortcut: "?", run: () => setHelpOpen(true) },
    { id: "open", section: "File", label: "Open file…", keywords: "load import", run: () => fileInputRef.current?.click() },
    { id: "save", section: "File", label: "Save to file", keywords: "download json", run: saveToFile },
    { id: "png", section: "File", label: "Export PNG", keywords: "image download", run: exportPng },
    { id: "svg", section: "File", label: "Export SVG", keywords: "vector download", run: exportSvg },
    { id: "copy-png", section: "File", label: "Copy as PNG", shortcut: "Shift Alt C", keywords: "clipboard image", run: copyAsPng },
    { id: "transparent", section: "File", label: transparentExport ? "Export with background" : "Export with transparent background", run: () => setTransparentExport((v) => !v) },
    { id: "clear", section: "File", label: "Clear canvas", keywords: "reset delete all", run: clearCanvas },
  ];

  const showPanel = selectedElements.length > 0 || !["select", "hand", "eraser"].includes(tool);
  const panelTypes: ElementType[] = selectedElements.length
    ? [...new Set(selectedElements.map((e) => e.type))]
    : (["select", "hand", "eraser"].includes(tool) ? [] : [tool as ElementType]);

  return (
    <div className={`app theme-${theme}`}>
      <canvas
        ref={canvasRef}
        className="scene"
        style={{ cursor }}
        tabIndex={0}
        role="application"
        aria-roledescription="whiteboard"
        aria-label={`Drawing canvas, ${elements.length} ${elements.length === 1 ? "element" : "elements"}`}
        aria-describedby="canvas-help"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
      />

      {editingEl && (
        <textarea
          ref={textareaRef}
          autoFocus
          className="text-editor"
          value={editingEl.text ?? ""}
          spellCheck={false}
          wrap={isContainer(editingEl) ? "soft" : "off"}
          style={textEditorStyle(editingEl)}
          onChange={(e) => {
            const text = e.target.value;
            setElements(
              elementsRef.current.map((el) =>
                el.id !== editingEl.id
                  ? el
                  : isContainer(el)
                    ? applyLabel(el, text)
                    : { ...el, text, ...measureText(text, el.fontSize, el.fontFamily), version: el.version + 1 },
              ),
            );
          }}
          onBlur={finishTextEditing}
          onKeyDown={(e) => {
            if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
        />
      )}

      {elements.length === 0 && !editingId && (
        <div className="welcome" aria-hidden="true">
          <div className="welcome-logo">Sketchboard</div>
          <p>Your drawings are saved in your browser.</p>
          <p className="welcome-sub">Pick a tool and start sketching · press <kbd>?</kbd> for shortcuts</p>
        </div>
      )}

      {/* top-left menu */}
      <div className="top-left">
        <button className="island icon-btn" title="Menu" aria-label="Menu" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
          {Icons.menu}
        </button>
        {menuOpen && (
          <div className="island menu" role="menu">
            <button role="menuitem" onClick={() => { fileInputRef.current?.click(); setMenuOpen(false); }}>
              {Icons.open} Open…
            </button>
            <button role="menuitem" onClick={saveToFile}>{Icons.save} Save to file</button>
            <button role="menuitem" onClick={exportPng}>{Icons.image} Export PNG</button>
            <button role="menuitem" onClick={exportSvg}>{Icons.image} Export SVG</button>
            <button role="menuitem" onClick={copyAsPng}>{Icons.clipboard} Copy as PNG</button>
            <label className="menu-check">
              <input type="checkbox" checked={transparentExport} onChange={(e) => setTransparentExport(e.target.checked)} />
              Transparent background
            </label>
            <button role="menuitem" onClick={clearCanvas}>{Icons.trash} Clear canvas</button>
            <hr />
            <button role="menuitem" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
              {theme === "dark" ? Icons.sun : Icons.moon} {theme === "dark" ? "Light mode" : "Dark mode"}
            </button>
            <div className="menu-paper" role="group" aria-label="Paper background">
              <span>{Icons.grid} Paper</span>
              <div className="menu-paper-options">
                <button aria-pressed={!showGrid} className={!showGrid ? "active" : ""} onClick={() => setShowGrid(false)}>Plain</button>
                {GRID_STYLES.map((g) => (
                  <button key={g} aria-pressed={showGrid && gridStyle === g} className={showGrid && gridStyle === g ? "active" : ""} onClick={() => setPaper(g)}>
                    {PAPER_LABELS[g]}
                  </button>
                ))}
              </div>
            </div>
            <button role="menuitem" aria-pressed={showMinimap} onClick={() => { setShowMinimap((v) => !v); setMenuOpen(false); }}>
              {Icons.map} {showMinimap ? "Hide minimap" : "Show minimap"} <kbd className="menu-kbd">Alt M</kbd>
            </button>
            <button role="menuitem" aria-pressed={snapToObjects} onClick={() => { toggleSnap(); setMenuOpen(false); }}>
              {Icons.magnet} {snapToObjects ? "Turn off snapping" : "Turn on snapping"}
            </button>
            <button role="menuitem" onClick={() => openPalette("commands")}>
              {Icons.search} Command palette <kbd className="menu-kbd">{isMac ? "⌘" : "Ctrl"} K</kbd>
            </button>
            <button role="menuitem" onClick={() => openPalette("find")}>
              {Icons.search} Find on canvas <kbd className="menu-kbd">{isMac ? "⌘" : "Ctrl"} F</kbd>
            </button>
            <button role="menuitem" onClick={() => { setHelpOpen(true); setMenuOpen(false); }}>
              {Icons.help} Help & shortcuts
            </button>
            <a role="menuitem" href={REPO_URL} target="_blank" rel="noreferrer">
              {Icons.github} Source on GitHub
            </a>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) openFile(f);
            e.target.value = "";
          }}
        />
      </div>

      {/* toolbar */}
      <div className="toolbar-wrap">
        <div className="island toolbar" role="toolbar" aria-label="Tools">
          <button
            className={`icon-btn lock ${toolLocked ? "active" : ""}`}
            title={`Keep selected tool active after drawing — Q`}
            aria-label="Keep selected tool active after drawing"
            aria-pressed={toolLocked}
            onClick={() => setToolLocked((v) => !v)}
          >
            {toolLocked ? Icons.lock : Icons.unlock}
          </button>
          <span className="divider" />
          {TOOLS.map((t) => (
            <button
              key={t.id}
              className={`icon-btn tool ${tool === t.id ? "active" : ""}`}
              title={`${t.label} — ${t.key}${t.num ? ` or ${t.num}` : ""}`}
              aria-label={t.label}
              aria-pressed={tool === t.id}
              onClick={() => selectTool(t.id)}
            >
              {Icons[t.id as keyof typeof Icons]}
              {t.num && <span className="tool-num">{t.num}</span>}
            </button>
          ))}
        </div>
        {TOOL_HINTS[tool] && !isInteracting && <div className="hint">{TOOL_HINTS[tool]}</div>}
      </div>

      {showPanel && (
        <PropertiesPanel
          types={panelTypes}
          showFontSize={
            tool === "text" ||
            selectedElements.some((el) => el.type === "text" || (isContainer(el) && !!el.text))
          }
          style={selectedElements[0] ?? (tool === "sticky" ? { ...style, backgroundColor: stickyColor } : style)}
          hasSelection={selectedElements.length > 0}
          onChange={changeStyle}
          onReorder={reorder}
          unitCount={selectionUnits(elements, selectedIds).length}
          canUngroup={selectedElements.some((el) => !!el.groupIds?.length)}
          onGroup={groupSelected}
          onUngroup={ungroupSelected}
          onAlign={align}
          onDistribute={distribute}
          onArrangeGrid={arrangeGrid}
          onDuplicate={duplicateSelected}
          onDelete={deleteSelected}
        />
      )}

      {/* bottom-left: zoom + history */}
      <div className="bottom-left">
        <div className="island group">
          <button className="icon-btn" title="Zoom out — Ctrl −" aria-label="Zoom out" onClick={() => zoomAt([size.w / 2, size.h / 2], viewport.zoom / 1.2)}>−</button>
          <button className="zoom-label" title="Reset zoom — Ctrl 0 · Shift+1 to fit" aria-label={`Zoom ${Math.round(viewport.zoom * 100)}%, reset to 100%`} onClick={() => zoomAt([size.w / 2, size.h / 2], 1)}>
            {Math.round(viewport.zoom * 100)}%
          </button>
          <button className="icon-btn" title="Zoom in — Ctrl +" aria-label="Zoom in" onClick={() => zoomAt([size.w / 2, size.h / 2], viewport.zoom * 1.2)}>+</button>
        </div>
        <div className="island group">
          <button className="icon-btn" title="Undo — Ctrl Z" aria-label="Undo" disabled={!historyState.canUndo} onClick={undo}>{Icons.undo}</button>
          <button className="icon-btn" title="Redo — Ctrl Shift Z" aria-label="Redo" disabled={!historyState.canRedo} onClick={redo}>{Icons.redo}</button>
        </div>
      </div>

      {showMinimap && (
        <Minimap
          elements={elements}
          viewport={viewport}
          size={size}
          onNavigate={(x, y) => setViewport((vp) => ({ zoom: vp.zoom, scrollX: size.w / 2 / vp.zoom - x, scrollY: size.h / 2 / vp.zoom - y }))}
        />
      )}

      <div className="bottom-right">
        <button className="island icon-btn" title="Help — ?" aria-label="Help" onClick={() => setHelpOpen(true)}>
          {Icons.help}
        </button>
      </div>

      {quickAddSource && (
        <>
          {(["up", "right", "down", "left"] as Direction[]).map((dir) => {
            const b = getElementBounds(quickAddSource);
            const [x1, y1] = sceneToScreen(b.x1, b.y1, viewport);
            const [x2, y2] = sceneToScreen(b.x2, b.y2, viewport);
            const off = 34;
            const left = dir === "left" ? x1 - off : dir === "right" ? x2 + off : (x1 + x2) / 2;
            const top = dir === "up" ? y1 - off : dir === "down" ? y2 + off : (y1 + y2) / 2;
            const arrow = { up: "↑", right: "→", down: "↓", left: "←" }[dir];
            return (
              <button
                key={dir}
                className="quick-add"
                style={{ left, top }}
                title={`Add connected shape ${dir} — ${isMac ? "⌘" : "Ctrl"} ${arrow}`}
                aria-label={`Add connected shape ${dir}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => quickAdd(dir)}
              >
                +
              </button>
            );
          })}
        </>
      )}

      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
      {paletteMode && (
        <CommandPalette
          key={paletteMode}
          mode={paletteMode}
          commands={paletteCommands}
          elements={elements}
          onJump={jumpTo}
          onClose={() => setPaletteMode(null)}
        />
      )}
      {toast && <div className="toast" aria-hidden="true">{toast}</div>}
      <p id="canvas-help" className="sr-only">
        Press Tab and Shift Tab to move between elements, arrow keys to move the selection, Enter to edit its text,
        Delete to remove it and Escape to clear it. Press question mark for all shortcuts.
      </p>
      <div className="sr-only" aria-live="polite" aria-atomic="true">{liveMessage}</div>
    </div>
  );
}
