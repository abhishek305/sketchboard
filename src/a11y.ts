import type { SceneElement } from "./types";
import { getElementBounds, isConnector } from "./geometry";
import { outerGroup } from "./groups";

const TYPE_NAMES: Record<SceneElement["type"], string> = {
  rectangle: "Rectangle",
  diamond: "Diamond",
  ellipse: "Ellipse",
  line: "Line",
  arrow: "Arrow",
  freedraw: "Drawing",
  text: "Text",
  sticky: "Sticky note",
};

const quote = (t: string) => {
  const one = t.replace(/\s+/g, " ").trim();
  return one.length > 60 ? `“${one.slice(0, 57)}…”` : `“${one}”`;
};

/** A short spoken name for an element, e.g. `Rectangle “Start”` or `Arrow from “A” to “B”`. */
export const describeElement = (el: SceneElement, byId: Map<string, SceneElement>): string => {
  const name = TYPE_NAMES[el.type] ?? "Shape";
  if (isConnector(el)) {
    const end = (id?: string | null) => {
      const other = id ? byId.get(id) : undefined;
      if (!other) return null;
      return other.text?.trim() ? quote(other.text) : (TYPE_NAMES[other.type] ?? "shape").toLowerCase();
    };
    const from = end(el.startBinding), to = end(el.endBinding);
    if (from && to) return `${name} from ${from} to ${to}`;
    if (from) return `${name} from ${from}`;
    if (to) return `${name} to ${to}`;
    return name;
  }
  if (el.text?.trim()) return `${name} ${quote(el.text)}`;
  return name;
};

/**
 * Keyboard navigation order: groups count as one stop, ordered top-to-bottom then
 * left-to-right (rows are 24px tall so slightly offset shapes still read as one row).
 * Each stop is the list of element ids it selects.
 */
export const navigationStops = (elements: SceneElement[]): { ids: string[]; lead: SceneElement; y: number; x: number }[] => {
  const units = new Map<string, SceneElement[]>();
  for (const el of elements) {
    const key = outerGroup(el) ?? `#${el.id}`;
    const u = units.get(key);
    if (u) u.push(el);
    else units.set(key, [el]);
  }
  const stops = [...units.values()].map((els) => {
    let x1 = Infinity, y1 = Infinity;
    for (const el of els) {
      const b = getElementBounds(el);
      x1 = Math.min(x1, b.x1);
      y1 = Math.min(y1, b.y1);
    }
    // shapes before the arrows that join them
    const lead = els.find((e) => !isConnector(e)) ?? els[0];
    return { ids: els.map((e) => e.id), lead, x: x1, y: y1 };
  });
  stops.sort((a, b) => Math.round(a.y / 24) - Math.round(b.y / 24) || a.x - b.x);
  // an attached arrow reads best straight after the shape it starts from
  const isAttached = (st: (typeof stops)[number]) =>
    st.ids.length === 1 && isConnector(st.lead) && !!(st.lead.startBinding || st.lead.endBinding);
  const ordered = stops.filter((st) => !isAttached(st));
  const attached = stops.filter(isAttached);
  for (const st of attached.reverse()) {
    const anchor = st.lead.startBinding ?? st.lead.endBinding;
    const at = ordered.findIndex((o) => o.ids.includes(anchor!));
    if (at === -1) ordered.push(st);
    else ordered.splice(at + 1, 0, st);
  }
  return ordered;
};

/** Spoken description of a selection made by keyboard navigation. */
export const describeStop = (
  stop: { ids: string[]; lead: SceneElement },
  index: number,
  total: number,
  byId: Map<string, SceneElement>,
) => {
  const what = stop.ids.length > 1 ? `Group of ${stop.ids.length}, first: ${describeElement(stop.lead, byId)}` : describeElement(stop.lead, byId);
  return `${what}. ${index + 1} of ${total}.`;
};
