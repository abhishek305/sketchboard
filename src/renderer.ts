import rough from "roughjs";
import type { Drawable, Options } from "roughjs/bin/core";
import type { RoughGenerator } from "roughjs/bin/generator";
import type { Bounds, GridStyle, Point, SceneElement, Viewport } from "./types";
import { LINE_HEIGHT } from "./types";
import { outerGroup } from "./groups";
import {
  HANDLE_SIZE,
  SELECTION_PADDING,
  curveSegments,
  drawnPoints,
  isCurved,
  fontString,
  getCommonBounds,
  getElementBounds,
  getHandles,
  getLabelBox,
  isConnector,
  isContainer,
} from "./geometry";

const generator: RoughGenerator = rough.generator();
const cache = new Map<string, { version: number; drawables: Drawable[] }>();

const roughOptions = (el: SceneElement): Options => {
  const dash =
    el.strokeStyle === "dashed"
      ? [12, 8 + el.strokeWidth]
      : el.strokeStyle === "dotted"
        ? [2, 6 + el.strokeWidth]
        : undefined;
  return {
    seed: el.seed,
    stroke: el.strokeColor,
    strokeWidth: el.strokeWidth,
    roughness: el.roughness,
    strokeLineDash: dash,
    // Architect (roughness 0) is the clean style: one crisp stroke, no doubled lines
    disableMultiStroke: el.strokeStyle !== "solid" || el.roughness === 0,
    disableMultiStrokeFill: el.roughness === 0,
    fill: el.backgroundColor !== "transparent" ? el.backgroundColor : undefined,
    fillStyle: el.fillStyle,
    fillWeight: el.strokeWidth / 2,
    hachureGap: el.strokeWidth * 4,
    preserveVertices: true,
  };
};

const arrowHead = (points: Point[], size: number, minDist = 4): [Point, Point, Point] | null => {
  if (points.length < 2) return null;
  const end = points[points.length - 1];
  // walk backwards to find a point far enough away for a stable angle
  let prev = points[points.length - 2];
  for (let i = points.length - 2; i >= 0; i--) {
    prev = points[i];
    if (Math.hypot(end[0] - prev[0], end[1] - prev[1]) > minDist) break;
  }
  const len = Math.hypot(end[0] - prev[0], end[1] - prev[1]);
  if (len < 1) return null;
  const angle = Math.atan2(end[1] - prev[1], end[0] - prev[0]);
  const s = Math.min(size, len * 0.6);
  const spread = Math.PI / 7;
  return [
    [end[0] - s * Math.cos(angle - spread), end[1] - s * Math.sin(angle - spread)],
    end,
    [end[0] - s * Math.cos(angle + spread), end[1] - s * Math.sin(angle + spread)],
  ];
};

export const STICKY_DEFAULT = "#ffec99";

/** SVG path data for a smooth curve through the points. */
const curvePath = (pts: Point[]) => {
  const r = (n: number) => Math.round(n * 100) / 100;
  let d = `M${r(pts[0][0])} ${r(pts[0][1])}`;
  for (const [, b, c, e] of curveSegments(pts)) {
    d += ` C${r(b[0])} ${r(b[1])} ${r(c[0])} ${r(c[1])} ${r(e[0])} ${r(e[1])}`;
  }
  return d;
};

export const buildDrawables = (el: SceneElement): Drawable[] => {
  const o = roughOptions(el);
  const { width: w, height: h } = el;
  switch (el.type) {
    case "rectangle":
      return [generator.rectangle(0, 0, w, h, o)];
    case "diamond":
      return [generator.polygon([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]], o)];
    case "ellipse":
      return [generator.ellipse(w / 2, h / 2, w, h, o)];
    case "sticky": {
      // a soft offset shadow, then the note itself: solid colour, no outline
      const shadow = generator.rectangle(2, 4, w, h, {
        ...o, stroke: "none", fill: "rgba(0, 0, 0, 0.12)", fillStyle: "solid", strokeLineDash: undefined,
      });
      const note = generator.rectangle(0, 0, w, h, {
        ...o, stroke: "none", fill: el.backgroundColor === "transparent" ? STICKY_DEFAULT : el.backgroundColor, fillStyle: "solid", strokeLineDash: undefined,
      });
      return [shadow, note];
    }
    case "line":
    case "arrow": {
      const pts = el.points ?? [];
      const lineOpts = { ...o, fill: undefined };
      const out = [isCurved(el) ? generator.path(curvePath(pts), lineOpts) : generator.linearPath(pts, lineOpts)];
      if (el.type === "arrow") {
        const size = 18 + el.strokeWidth * 2;
        // on a curve, aim the head along the last stretch of the curve, not its final tiny sample
        const head = arrowHead(drawnPoints(el), size, isCurved(el) ? size * 0.7 : 4);
        if (head) {
          out.push(generator.linearPath(head, { ...lineOpts, strokeLineDash: undefined }));
        }
      }
      return out;
    }
    default:
      return [];
  }
};

const getDrawables = (el: SceneElement) => {
  const cached = cache.get(el.id);
  if (cached && cached.version === el.version) return cached.drawables;
  const drawables = buildDrawables(el);
  cache.set(el.id, { version: el.version, drawables });
  return drawables;
};

const drawFreedraw = (ctx: CanvasRenderingContext2D, el: SceneElement) => {
  const pts = el.points ?? [];
  if (!pts.length) return;
  ctx.strokeStyle = el.strokeColor;
  ctx.fillStyle = el.strokeColor;
  ctx.lineWidth = el.strokeWidth * 1.5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0][0], pts[0][1], ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]);
  ctx.stroke();
};

const drawText = (ctx: CanvasRenderingContext2D, el: SceneElement) => {
  ctx.fillStyle = el.strokeColor;
  ctx.font = fontString(el.fontSize, el.fontFamily);
  ctx.textBaseline = "top";
  const lines = (el.text ?? "").split("\n");
  const lh = el.fontSize * LINE_HEIGHT;
  const offset = (lh - el.fontSize) / 2;
  lines.forEach((line, i) => ctx.fillText(line, 0, i * lh + offset));
};

const drawLabel = (ctx: CanvasRenderingContext2D, el: SceneElement) => {
  const { lines, height, fontSize } = getLabelBox(el);
  ctx.fillStyle = el.strokeColor;
  ctx.font = fontString(fontSize, el.fontFamily);
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const lh = fontSize * LINE_HEIGHT;
  const offset = (lh - fontSize) / 2;
  const top = el.height / 2 - height / 2;
  lines.forEach((line, i) => ctx.fillText(line, el.width / 2, top + i * lh + offset));
};

export const drawElement = (
  ctx: CanvasRenderingContext2D,
  rc: ReturnType<typeof rough.canvas>,
  el: SceneElement,
  alpha = 1,
  skipLabel = false,
) => {
  ctx.save();
  ctx.globalAlpha = (el.opacity / 100) * alpha;
  ctx.translate(el.x, el.y);
  if (el.type === "freedraw") drawFreedraw(ctx, el);
  else if (el.type === "text") drawText(ctx, el);
  else for (const d of getDrawables(el)) rc.draw(d);
  if (isContainer(el) && el.text && !skipLabel) drawLabel(ctx, el);
  ctx.restore();
};

const drawGrid = (ctx: CanvasRenderingContext2D, vp: Viewport, w: number, h: number, style: GridStyle) => {
  // zoomed far out, a 20px grid turns into noise: draw every fifth line only
  const size = 20 * vp.zoom < 8 ? 100 : 20;
  const x0 = -vp.scrollX, y0 = -vp.scrollY;
  const x1 = x0 + w / vp.zoom, y1 = y0 + h / vp.zoom;
  const isMajor = (v: number) => Math.round(v / size) % 5 === 0 && size !== 100;
  ctx.save();
  if (style === "dots") {
    // one path per dot size keeps tens of thousands of dots cheap
    const r = Math.max(1.2 / vp.zoom, 0.6);
    const small = new Path2D(), big = new Path2D();
    for (let x = Math.floor(x0 / size) * size; x < x1; x += size) {
      for (let y = Math.floor(y0 / size) * size; y < y1; y += size) {
        if (isMajor(x) && isMajor(y)) big.rect(x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
        else small.rect(x - r, y - r, r * 2, r * 2);
      }
    }
    ctx.fillStyle = "#cfcfcf";
    ctx.fill(small);
    ctx.fillStyle = "#b0b0b0";
    ctx.fill(big);
  } else {
    ctx.lineWidth = 1 / vp.zoom;
    if (style === "grid") {
      for (let x = Math.floor(x0 / size) * size; x < x1; x += size) {
        ctx.strokeStyle = isMajor(x) ? "#dcdcdc" : "#efefef";
        ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
      }
    }
    for (let y = Math.floor(y0 / size) * size; y < y1; y += size) {
      ctx.strokeStyle = style === "lined" ? "#d6e4f0" : isMajor(y) ? "#dcdcdc" : "#efefef";
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    }
  }
  ctx.restore();
};

const SELECTION_COLOR = "#6965db";
const SNAP_COLOR = "#e8590c";

export interface RenderState {
  elements: SceneElement[];
  selectedIds: Set<string>;
  viewport: Viewport;
  marquee: Bounds | null;
  editingId: string | null;
  erasingIds: Set<string>;
  showGrid: boolean;
  gridStyle?: GridStyle;
  hideHandles: boolean;
  /** Shape highlighted because an arrow end will attach to it. */
  bindTargetId: string | null;
  /** Smart guides shown while something snaps to other elements. */
  snapLines?: { x1: number; y1: number; x2: number; y2: number }[];
}

export const renderScene = (canvas: HTMLCanvasElement, state: RenderState) => {
  const ctx = canvas.getContext("2d")!;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.width / dpr;
  const h = canvas.height / dpr;
  const { viewport: vp } = state;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr * vp.zoom, 0, 0, dpr * vp.zoom, dpr * vp.zoom * vp.scrollX, dpr * vp.zoom * vp.scrollY);

  if (state.showGrid) drawGrid(ctx, vp, w, h, state.gridStyle ?? "grid");

  const rc = rough.canvas(canvas);
  const viewBounds: Bounds = { x1: -vp.scrollX, y1: -vp.scrollY, x2: -vp.scrollX + w / vp.zoom, y2: -vp.scrollY + h / vp.zoom };
  for (const el of state.elements) {
    const editing = el.id === state.editingId;
    if (editing && el.type === "text") continue;
    const b = getElementBounds(el);
    const m = 50;
    if (b.x2 < viewBounds.x1 - m || b.x1 > viewBounds.x2 + m || b.y2 < viewBounds.y1 - m || b.y1 > viewBounds.y2 + m) continue;
    drawElement(ctx, rc, el, state.erasingIds.has(el.id) ? 0.25 : 1, editing);
  }

  const bindTarget = state.bindTargetId ? state.elements.find((e) => e.id === state.bindTargetId) : null;
  if (bindTarget) {
    const b = getElementBounds(bindTarget);
    const m = 6 / vp.zoom;
    ctx.save();
    ctx.strokeStyle = "rgba(105, 101, 219, 0.55)";
    ctx.lineWidth = 4 / vp.zoom;
    ctx.beginPath();
    ctx.roundRect(b.x1 - m, b.y1 - m, b.x2 - b.x1 + m * 2, b.y2 - b.y1 + m * 2, 8 / vp.zoom);
    ctx.stroke();
    ctx.restore();
  }

  // ----- selection overlay -----
  const selected = state.elements.filter((e) => state.selectedIds.has(e.id));
  const lw = 1 / vp.zoom;
  const pad = SELECTION_PADDING / vp.zoom;
  ctx.lineWidth = lw;
  ctx.strokeStyle = SELECTION_COLOR;

  if (selected.length > 1) {
    // one dashed box per group, or per element when it isn't grouped
    const units = new Map<string, SceneElement[]>();
    for (const el of selected) {
      const key = outerGroup(el) ?? `#${el.id}`;
      units.set(key, [...(units.get(key) ?? []), el]);
    }
    if (units.size > 1) {
      ctx.save();
      ctx.setLineDash([4 / vp.zoom, 4 / vp.zoom]);
      for (const unit of units.values()) {
        const b = getCommonBounds(unit)!;
        ctx.strokeRect(b.x1 - pad / 2, b.y1 - pad / 2, b.x2 - b.x1 + pad, b.y2 - b.y1 + pad);
      }
      ctx.restore();
    }
  }

  const common = getCommonBounds(selected);
  const singleConnector = selected.length === 1 && isConnector(selected[0]);
  if (singleConnector && !state.hideHandles) {
    // lines and arrows are edited by dragging their end points
    const el = selected[0];
    ctx.fillStyle = "#ffffff";
    for (const [i, [px, py]] of (el.points ?? []).entries()) {
      const bound = i === 0 ? el.startBinding : i === (el.points ?? []).length - 1 ? el.endBinding : null;
      ctx.beginPath();
      ctx.arc(el.x + px, el.y + py, 5 / vp.zoom, 0, Math.PI * 2);
      ctx.fillStyle = bound ? SELECTION_COLOR : "#ffffff";
      ctx.fill();
      ctx.stroke();
    }
  } else if (common && !state.hideHandles) {
    ctx.strokeRect(common.x1 - pad, common.y1 - pad, common.x2 - common.x1 + pad * 2, common.y2 - common.y1 + pad * 2);
    const handles = getHandles(common, vp.zoom);
    const small = (common.x2 - common.x1) * vp.zoom < 40 || (common.y2 - common.y1) * vp.zoom < 40;
    const hs = HANDLE_SIZE / vp.zoom;
    ctx.fillStyle = "#ffffff";
    for (const [id, [hx, hy]] of Object.entries(handles)) {
      if (small && id.length === 1) continue;
      ctx.beginPath();
      ctx.roundRect(hx - hs / 2, hy - hs / 2, hs, hs, 2 / vp.zoom);
      ctx.fill();
      ctx.stroke();
    }
  }

  if (state.snapLines?.length) {
    ctx.save();
    ctx.strokeStyle = SNAP_COLOR;
    ctx.lineWidth = 1 / vp.zoom;
    const t = 3 / vp.zoom;
    for (const l of state.snapLines) {
      ctx.beginPath();
      ctx.moveTo(l.x1, l.y1);
      ctx.lineTo(l.x2, l.y2);
      // small crosses at both ends, as in design tools
      for (const [x, y] of [[l.x1, l.y1], [l.x2, l.y2]]) {
        ctx.moveTo(x - t, y - t); ctx.lineTo(x + t, y + t);
        ctx.moveTo(x + t, y - t); ctx.lineTo(x - t, y + t);
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = SELECTION_COLOR;
    ctx.lineWidth = lw;
  }

  if (state.marquee) {
    const m = state.marquee;
    ctx.fillStyle = "rgba(105, 101, 219, 0.08)";
    ctx.fillRect(m.x1, m.y1, m.x2 - m.x1, m.y2 - m.y1);
    ctx.strokeRect(m.x1, m.y1, m.x2 - m.x1, m.y2 - m.y1);
  }
};

/** Renders the given elements to a PNG blob, on a white background unless `background` is null. */
export const exportToPngBlob = async (
  elements: SceneElement[],
  scale = 2,
  padding = 24,
  background: string | null = "#ffffff",
): Promise<Blob | null> => {
  const b = getCommonBounds(elements);
  if (!b) return null;
  const canvas = document.createElement("canvas");
  const width = b.x2 - b.x1 + padding * 2;
  const height = b.y2 - b.y1 + padding * 2;
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext("2d")!;
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.setTransform(scale, 0, 0, scale, (padding - b.x1) * scale, (padding - b.y1) * scale);
  const rc = rough.canvas(canvas);
  for (const el of elements) drawElement(ctx, rc, el);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
};
