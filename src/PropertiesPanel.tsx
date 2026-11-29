import type { ReactNode } from "react";
import type { ArrowType, ElementType, FillStyle, StrokeStyle, StyleProps } from "./types";
import { Icons } from "./icons";

const STROKE_COLORS = ["#1e1e1e", "#e03131", "#2f9e44", "#1971c2", "#f08c00", "#9c36b5"];
const BG_COLORS = ["transparent", "#ffc9c9", "#b2f2bb", "#a5d8ff", "#ffec99", "#eebefa"];

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <fieldset className="panel-section">
    <legend>{title}</legend>
    <div className="panel-row">{children}</div>
  </fieldset>
);

const Swatches = ({
  colors,
  value,
  onPick,
}: {
  colors: string[];
  value: string;
  onPick: (c: string) => void;
}) => (
  <>
    {colors.map((c) => (
      <button
        key={c}
        className={`swatch ${value === c ? "active" : ""} ${c === "transparent" ? "transparent" : ""}`}
        style={{ background: c === "transparent" ? undefined : c }}
        title={c}
        aria-label={c}
        onClick={() => onPick(c)}
      />
    ))}
    <label className="swatch custom" title="Custom color">
      <input
        type="color"
        value={value === "transparent" ? "#ffffff" : value}
        onChange={(e) => onPick(e.target.value)}
      />
    </label>
  </>
);

function Choice<T extends string | number>({
  options,
  value,
  onPick,
}: {
  options: { value: T; label: ReactNode; title: string }[];
  value: T;
  onPick: (v: T) => void;
}) {
  return (
    <>
      {options.map((o) => (
        <button
          key={String(o.value)}
          className={`choice ${value === o.value ? "active" : ""}`}
          title={o.title}
          aria-pressed={value === o.value}
          onClick={() => onPick(o.value)}
        >
          {o.label}
        </button>
      ))}
    </>
  );
}

const stroke = (w: number) => (
  <svg width="20" height="20" viewBox="0 0 20 20"><path d="M3 10h14" stroke="currentColor" strokeWidth={w} strokeLinecap="round" /></svg>
);
const dash = (d?: string) => (
  <svg width="20" height="20" viewBox="0 0 20 20"><path d="M2 10h16" stroke="currentColor" strokeWidth="2" strokeDasharray={d} strokeLinecap="round" /></svg>
);
const sloppy = (path: string) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d={path} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
);
const fill = (kind: FillStyle) => (
  <svg width="20" height="20" viewBox="0 0 20 20">
    <defs>
      <clipPath id={`clip-${kind}`}><rect x="3" y="3" width="14" height="14" rx="2" /></clipPath>
    </defs>
    <rect x="3" y="3" width="14" height="14" rx="2" fill={kind === "solid" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" />
    {kind !== "solid" && (
      <g clipPath={`url(#clip-${kind})`} stroke="currentColor" strokeWidth="1">
        {[0, 4, 8, 12, 16, 20, 24].map((o) => <path key={o} d={`M${o - 4} 20L${o + 8} 0`} />)}
        {kind === "cross-hatch" && [0, 4, 8, 12, 16, 20, 24].map((o) => <path key={`x${o}`} d={`M${o - 4} 0L${o + 8} 20`} />)}
      </g>
    )}
  </svg>
);

interface Props {
  types: ElementType[];
  showFontSize: boolean;
  style: StyleProps;
  hasSelection: boolean;
  onChange: (patch: Partial<StyleProps>) => void;
  onReorder: (mode: "front" | "forward" | "backward" | "back") => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export function PropertiesPanel({ types, showFontSize, style, hasSelection, onChange, onReorder, onDuplicate, onDelete }: Props) {
  const has = (...t: ElementType[]) => types.some((x) => t.includes(x));
  const shapes = has("rectangle", "diamond", "ellipse");
  const strokes = has("rectangle", "diamond", "ellipse", "line", "arrow", "freedraw");
  const rough = has("rectangle", "diamond", "ellipse", "line", "arrow");

  return (
    <aside className="island panel" aria-label="Element properties">
      <Section title="Stroke">
        <Swatches colors={STROKE_COLORS} value={style.strokeColor} onPick={(c) => onChange({ strokeColor: c })} />
      </Section>

      {shapes && (
        <Section title="Background">
          <Swatches colors={BG_COLORS} value={style.backgroundColor} onPick={(c) => onChange({ backgroundColor: c })} />
        </Section>
      )}

      {shapes && style.backgroundColor !== "transparent" && (
        <Section title="Fill">
          <Choice<FillStyle>
            value={style.fillStyle}
            onPick={(v) => onChange({ fillStyle: v })}
            options={[
              { value: "hachure", label: fill("hachure"), title: "Hachure" },
              { value: "cross-hatch", label: fill("cross-hatch"), title: "Cross-hatch" },
              { value: "solid", label: fill("solid"), title: "Solid" },
            ]}
          />
        </Section>
      )}

      {strokes && (
        <Section title="Stroke width">
          <Choice<number>
            value={style.strokeWidth}
            onPick={(v) => onChange({ strokeWidth: v })}
            options={[
              { value: 1, label: stroke(1), title: "Thin" },
              { value: 2, label: stroke(2.5), title: "Bold" },
              { value: 4, label: stroke(4.5), title: "Extra bold" },
            ]}
          />
        </Section>
      )}

      {rough && (
        <Section title="Stroke style">
          <Choice<StrokeStyle>
            value={style.strokeStyle}
            onPick={(v) => onChange({ strokeStyle: v })}
            options={[
              { value: "solid", label: dash(), title: "Solid" },
              { value: "dashed", label: dash("5 4"), title: "Dashed" },
              { value: "dotted", label: dash("0.5 4"), title: "Dotted" },
            ]}
          />
        </Section>
      )}

      {rough && (
        <Section title="Sloppiness">
          <Choice<number>
            value={style.roughness}
            onPick={(v) => onChange({ roughness: v })}
            options={[
              { value: 0, label: sloppy("M3 14C7 6 12 6 17 10"), title: "Architect" },
              { value: 1, label: sloppy("M3 14C6 7 9 8 11 9s4 0 6-2"), title: "Artist" },
              { value: 2, label: sloppy("M3 14c2-6 3-2 5-5s2 3 4 0 3-3 5-2"), title: "Cartoonist" },
            ]}
          />
        </Section>
      )}

      {has("arrow", "line") && (
        <Section title="Arrow type">
          <Choice<ArrowType>
            value={style.arrowType ?? "straight"}
            onPick={(v) => onChange({ arrowType: v })}
            options={[
              { value: "straight", label: sloppy("M3 17L17 3"), title: "Straight" },
              { value: "elbow", label: sloppy("M3 16h7V4h7"), title: "Elbow (right angles)" },
            ]}
          />
        </Section>
      )}

      {showFontSize && (
        <Section title="Font size">
          <Choice<number>
            value={style.fontSize}
            onPick={(v) => onChange({ fontSize: v })}
            options={[
              { value: 16, label: "S", title: "Small" },
              { value: 24, label: "M", title: "Medium" },
              { value: 32, label: "L", title: "Large" },
              { value: 48, label: "XL", title: "Extra large" },
            ]}
          />
        </Section>
      )}

      <fieldset className="panel-section">
        <legend>Opacity</legend>
        <input
          className="range"
          type="range"
          min={10}
          max={100}
          step={10}
          value={style.opacity}
          aria-label="Opacity"
          onChange={(e) => onChange({ opacity: Number(e.target.value) })}
        />
      </fieldset>

      {hasSelection && (
        <>
          <Section title="Layers">
            <button className="choice" title="Send to back — Ctrl Shift [" onClick={() => onReorder("back")}>{Icons.toBack}</button>
            <button className="choice" title="Send backward — Ctrl [" onClick={() => onReorder("backward")}>{Icons.backward}</button>
            <button className="choice" title="Bring forward — Ctrl ]" onClick={() => onReorder("forward")}>{Icons.forward}</button>
            <button className="choice" title="Bring to front — Ctrl Shift ]" onClick={() => onReorder("front")}>{Icons.toFront}</button>
          </Section>
          <Section title="Actions">
            <button className="choice" title="Duplicate — Ctrl D" onClick={onDuplicate}>{Icons.copy}</button>
            <button className="choice danger" title="Delete — Delete" onClick={onDelete}>{Icons.trash}</button>
          </Section>
        </>
      )}
    </aside>
  );
}
