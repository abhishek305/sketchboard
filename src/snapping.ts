import type { Bounds, Point, SceneElement } from "./types";
import { getElementBounds, isConnector } from "./geometry";

/**
 * Object snapping and smart guides. While something is dragged, its edges and centre
 * snap to the edges and centres of nearby elements, and the lines they line up on are
 * returned as guides for the renderer. When the grid is visible, positions also snap
 * to the grid. All of this is pure maths, so it is easy to test headlessly.
 */

export const GRID_SIZE = 20;

/** A guide line in scene coordinates. */
export interface SnapLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface RefBox {
  b: Bounds;
  xs: [number, number, number];
  ys: [number, number, number];
}

export interface SnapContext {
  refs: RefBox[];
  grid: boolean;
}

const toRef = (b: Bounds): RefBox => ({
  b,
  xs: [b.x1, (b.x1 + b.x2) / 2, b.x2],
  ys: [b.y1, (b.y1 + b.y2) / 2, b.y2],
});

/**
 * Collects the elements something can snap to: everything not being moved, inside or near
 * the visible area, except connectors attached to the moving elements (they move too).
 */
export const createSnapContext = (
  elements: SceneElement[],
  excludeIds: Set<string>,
  view: Bounds | null,
  grid: boolean,
): SnapContext => {
  const refs: RefBox[] = [];
  for (const el of elements) {
    if (excludeIds.has(el.id)) continue;
    if (isConnector(el) && ((el.startBinding && excludeIds.has(el.startBinding)) || (el.endBinding && excludeIds.has(el.endBinding)))) continue;
    const b = getElementBounds(el);
    if (view && (b.x2 < view.x1 || b.x1 > view.x2 || b.y2 < view.y1 || b.y1 > view.y2)) continue;
    refs.push(toRef(b));
  }
  return { refs, grid };
};

/** The smallest offset that lines one of `values` up with a reference value, within `threshold`. */
const bestOffset = (values: number[], refs: number[][], threshold: number): number | null => {
  let best: number | null = null;
  for (const v of values) {
    for (const rs of refs) {
      for (const r of rs) {
        const d = r - v;
        if (Math.abs(d) <= threshold && (best === null || Math.abs(d) < Math.abs(best))) best = d;
      }
    }
  }
  return best;
};

const gridOffset = (values: number[], threshold: number): number | null => {
  let best: number | null = null;
  for (const v of values) {
    const d = Math.round(v / GRID_SIZE) * GRID_SIZE - v;
    if (Math.abs(d) <= threshold && (best === null || Math.abs(d) < Math.abs(best))) best = d;
  }
  return best;
};

const EPS = 0.5;

/** Guide lines for everything that lines up with `xs` / `ys` of the (already snapped) box. */
const buildGuides = (ctx: SnapContext, box: Bounds, xs: number[], ys: number[], snapX: boolean, snapY: boolean) => {
  const lines: SnapLine[] = [];
  if (snapX) {
    for (const x of xs) {
      let y1 = box.y1, y2 = box.y2, hit = false;
      for (const r of ctx.refs) {
        if (r.xs.some((rx) => Math.abs(rx - x) < EPS)) {
          hit = true;
          y1 = Math.min(y1, r.b.y1);
          y2 = Math.max(y2, r.b.y2);
        }
      }
      if (hit) lines.push({ x1: x, y1, x2: x, y2 });
    }
  }
  if (snapY) {
    for (const y of ys) {
      let x1 = box.x1, x2 = box.x2, hit = false;
      for (const r of ctx.refs) {
        if (r.ys.some((ry) => Math.abs(ry - y) < EPS)) {
          hit = true;
          x1 = Math.min(x1, r.b.x1);
          x2 = Math.max(x2, r.b.x2);
        }
      }
      if (hit) lines.push({ x1, y1: y, x2, y2: y });
    }
  }
  return lines;
};

/**
 * Snaps a box being moved. Returns the extra offset to apply and the guides to draw.
 * Object snapping wins over the grid on each axis, since it's what the user is aiming for.
 */
export const snapBox = (ctx: SnapContext, box: Bounds, threshold: number) => {
  const xs = [box.x1, (box.x1 + box.x2) / 2, box.x2];
  const ys = [box.y1, (box.y1 + box.y2) / 2, box.y2];
  const refX = ctx.refs.map((r) => r.xs);
  const refY = ctx.refs.map((r) => r.ys);
  let dx = bestOffset(xs, refX, threshold);
  let dy = bestOffset(ys, refY, threshold);
  const objX = dx !== null, objY = dy !== null;
  if (ctx.grid) {
    // grid snapping uses the top-left corner, so shapes sit on grid lines
    if (dx === null) dx = gridOffset([box.x1], GRID_SIZE / 2);
    if (dy === null) dy = gridOffset([box.y1], GRID_SIZE / 2);
  }
  const ox = dx ?? 0, oy = dy ?? 0;
  const snapped = { x1: box.x1 + ox, y1: box.y1 + oy, x2: box.x2 + ox, y2: box.y2 + oy };
  const guides = buildGuides(
    ctx,
    snapped,
    xs.map((x) => x + ox),
    ys.map((y) => y + oy),
    objX,
    objY,
  );
  return { dx: ox, dy: oy, guides };
};

/** Snaps a single point (a resize corner, a new shape's corner, an arrow end). */
export const snapPoint = (ctx: SnapContext, p: Point, threshold: number) => {
  const refX = ctx.refs.map((r) => r.xs);
  const refY = ctx.refs.map((r) => r.ys);
  let dx = bestOffset([p[0]], refX, threshold);
  let dy = bestOffset([p[1]], refY, threshold);
  const objX = dx !== null, objY = dy !== null;
  if (ctx.grid) {
    if (dx === null) dx = gridOffset([p[0]], GRID_SIZE / 2);
    if (dy === null) dy = gridOffset([p[1]], GRID_SIZE / 2);
  }
  const point: Point = [p[0] + (dx ?? 0), p[1] + (dy ?? 0)];
  const box = { x1: point[0], y1: point[1], x2: point[0], y2: point[1] };
  return { point, guides: buildGuides(ctx, box, [point[0]], [point[1]], objX, objY) };
};
