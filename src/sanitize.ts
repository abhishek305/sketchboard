import type { ArrowType, ElementType, FillStyle, FontFamily, Point, SceneElement, StyleProps, StrokeStyle } from "./types";
import { DEFAULT_STYLE } from "./types";

/**
 * Everything that enters the scene from outside (localStorage, an opened file, the clipboard)
 * passes through here. Untrusted input is rebuilt field by field from an allow-list, so a
 * malformed or hostile file can't crash the app, smuggle in unexpected properties or
 * keep the board broken on reload. This is also where older formats are migrated.
 */

const ELEMENT_TYPES: readonly ElementType[] = ["rectangle", "diamond", "ellipse", "line", "arrow", "freedraw", "text", "sticky"];
const FILL_STYLES: readonly FillStyle[] = ["hachure", "cross-hatch", "solid"];
const STROKE_STYLES: readonly StrokeStyle[] = ["solid", "dashed", "dotted"];
const ARROW_TYPES: readonly ArrowType[] = ["straight", "elbow", "curved"];
const FONT_FAMILY_KEYS: readonly FontFamily[] = ["hand", "normal", "code"];

const MAX_COORD = 1e7;
const MAX_POINTS = 50_000;
const MAX_TEXT = 100_000;
const MAX_ID = 64;
const MAX_ELEMENTS = 100_000;
const MAX_GROUPS = 32;

/** Hex, named, rgb[a]() and hsl[a]() colours only: nothing that could carry url() or other CSS. */
const COLOR_RE = /^(#[0-9a-f]{3,8}|[a-z]{3,24}|rgba?\([\d\s.,%/]+\)|hsla?\([\d\s.,%/deg]+\))$/i;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

const num = (v: unknown, fallback: number, min = -MAX_COORD, max = MAX_COORD) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  typeof v === "string" && (options as readonly string[]).includes(v) ? (v as T) : fallback;

const color = (v: unknown, fallback: string) => (typeof v === "string" && COLOR_RE.test(v.trim()) ? v.trim() : fallback);

const id = (v: unknown): string | null => (typeof v === "string" && v.length > 0 && v.length <= MAX_ID ? v : null);

const points = (v: unknown): Point[] | null => {
  if (!Array.isArray(v)) return null;
  const out: Point[] = [];
  for (const p of v.slice(0, MAX_POINTS)) {
    if (Array.isArray(p) && p.length >= 2) out.push([num(p[0], 0), num(p[1], 0)]);
  }
  return out;
};

/** Validates style fields; used for elements and for saved tool preferences. */
export const sanitizeStyle = (raw: Record<string, unknown>, base: StyleProps = DEFAULT_STYLE): StyleProps => ({
  strokeColor: color(raw.strokeColor, base.strokeColor),
  backgroundColor: color(raw.backgroundColor, base.backgroundColor),
  fillStyle: oneOf(raw.fillStyle, FILL_STYLES, base.fillStyle),
  strokeWidth: num(raw.strokeWidth, base.strokeWidth, 0.5, 20),
  strokeStyle: oneOf(raw.strokeStyle, STROKE_STYLES, base.strokeStyle),
  roughness: num(raw.roughness, base.roughness, 0, 5),
  opacity: num(raw.opacity, base.opacity, 0, 100),
  fontSize: num(raw.fontSize, base.fontSize, 4, 400),
  arrowType: oneOf(raw.arrowType, ARROW_TYPES, base.arrowType ?? "straight"),
  fontFamily: oneOf(raw.fontFamily, FONT_FAMILY_KEYS, base.fontFamily ?? "hand"),
});

/** Rebuilds one element from untrusted data, or returns null if it can't be used. */
export const sanitizeElement = (raw: unknown): SceneElement | null => {
  if (!isObj(raw)) return null;
  const elId = id(raw.id);
  if (!elId) return null;
  const type = oneOf<ElementType | "">(raw.type, ELEMENT_TYPES, "");
  if (!type) return null;
  if (typeof raw.x !== "number" || !Number.isFinite(raw.x)) return null;

  const el: SceneElement = {
    ...sanitizeStyle(raw),
    id: elId,
    type,
    x: num(raw.x, 0),
    y: num(raw.y, 0),
    width: num(raw.width, 0, 0),
    height: num(raw.height, 0, 0),
    seed: Math.floor(num(raw.seed, 1, 0, 2 ** 31)),
    version: Math.floor(num(raw.version, 1, 0, Number.MAX_SAFE_INTEGER)),
  };

  if (type === "line" || type === "arrow" || type === "freedraw") {
    const pts = points(raw.points);
    if (!pts || pts.length < (type === "freedraw" ? 1 : 2)) return null;
    el.points = pts;
  }
  if (typeof raw.text === "string") el.text = raw.text.slice(0, MAX_TEXT);
  if (type === "line" || type === "arrow") {
    el.startBinding = id(raw.startBinding);
    el.endBinding = id(raw.endBinding);
  }
  if (Array.isArray(raw.groupIds)) {
    const groups = raw.groupIds.map(id).filter((g): g is string => !!g).slice(0, MAX_GROUPS);
    if (groups.length) el.groupIds = groups;
  }
  return el;
};

/**
 * Sanitizes a whole scene: drops unusable elements and duplicate ids, and clears
 * bindings that point at shapes which aren't there. Returns the clean scene and
 * how many elements were dropped.
 */
export const sanitizeScene = (raw: unknown): { elements: SceneElement[]; dropped: number } => {
  if (!Array.isArray(raw)) return { elements: [], dropped: 0 };
  const seen = new Set<string>();
  const elements: SceneElement[] = [];
  for (const r of raw.slice(0, MAX_ELEMENTS)) {
    const el = sanitizeElement(r);
    if (!el || seen.has(el.id)) continue;
    seen.add(el.id);
    elements.push(el);
  }
  for (const el of elements) {
    if (el.startBinding && !seen.has(el.startBinding)) el.startBinding = null;
    if (el.endBinding && !seen.has(el.endBinding)) el.endBinding = null;
  }
  return { elements, dropped: raw.length - elements.length };
};
