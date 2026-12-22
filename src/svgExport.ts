import rough from "roughjs";
import type { SceneElement } from "./types";
import { LINE_HEIGHT, fontFamilyCss } from "./types";
import { getCommonBounds, getLabelBox, isContainer } from "./geometry";
import { buildDrawables } from "./renderer";

const SVG_NS = "http://www.w3.org/2000/svg";

/** Smoothed freehand path, matching the canvas renderer's quadratic smoothing. */
const freedrawPath = (el: SceneElement) => {
  const pts = el.points ?? [];
  if (pts.length < 2) return null;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += ` Q${pts[i][0]} ${pts[i][1]} ${mx} ${my}`;
  }
  const last = pts[pts.length - 1];
  return `${d} L${last[0]} ${last[1]}`;
};

/**
 * Builds a standalone SVG document for the given elements. Everything is created with DOM
 * APIs and serialised with XMLSerializer, so text from the drawing is always escaped and
 * can never become markup.
 */
export const exportToSvg = (
  elements: SceneElement[],
  { padding = 24, background = "#ffffff" as string | null } = {},
): string | null => {
  const b = getCommonBounds(elements);
  if (!b) return null;
  const width = Math.ceil(b.x2 - b.x1 + padding * 2);
  const height = Math.ceil(b.y2 - b.y1 + padding * 2);
  const doc = document.implementation.createDocument(SVG_NS, "svg", null);
  const svg = doc.documentElement as unknown as SVGSVGElement;
  svg.setAttribute("xmlns", SVG_NS);
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

  if (elements.some((el) => el.text)) {
    // the hand-drawn font, when the SVG is opened somewhere online; falls back to cursive
    const style = doc.createElementNS(SVG_NS, "style");
    style.textContent = "@import url('https://fonts.googleapis.com/css2?family=Kalam:wght@400&display=swap');";
    svg.appendChild(style);
  }
  if (background) {
    const bg = doc.createElementNS(SVG_NS, "rect");
    bg.setAttribute("width", "100%");
    bg.setAttribute("height", "100%");
    bg.setAttribute("fill", background);
    svg.appendChild(bg);
  }

  const rs = rough.svg(svg);
  const root = doc.createElementNS(SVG_NS, "g");
  root.setAttribute("transform", `translate(${padding - b.x1} ${padding - b.y1})`);
  svg.appendChild(root);

  const addText = (parent: Element, lines: string[], el: SceneElement, x: number, top: number, anchor: string, fontSize = el.fontSize) => {
    const lh = fontSize * LINE_HEIGHT;
    lines.forEach((line, i) => {
      const t = doc.createElementNS(SVG_NS, "text");
      t.setAttribute("x", String(x));
      t.setAttribute("y", String(top + i * lh + lh / 2));
      t.setAttribute("font-family", fontFamilyCss(el.fontFamily));
      t.setAttribute("font-size", String(fontSize));
      t.setAttribute("fill", el.strokeColor);
      t.setAttribute("text-anchor", anchor);
      t.setAttribute("dominant-baseline", "central");
      t.setAttribute("xml:space", "preserve");
      t.textContent = line;
      parent.appendChild(t);
    });
  };

  for (const el of elements) {
    const g = doc.createElementNS(SVG_NS, "g");
    g.setAttribute("transform", `translate(${el.x} ${el.y})`);
    if (el.opacity < 100) g.setAttribute("opacity", String(el.opacity / 100));
    if (el.type === "freedraw") {
      const d = freedrawPath(el);
      if (d) {
        const path = doc.createElementNS(SVG_NS, "path");
        path.setAttribute("d", d);
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", el.strokeColor);
        path.setAttribute("stroke-width", String(el.strokeWidth * 1.5));
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("stroke-linejoin", "round");
        g.appendChild(path);
      } else if (el.points?.length) {
        const dot = doc.createElementNS(SVG_NS, "circle");
        dot.setAttribute("cx", String(el.points[0][0]));
        dot.setAttribute("cy", String(el.points[0][1]));
        dot.setAttribute("r", String((el.strokeWidth * 1.5) / 2));
        dot.setAttribute("fill", el.strokeColor);
        g.appendChild(dot);
      }
    } else if (el.type === "text") {
      addText(g, (el.text ?? "").split("\n"), el, 0, 0, "start");
    } else {
      for (const d of buildDrawables(el)) g.appendChild(rs.draw(d));
    }
    if (isContainer(el) && el.text) {
      const { lines, height: h, fontSize } = getLabelBox(el);
      addText(g, lines, el, el.width / 2, el.height / 2 - h / 2, "middle", fontSize);
    }
    root.appendChild(g);
  }
  return new XMLSerializer().serializeToString(svg);
};
