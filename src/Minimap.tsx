import { useEffect, useRef, useState } from "react";
import type { Bounds, SceneElement, Viewport } from "./types";
import { getCommonBounds, getElementBounds, isConnector } from "./geometry";

const W = 200;
const H = 140;
const PAD = 8;

interface Props {
  elements: SceneElement[];
  viewport: Viewport;
  size: { w: number; h: number };
  /** Centre the main view on this scene point. */
  onNavigate: (x: number, y: number) => void;
}

/** The part of the scene the minimap shows: everything drawn plus the current view. */
const worldBounds = (elements: SceneElement[], view: Bounds): Bounds => {
  const b = getCommonBounds(elements);
  if (!b) return view;
  return { x1: Math.min(b.x1, view.x1), y1: Math.min(b.y1, view.y1), x2: Math.max(b.x2, view.x2), y2: Math.max(b.y2, view.y2) };
};

const fit = (world: Bounds) => {
  const scale = Math.min((W - PAD * 2) / Math.max(world.x2 - world.x1, 1), (H - PAD * 2) / Math.max(world.y2 - world.y1, 1));
  // centre the world inside the map
  const ox = (W - (world.x2 - world.x1) * scale) / 2 - world.x1 * scale;
  const oy = (H - (world.y2 - world.y1) * scale) / 2 - world.y1 * scale;
  return { scale, ox, oy };
};

/**
 * Overview of the whole board with the visible area outlined. Click or drag on it to move
 * the view there. Shapes are drawn as plain boxes and lines, so it stays cheap on big scenes.
 */
export function Minimap({ elements, viewport, size, onNavigate }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragging = useRef(false);
  const view: Bounds = {
    x1: -viewport.scrollX,
    y1: -viewport.scrollY,
    x2: -viewport.scrollX + size.w / viewport.zoom,
    y2: -viewport.scrollY + size.h / viewport.zoom,
  };
  // freeze the mapping while dragging, otherwise the map rescales under the pointer
  const [frozen, setFrozen] = useState<ReturnType<typeof fit> | null>(null);
  const mapping = frozen ?? fit(worldBounds(elements, view));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const frame = requestAnimationFrame(() => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      const ctx = canvas.getContext("2d")!;
      const { scale, ox, oy } = mapping;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const tx = (x: number) => x * scale + ox;
      const ty = (y: number) => y * scale + oy;
      ctx.lineWidth = 1;
      for (const el of elements) {
        ctx.globalAlpha = Math.max(0.25, el.opacity / 100);
        if ((isConnector(el) || el.type === "freedraw") && el.points?.length) {
          ctx.strokeStyle = el.strokeColor;
          ctx.beginPath();
          // long freehand strokes: every few points is plenty at this size
          const step = Math.max(1, Math.floor(el.points.length / 24));
          el.points.forEach(([px, py], i) => {
            if (i % step && i !== el.points!.length - 1) return;
            if (i === 0) ctx.moveTo(tx(el.x + px), ty(el.y + py));
            else ctx.lineTo(tx(el.x + px), ty(el.y + py));
          });
          ctx.stroke();
          continue;
        }
        const b = getElementBounds(el);
        const x = tx(b.x1), y = ty(b.y1);
        const w = Math.max((b.x2 - b.x1) * scale, 1.5), h = Math.max((b.y2 - b.y1) * scale, 1.5);
        const filled = el.backgroundColor !== "transparent";
        ctx.fillStyle = filled ? el.backgroundColor : el.type === "text" ? el.strokeColor : "rgba(0,0,0,0.06)";
        if (el.type === "text") ctx.globalAlpha *= 0.45;
        ctx.fillRect(x, y, w, h);
        if (el.type !== "text" && el.type !== "sticky") {
          ctx.strokeStyle = el.strokeColor;
          ctx.strokeRect(x + 0.5, y + 0.5, Math.max(w - 1, 0.5), Math.max(h - 1, 0.5));
        }
      }
      ctx.globalAlpha = 1;
      // visible area
      const vx = tx(view.x1), vy = ty(view.y1), vw = (view.x2 - view.x1) * scale, vh = (view.y2 - view.y1) * scale;
      ctx.fillStyle = "rgba(105, 101, 219, 0.10)";
      ctx.fillRect(vx, vy, vw, vh);
      ctx.strokeStyle = "#6965db";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(vx, vy, vw, vh);
    });
    return () => cancelAnimationFrame(frame);
  });

  const navigate = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const { scale, ox, oy } = mapping;
    onNavigate((e.clientX - r.left - ox) / scale, (e.clientY - r.top - oy) / scale);
  };

  return (
    <div className="island minimap">
      <canvas
        ref={canvasRef}
        style={{ width: W, height: H }}
        role="img"
        aria-label="Minimap of the whole board. Click to move the view there."
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
          setFrozen(mapping);
          navigate(e);
        }}
        onPointerMove={(e) => dragging.current && navigate(e)}
        onPointerUp={() => {
          dragging.current = false;
          setFrozen(null);
        }}
        onPointerCancel={() => {
          dragging.current = false;
          setFrozen(null);
        }}
      />
    </div>
  );
}
