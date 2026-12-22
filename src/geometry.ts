import type { Bounds, FontFamily, HandleId, Point, SceneElement, Viewport } from "./types";
import { LINE_HEIGHT, fontFamilyCss } from "./types";

export const randomId = () =>
  Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

export const isLinear = (el: SceneElement) =>
  el.type === "line" || el.type === "arrow" || el.type === "freedraw";

/** Shapes that can hold a centred text label. */
export const isContainer = (el: SceneElement) =>
  el.type === "rectangle" || el.type === "diamond" || el.type === "ellipse" || el.type === "sticky";

/** Lines and arrows drawn as a smooth curve through their points. */
export const isCurved = (el: SceneElement) =>
  (el.type === "line" || el.type === "arrow") && el.arrowType === "curved" && (el.points?.length ?? 0) > 2;

/** Lines and arrows, whose ends can attach to shapes. */
export const isConnector = (el: SceneElement) => el.type === "line" || el.type === "arrow";

/** Elements an arrow end can attach to. */
export const isBindable = (el: SceneElement) => isContainer(el) || el.type === "text";

// ---------- coordinates ----------

export const screenToScene = (sx: number, sy: number, vp: Viewport): Point => [
  sx / vp.zoom - vp.scrollX,
  sy / vp.zoom - vp.scrollY,
];

export const sceneToScreen = (x: number, y: number, vp: Viewport): Point => [
  (x + vp.scrollX) * vp.zoom,
  (y + vp.scrollY) * vp.zoom,
];

// ---------- text measuring ----------

let measureCtx: CanvasRenderingContext2D | null = null;
export const fontString = (size: number, family?: FontFamily) => `${size}px ${fontFamilyCss(family)}`;

export const measureText = (text: string, fontSize: number, family?: FontFamily) => {
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
  const ctx = measureCtx!;
  ctx.font = fontString(fontSize, family);
  const lines = text.split("\n");
  const width = Math.max(
    fontSize * 0.5,
    ...lines.map((l) => ctx.measureText(l).width),
  );
  return { width, height: lines.length * fontSize * LINE_HEIGHT };
};

// ---------- curves ----------

export type Bezier = [Point, Point, Point, Point];

/**
 * Cubic Bézier segments of a Catmull-Rom spline that passes through every point,
 * the same smoothing Rough.js uses for its curves.
 */
export const curveSegments = (pts: Point[]): Bezier[] => {
  const out: Bezier[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    out.push([
      p1,
      [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6],
      [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6],
      p2,
    ]);
  }
  return out;
};

/** Points along the curve, for hit testing, bounds and arrowheads. */
export const curveSamples = (pts: Point[], perSegment = 16): Point[] => {
  const out: Point[] = [pts[0]];
  for (const [a, b, c, d] of curveSegments(pts)) {
    for (let k = 1; k <= perSegment; k++) {
      const t = k / perSegment;
      const u = 1 - t;
      const w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
      out.push([
        w0 * a[0] + w1 * b[0] + w2 * c[0] + w3 * d[0],
        w0 * a[1] + w1 * b[1] + w2 * c[1] + w3 * d[1],
      ]);
    }
  }
  return out;
};

/** The points a connector is actually drawn through (relative to its x, y). */
export const drawnPoints = (el: SceneElement): Point[] =>
  isCurved(el) ? curveSamples(el.points!) : el.points ?? [];

// ---------- bounds ----------

export const getElementBounds = (el: SceneElement): Bounds => {
  if (el.points && el.points.length) {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const [px, py] of drawnPoints(el)) {
      x1 = Math.min(x1, px); y1 = Math.min(y1, py);
      x2 = Math.max(x2, px); y2 = Math.max(y2, py);
    }
    return { x1: el.x + x1, y1: el.y + y1, x2: el.x + x2, y2: el.y + y2 };
  }
  return { x1: el.x, y1: el.y, x2: el.x + el.width, y2: el.y + el.height };
};

export const getCommonBounds = (els: SceneElement[]): Bounds | null => {
  if (!els.length) return null;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const el of els) {
    const b = getElementBounds(el);
    x1 = Math.min(x1, b.x1); y1 = Math.min(y1, b.y1);
    x2 = Math.max(x2, b.x2); y2 = Math.max(y2, b.y2);
  }
  return { x1, y1, x2, y2 };
};

/** Recomputes width/height of a linear element from its points. */
export const syncLinearSize = (el: SceneElement): SceneElement => {
  if (!el.points) return el;
  const b = getElementBounds(el);
  return { ...el, width: b.x2 - b.x1, height: b.y2 - b.y1 };
};

// ---------- hit testing ----------

const distToSegment = (p: Point, a: Point, b: Point) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
};

const distToPolyline = (p: Point, pts: Point[], closed = false) => {
  let d = Infinity;
  for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, distToSegment(p, pts[i], pts[i + 1]));
  if (closed && pts.length > 2) d = Math.min(d, distToSegment(p, pts[pts.length - 1], pts[0]));
  if (pts.length === 1) d = Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]);
  return d;
};

const pointInPolygon = (p: Point, poly: Point[]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
};

export const hitTest = (el: SceneElement, p: Point, tolerance: number): boolean => {
  const filled = el.backgroundColor !== "transparent" || (isContainer(el) && !!el.text);
  const tol = tolerance + el.strokeWidth / 2;
  const { x, y, width: w, height: h } = el;

  switch (el.type) {
    case "text":
      return p[0] >= x - tol && p[0] <= x + w + tol && p[1] >= y - tol && p[1] <= y + h + tol;
    case "rectangle":
    case "sticky": {
      const poly: Point[] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
      return ((filled || el.type === "sticky") && pointInPolygon(p, poly)) || distToPolyline(p, poly, true) <= tol;
    }
    case "diamond": {
      const poly: Point[] = [[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]];
      return (filled && pointInPolygon(p, poly)) || distToPolyline(p, poly, true) <= tol;
    }
    case "ellipse": {
      const rx = w / 2, ry = h / 2;
      if (rx < 1 || ry < 1) return false;
      const cx = x + rx, cy = y + ry;
      const nx = (p[0] - cx) / rx, ny = (p[1] - cy) / ry;
      const d = Math.hypot(nx, ny);
      if (filled && d <= 1) return true;
      // approximate distance to the ellipse outline
      return Math.abs(d - 1) * Math.min(rx, ry) <= tol;
    }
    default: {
      const pts = drawnPoints(el).map(([px, py]) => [x + px, y + py] as Point);
      return distToPolyline(p, pts) <= tol;
    }
  }
};

export const getElementAt = (
  elements: SceneElement[],
  p: Point,
  tolerance: number,
): SceneElement | null => {
  for (let i = elements.length - 1; i >= 0; i--) {
    if (hitTest(elements[i], p, tolerance)) return elements[i];
  }
  return null;
};

export const boundsIntersect = (a: Bounds, b: Bounds) =>
  a.x1 <= b.x2 && a.x2 >= b.x1 && a.y1 <= b.y2 && a.y2 >= b.y1;

export const boundsContain = (outer: Bounds, inner: Bounds) =>
  inner.x1 >= outer.x1 && inner.x2 <= outer.x2 && inner.y1 >= outer.y1 && inner.y2 <= outer.y2;

// ---------- selection handles ----------

export const HANDLE_SIZE = 9; // screen px
export const SELECTION_PADDING = 6; // screen px

export const getHandles = (b: Bounds, zoom: number): Record<HandleId, Point> => {
  const pad = SELECTION_PADDING / zoom;
  const x1 = b.x1 - pad, y1 = b.y1 - pad, x2 = b.x2 + pad, y2 = b.y2 + pad;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  return {
    nw: [x1, y1], n: [mx, y1], ne: [x2, y1], e: [x2, my],
    se: [x2, y2], s: [mx, y2], sw: [x1, y2], w: [x1, my],
  };
};

export const getHandleAt = (b: Bounds, p: Point, zoom: number): HandleId | null => {
  const handles = getHandles(b, zoom);
  const r = HANDLE_SIZE / zoom;
  // hide edge handles on tiny selections so corners stay grabbable
  const small = (b.x2 - b.x1) * zoom < 40 || (b.y2 - b.y1) * zoom < 40;
  for (const id of Object.keys(handles) as HandleId[]) {
    if (small && id.length === 1) continue;
    const [hx, hy] = handles[id];
    if (Math.abs(p[0] - hx) <= r && Math.abs(p[1] - hy) <= r) return id;
  }
  return null;
};

export const HANDLE_CURSORS: Record<HandleId, string> = {
  nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize",
  n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize",
};

// ---------- transforms ----------

export const translateElement = (el: SceneElement, dx: number, dy: number): SceneElement => ({
  ...el,
  x: el.x + dx,
  y: el.y + dy,
  version: el.version + 1,
});

/**
 * Resizes a set of elements by mapping `from` bounds onto the box spanned by
 * the dragged handle and the pointer.
 */
export const resizeElements = (
  originals: SceneElement[],
  from: Bounds,
  handle: HandleId,
  p: Point,
  keepAspect: boolean,
): SceneElement[] => {
  const ow = from.x2 - from.x1 || 1;
  const oh = from.y2 - from.y1 || 1;
  // anchor = the side opposite to the dragged handle
  const ax = handle.includes("w") ? from.x2 : from.x1;
  const ay = handle.includes("n") ? from.y2 : from.y1;
  let sx = handle === "n" || handle === "s" ? 1 : (handle.includes("w") ? ax - p[0] : p[0] - ax) / ow;
  let sy = handle === "e" || handle === "w" ? 1 : (handle.includes("n") ? ay - p[1] : p[1] - ay) / oh;
  const onlyText = originals.every((e) => e.type === "text");
  if ((keepAspect || onlyText) && handle.length === 2) {
    const s = Math.max(Math.abs(sx), Math.abs(sy));
    sx = Math.sign(sx || 1) * s;
    sy = Math.sign(sy || 1) * s;
  }
  if (Math.abs(sx) < 0.01) sx = 0.01 * Math.sign(sx || 1);
  if (Math.abs(sy) < 0.01) sy = 0.01 * Math.sign(sy || 1);

  const fx = (x: number) => ax + (x - ax) * sx;
  const fy = (y: number) => ay + (y - ay) * sy;

  return originals.map((el) => {
    if (el.points) {
      const abs = el.points.map(([px, py]) => [fx(el.x + px), fy(el.y + py)] as Point);
      const [ox, oy] = abs[0];
      return syncLinearSize({
        ...el,
        x: ox,
        y: oy,
        points: abs.map(([px, py]) => [px - ox, py - oy] as Point),
        version: el.version + 1,
      });
    }
    if (el.type === "text") {
      const scale = handle === "e" || handle === "w" ? Math.abs(sx) : Math.abs(sy);
      const fontSize = Math.max(4, el.fontSize * scale);
      const size = measureText(el.text ?? "", fontSize, el.fontFamily);
      const nx = Math.min(fx(el.x), fx(el.x + el.width));
      const ny = Math.min(fy(el.y), fy(el.y + el.height));
      return { ...el, x: nx, y: ny, fontSize, ...size, version: el.version + 1 };
    }
    const a = fx(el.x), b = fx(el.x + el.width);
    const c = fy(el.y), d = fy(el.y + el.height);
    return {
      ...el,
      x: Math.min(a, b),
      y: Math.min(c, d),
      width: Math.abs(b - a),
      height: Math.abs(d - c),
      version: el.version + 1,
    };
  });
};

export const snapAngle = (dx: number, dy: number): Point => {
  const len = Math.hypot(dx, dy);
  const step = Math.PI / 12; // 15°
  const angle = Math.round(Math.atan2(dy, dx) / step) * step;
  return [Math.cos(angle) * len, Math.sin(angle) * len];
};

// ---------- labels inside shapes ----------

const LABEL_PADDING = 10;

/** Wraps text to a maximum width, breaking long words if needed. */
export const wrapText = (text: string, fontSize: number, maxWidth: number, family?: FontFamily): string[] => {
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
  const ctx = measureCtx!;
  ctx.font = fontString(fontSize, family);
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/(\s+)/)) {
      const candidate = line + word;
      if (ctx.measureText(candidate).width <= maxWidth || !line.trim()) {
        // a single word wider than the box gets split by characters
        if (ctx.measureText(candidate).width > maxWidth && !line.trim()) {
          let chunk = "";
          for (const ch of candidate) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              out.push(chunk);
              chunk = "";
            }
            chunk += ch;
          }
          line = chunk;
        } else {
          line = candidate;
        }
      } else {
        out.push(line.trimEnd());
        line = word.trimStart();
      }
    }
    out.push(line.trimEnd());
  }
  return out;
};

export const STICKY_PADDING = 16;
export const STICKY_MIN_FONT = 12;
export const STICKY_SIZE = 200;

const labelCache = new Map<string, { lines: string[]; fontSize: number }>();

/** Wraps a label; sticky notes shrink their font (down to a minimum) until the text fits. */
const layoutLabel = (el: SceneElement, maxWidth: number) => {
  const text = el.text ?? "";
  if (el.type !== "sticky") return { lines: wrapText(text, el.fontSize, maxWidth, el.fontFamily), fontSize: el.fontSize };
  const key = `${el.fontFamily ?? "hand"}|${el.fontSize}|${maxWidth}|${el.height}|${text}`;
  const hit = labelCache.get(key);
  if (hit) return hit;
  const room = el.height - STICKY_PADDING * 2;
  let fontSize = el.fontSize;
  let lines = wrapText(text, fontSize, maxWidth, el.fontFamily);
  while (fontSize > STICKY_MIN_FONT && lines.length * fontSize * LINE_HEIGHT > room) {
    fontSize = Math.max(STICKY_MIN_FONT, fontSize - 2);
    lines = wrapText(text, fontSize, maxWidth, el.fontFamily);
  }
  if (labelCache.size > 500) labelCache.clear();
  const out = { lines, fontSize };
  labelCache.set(key, out);
  return out;
};

/** The box a label is laid out in, in scene coordinates, and the font size it's drawn at. */
export const getLabelBox = (el: SceneElement) => {
  const ratio = el.type === "ellipse" ? Math.SQRT1_2 : el.type === "diamond" ? 0.5 : 1;
  const pad = el.type === "sticky" ? STICKY_PADDING : LABEL_PADDING;
  const maxWidth = Math.max(el.fontSize, el.width * ratio - pad * 2);
  const { lines, fontSize } = layoutLabel(el, maxWidth);
  const height = Math.max(1, lines.length) * fontSize * LINE_HEIGHT;
  return { cx: el.x + el.width / 2, cy: el.y + el.height / 2, maxWidth, lines, height, fontSize };
};

/**
 * Sets a shape's label and grows the shape (around its centre) if the text no longer fits.
 * Sticky notes shrink their text first and only grow downwards once it can't shrink further.
 */
export const applyLabel = (el: SceneElement, text: string): SceneElement => {
  const next = { ...el, text, version: el.version + 1 };
  const { height } = getLabelBox(next);
  if (el.type === "sticky") {
    const needed = height + STICKY_PADDING * 2;
    if (needed > next.height) next.height = needed;
    return next;
  }
  const ratio = el.type === "ellipse" ? Math.SQRT2 : el.type === "diamond" ? 2 : 1;
  const needed = height * ratio + LABEL_PADDING * 2;
  if (needed > next.height) {
    next.y -= (needed - next.height) / 2;
    next.height = needed;
  }
  return next;
};

// ---------- arrow bindings ----------

/** Topmost shape whose area contains the point (within a margin), for attaching arrows. */
export const getBindableAt = (
  elements: SceneElement[],
  p: Point,
  margin: number,
  excludeId?: string,
): SceneElement | null => {
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    if (el.id === excludeId || !isBindable(el)) continue;
    const { x, y, width: w, height: h } = el;
    if (w < 1 || h < 1) continue;
    let inside: boolean;
    if (el.type === "ellipse") {
      const nx = (p[0] - (x + w / 2)) / (w / 2 + margin);
      const ny = (p[1] - (y + h / 2)) / (h / 2 + margin);
      inside = nx * nx + ny * ny <= 1;
    } else if (el.type === "diamond") {
      const dx = Math.abs(p[0] - (x + w / 2)) / (w / 2 + margin);
      const dy = Math.abs(p[1] - (y + h / 2)) / (h / 2 + margin);
      inside = dx + dy <= 1;
    } else {
      inside = p[0] >= x - margin && p[0] <= x + w + margin && p[1] >= y - margin && p[1] <= y + h + margin;
    }
    if (inside) return el;
  }
  return null;
};

const centerOf = (el: SceneElement): Point => [el.x + el.width / 2, el.y + el.height / 2];

/** Where a ray from the shape's centre towards `toward` leaves its outline, pushed out by `gap`. */
export const outlinePoint = (el: SceneElement, toward: Point, gap: number): Point => {
  const [cx, cy] = centerOf(el);
  const dx = toward[0] - cx;
  const dy = toward[1] - cy;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return [cx, cy];
  const hw = Math.max(el.width / 2, 0.5);
  const hh = Math.max(el.height / 2, 0.5);
  let t: number;
  if (el.type === "ellipse") t = 1 / Math.hypot(dx / hw, dy / hh);
  else if (el.type === "diamond") t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh);
  else t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  return [cx + dx * t + (dx / len) * gap, cy + dy * t + (dy / len) * gap];
};

type Dir = "h" | "v";

/** Midpoint of the shape side facing `toward`, pushed out by `gap`, plus the direction it leaves in. */
const sideAnchor = (el: SceneElement, toward: Point, gap: number): { p: Point; dir: Dir } => {
  const [cx, cy] = centerOf(el);
  const hw = Math.max(el.width / 2, 0.5);
  const hh = Math.max(el.height / 2, 0.5);
  const dx = toward[0] - cx;
  const dy = toward[1] - cy;
  if (Math.abs(dx) / hw >= Math.abs(dy) / hh) {
    const sx = Math.sign(dx) || 1;
    return { p: [cx + sx * (hw + gap), cy], dir: "h" };
  }
  const sy = Math.sign(dy) || 1;
  return { p: [cx, cy + sy * (hh + gap)], dir: "v" };
};

/** Drops duplicate and collinear points so straight runs stay a single segment. */
const simplify = (pts: Point[]): Point[] => {
  const out: Point[] = [];
  for (const p of pts) {
    const prev = out[out.length - 1];
    if (prev && Math.abs(prev[0] - p[0]) < 0.5 && Math.abs(prev[1] - p[1]) < 0.5) continue;
    if (out.length >= 2) {
      const a = out[out.length - 2];
      const b = out[out.length - 1];
      const cross = (b[0] - a[0]) * (p[1] - b[1]) - (b[1] - a[1]) * (p[0] - b[0]);
      if (Math.abs(cross) < 0.5) out.pop();
    }
    out.push(p);
  }
  if (out.length === 1) out.push([...out[0]] as Point);
  return out;
};

/** Right-angled route between two points, leaving and entering in the given directions. */
const elbowRoute = (s: Point, sDir: Dir, e: Point, eDir: Dir): Point[] => {
  if (sDir === "h" && eDir === "h") {
    const mx = (s[0] + e[0]) / 2;
    return simplify([s, [mx, s[1]], [mx, e[1]], e]);
  }
  if (sDir === "v" && eDir === "v") {
    const my = (s[1] + e[1]) / 2;
    return simplify([s, [s[0], my], [e[0], my], e]);
  }
  return simplify(sDir === "h" ? [s, [e[0], s[1]], e] : [s, [s[0], e[1]], e]);
};

const needsRouting = (el: SceneElement) =>
  isConnector(el) &&
  !!el.points &&
  el.points.length >= 2 &&
  (!!el.startBinding || !!el.endBinding || el.arrowType === "elbow" || el.arrowType === "curved" || el.points.length > 2);

/** A curve's control point: the chord midpoint pushed sideways by a fifth of the chord. */
export const defaultBow = (s: Point, e: Point): Point => {
  const mx = (s[0] + e[0]) / 2, my = (s[1] + e[1]) / 2;
  return [mx - (e[1] - s[1]) * 0.2, my + (e[0] - s[0]) * 0.2];
};

/** Moves `p` with the chord a→b as it becomes c→d (rotate, scale and translate together). */
const followChord = (p: Point, a: Point, b: Point, c: Point, d: Point): Point => {
  const ux = b[0] - a[0], uy = b[1] - a[1];
  const len2 = ux * ux + uy * uy;
  if (len2 < 1e-6) return [p[0] + c[0] - a[0], p[1] + c[1] - a[1]];
  const rx = p[0] - a[0], ry = p[1] - a[1];
  const t = (rx * ux + ry * uy) / len2; // along the chord
  const n = (ry * ux - rx * uy) / len2; // across it
  const vx = d[0] - c[0], vy = d[1] - c[1];
  return [c[0] + t * vx - n * vy, c[1] + t * vy + n * vx];
};

/**
 * Re-routes lines and arrows: attached ends sit on the shapes they're attached to, elbow
 * connectors get right-angled routes, and bindings to deleted shapes are dropped.
 * Returns the same array when nothing changed.
 */
export const updateBindings = (elements: SceneElement[]): SceneElement[] => {
  if (!elements.some(needsRouting)) return elements;
  const byId = new Map(elements.map((e) => [e.id, e]));
  let changed = false;
  const next = elements.map((el) => {
    if (!needsRouting(el)) return el;
    const start = el.startBinding ? byId.get(el.startBinding) : undefined;
    const end = el.endBinding ? byId.get(el.endBinding) : undefined;
    const old = el.points!.map(([px, py]) => [el.x + px, el.y + py] as Point);
    const absStart = old[0];
    const absEnd = old[old.length - 1];
    const gap = 4 + el.strokeWidth;

    let route: Point[];
    if (el.arrowType === "elbow") {
      const sA = start ? sideAnchor(start, end ? centerOf(end) : absEnd, gap) : null;
      const eA = end ? sideAnchor(end, start ? centerOf(start) : absStart, gap) : null;
      const s = sA?.p ?? absStart;
      const e = eA?.p ?? absEnd;
      const dominant: Dir = Math.abs(e[0] - s[0]) >= Math.abs(e[1] - s[1]) ? "h" : "v";
      const sDir = sA?.dir ?? eA?.dir ?? dominant;
      const eDir = eA?.dir ?? sDir;
      route = elbowRoute(s, sDir, e, eDir);
    } else if (el.arrowType === "curved") {
      // ends aim at the control point, which keeps its place relative to the chord
      // (a few rounds, because where the ends sit and where the control point goes depend on each other)
      const oldMid: Point = old.length === 3 ? old[1] : defaultBow(absStart, absEnd);
      let aim = oldMid;
      let s = absStart, e = absEnd, mid = oldMid;
      for (let round = 0; round < 3; round++) {
        s = start ? outlinePoint(start, aim, gap) : absStart;
        e = end ? outlinePoint(end, aim, gap) : absEnd;
        mid = old.length === 3 ? followChord(oldMid, absStart, absEnd, s, e) : defaultBow(s, e);
        if (!start && !end) break;
        aim = mid;
      }
      route = [s, mid, e];
    } else {
      const s = start ? outlinePoint(start, end ? centerOf(end) : absEnd, gap) : absStart;
      const e = end ? outlinePoint(end, start ? centerOf(start) : absStart, gap) : absEnd;
      route = [s, e];
    }

    const staleBinding = (!!el.startBinding && !start) || (!!el.endBinding && !end);
    const same =
      route.length === old.length &&
      route.every((p, i) => Math.abs(p[0] - old[i][0]) < 0.01 && Math.abs(p[1] - old[i][1]) < 0.01);
    if (same && !staleBinding) return el;
    changed = true;
    const [ox, oy] = route[0];
    return syncLinearSize({
      ...el,
      x: ox,
      y: oy,
      points: route.map(([px, py]) => [px - ox, py - oy] as Point),
      startBinding: start ? el.startBinding : null,
      endBinding: end ? el.endBinding : null,
      version: el.version + 1,
    });
  });
  return changed ? next : elements;
};

/** Detaches the ends of a connector whose shapes are not moving along with it. */
export const detachFromStatic = (el: SceneElement, movingIds: Set<string>): SceneElement => {
  if (!isConnector(el)) return el;
  const startBinding = el.startBinding && movingIds.has(el.startBinding) ? el.startBinding : null;
  const endBinding = el.endBinding && movingIds.has(el.endBinding) ? el.endBinding : null;
  if (startBinding === (el.startBinding ?? null) && endBinding === (el.endBinding ?? null)) return el;
  return { ...el, startBinding, endBinding };
};
