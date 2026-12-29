export type ElementType =
  | "rectangle"
  | "diamond"
  | "ellipse"
  | "line"
  | "arrow"
  | "freedraw"
  | "text"
  | "sticky";

export type Tool = "select" | "hand" | "eraser" | ElementType;

export type FillStyle = "hachure" | "cross-hatch" | "solid";
export type StrokeStyle = "solid" | "dashed" | "dotted";
export type ArrowType = "straight" | "elbow" | "curved";
export type FontFamily = "hand" | "normal" | "code";
/** Canvas background pattern shown when the grid is on. */
export type GridStyle = "grid" | "dots" | "lined";
export const GRID_STYLES: GridStyle[] = ["grid", "dots", "lined"];

export type Point = [number, number];

export interface StyleProps {
  strokeColor: string;
  backgroundColor: string;
  fillStyle: FillStyle;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  roughness: number;
  opacity: number;
  fontSize: number;
  /** Lines and arrows: straight, right-angled routing, or a smooth curve. Missing on older drawings = straight. */
  arrowType?: ArrowType;
  /** Text and labels: hand-drawn, a clean sans-serif or monospace. Missing on older drawings = hand. */
  fontFamily?: FontFamily;
}

export interface SceneElement extends StyleProps {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Points relative to (x, y). Used by line, arrow and freedraw. */
  points?: Point[];
  /** Free text for text elements; the centred label for rectangles, diamonds and ellipses. */
  text?: string;
  /** For lines and arrows: the shape each end is attached to. */
  startBinding?: string | null;
  endBinding?: string | null;
  /** Groups this element belongs to, innermost first; the last id is the outermost group. */
  groupIds?: string[];
  seed: number;
  version: number;
}

export interface Viewport {
  scrollX: number;
  scrollY: number;
  zoom: number;
}

export interface Bounds {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type HandleId = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export const DEFAULT_STYLE: StyleProps = {
  strokeColor: "#1e1e1e",
  backgroundColor: "transparent",
  fillStyle: "hachure",
  strokeWidth: 2,
  strokeStyle: "solid",
  roughness: 1,
  opacity: 100,
  fontSize: 24,
  arrowType: "straight",
  fontFamily: "hand",
};

export const FONT_FAMILIES: Record<FontFamily, string> = {
  hand: "Kalam, 'Comic Sans MS', cursive",
  normal: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  code: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
};
export const FONT_FAMILY = FONT_FAMILIES.hand;
export const fontFamilyCss = (f?: FontFamily) => FONT_FAMILIES[f ?? "hand"] ?? FONT_FAMILY;
export const LINE_HEIGHT = 1.25;
