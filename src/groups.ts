import type { Bounds, SceneElement } from "./types";
import { detachFromStatic, getCommonBounds, isConnector, randomId, translateElement } from "./geometry";

/** The outermost group an element belongs to, if any. */
export const outerGroup = (el: SceneElement) => el.groupIds?.[el.groupIds.length - 1];

/** Grows a set of ids so that every group touched by it is selected as a whole. */
export const expandToGroups = (elements: SceneElement[], ids: Set<string>): Set<string> => {
  const groups = new Set<string>();
  for (const el of elements) {
    const g = ids.has(el.id) ? outerGroup(el) : undefined;
    if (g) groups.add(g);
  }
  if (!groups.size) return ids;
  const out = new Set(ids);
  for (const el of elements) {
    const g = outerGroup(el);
    if (g && groups.has(g)) out.add(el.id);
  }
  return out;
};

/** Ids of the element plus, if it's grouped, the rest of its outermost group. */
export const groupMembers = (elements: SceneElement[], el: SceneElement): string[] => {
  const g = outerGroup(el);
  return g ? elements.filter((e) => outerGroup(e) === g).map((e) => e.id) : [el.id];
};

/**
 * The selection as independent "units": each outermost group counts as one,
 * as does each ungrouped element. Arrows attached to a shape are left out,
 * because they follow their shapes anyway.
 */
export const selectionUnits = (elements: SceneElement[], ids: Set<string>): SceneElement[][] => {
  const units = new Map<string, SceneElement[]>();
  for (const el of elements) {
    if (!ids.has(el.id)) continue;
    const g = outerGroup(el);
    if (!g && isConnector(el) && (el.startBinding || el.endBinding)) continue;
    const key = g ?? `#${el.id}`;
    const unit = units.get(key);
    if (unit) unit.push(el);
    else units.set(key, [el]);
  }
  return [...units.values()];
};

/** Puts the selected elements in one new group (nesting any groups inside it). */
export const groupSelection = (elements: SceneElement[], ids: Set<string>): SceneElement[] => {
  const groupId = randomId();
  return elements.map((el) =>
    ids.has(el.id) ? { ...el, groupIds: [...(el.groupIds ?? []), groupId], version: el.version + 1 } : el,
  );
};

/** Removes the outermost group from every selected element. */
export const ungroupSelection = (elements: SceneElement[], ids: Set<string>): SceneElement[] =>
  elements.map((el) => {
    if (!ids.has(el.id) || !el.groupIds?.length) return el;
    const groupIds = el.groupIds.slice(0, -1);
    return { ...el, groupIds: groupIds.length ? groupIds : undefined, version: el.version + 1 };
  });

/** Gives copied elements fresh group ids so they don't join the originals' groups. */
export const remapGroups = (copies: SceneElement[]): SceneElement[] => {
  const map = new Map<string, string>();
  const fresh = (g: string) => map.get(g) ?? (map.set(g, randomId()), map.get(g)!);
  return copies.map((el) => (el.groupIds ? { ...el, groupIds: el.groupIds.map(fresh) } : el));
};

export type AlignMode = "left" | "centerX" | "right" | "top" | "centerY" | "bottom";
export type DistributeMode = "horizontal" | "vertical";

const moveUnits = (
  elements: SceneElement[],
  ids: Set<string>,
  offsets: Map<SceneElement, [number, number]>,
): SceneElement[] => {
  const moved = new Map<string, SceneElement>();
  for (const [el, [dx, dy]] of offsets) {
    if (dx || dy) moved.set(el.id, translateElement(detachFromStatic(el, ids), dx, dy));
  }
  return moved.size ? elements.map((el) => moved.get(el.id) ?? el) : elements;
};

/** Lines the selection's units up against the edge or centre of their common bounds. */
export const alignSelection = (elements: SceneElement[], ids: Set<string>, mode: AlignMode): SceneElement[] => {
  const units = selectionUnits(elements, ids);
  if (units.length < 2) return elements;
  const all = getCommonBounds(units.flat())!;
  const offsets = new Map<SceneElement, [number, number]>();
  for (const unit of units) {
    const b = getCommonBounds(unit)!;
    let dx = 0, dy = 0;
    if (mode === "left") dx = all.x1 - b.x1;
    else if (mode === "right") dx = all.x2 - b.x2;
    else if (mode === "centerX") dx = (all.x1 + all.x2) / 2 - (b.x1 + b.x2) / 2;
    else if (mode === "top") dy = all.y1 - b.y1;
    else if (mode === "bottom") dy = all.y2 - b.y2;
    else dy = (all.y1 + all.y2) / 2 - (b.y1 + b.y2) / 2;
    for (const el of unit) offsets.set(el, [dx, dy]);
  }
  return moveUnits(elements, ids, offsets);
};

/** Spaces three or more units so the gaps between them are equal; the outer two stay put. */
export const distributeSelection = (
  elements: SceneElement[],
  ids: Set<string>,
  mode: DistributeMode,
): SceneElement[] => {
  const units = selectionUnits(elements, ids);
  if (units.length < 3) return elements;
  const h = mode === "horizontal";
  const lo = (b: Bounds) => (h ? b.x1 : b.y1);
  const hi = (b: Bounds) => (h ? b.x2 : b.y2);
  const items = units
    .map((unit) => ({ unit, b: getCommonBounds(unit)! }))
    .sort((a, b) => lo(a.b) + hi(a.b) - (lo(b.b) + hi(b.b)));
  const span = Math.max(...items.map((i) => hi(i.b))) - Math.min(...items.map((i) => lo(i.b)));
  const total = items.reduce((s, i) => s + hi(i.b) - lo(i.b), 0);
  const gap = (span - total) / (items.length - 1);
  const offsets = new Map<SceneElement, [number, number]>();
  let cursor = lo(items[0].b);
  for (const { unit, b } of items) {
    const d = cursor - lo(b);
    for (const el of unit) offsets.set(el, h ? [d, 0] : [0, d]);
    cursor += hi(b) - lo(b) + gap;
  }
  return moveUnits(elements, ids, offsets);
};

/**
 * Tidies two or more units into a grid of roughly square shape, keeping their reading
 * order (top to bottom, then left to right). The grid starts at the selection's top-left.
 */
export const arrangeInGrid = (elements: SceneElement[], ids: Set<string>, gap = 24): SceneElement[] => {
  const units = selectionUnits(elements, ids);
  if (units.length < 2) return elements;
  const items = units.map((unit) => ({ unit, b: getCommonBounds(unit)! }));
  const all = getCommonBounds(units.flat())!;
  const cols = Math.ceil(Math.sqrt(items.length));
  const cellW = Math.max(...items.map((i) => i.b.x2 - i.b.x1));
  const cellH = Math.max(...items.map((i) => i.b.y2 - i.b.y1));
  items.sort((a, b) => a.b.y1 - b.b.y1);
  const ordered: typeof items = [];
  for (let r = 0; r < items.length; r += cols) {
    ordered.push(...items.slice(r, r + cols).sort((a, b) => a.b.x1 - b.b.x1));
  }
  const offsets = new Map<SceneElement, [number, number]>();
  ordered.forEach(({ unit, b }, i) => {
    const x = all.x1 + (i % cols) * (cellW + gap);
    const y = all.y1 + Math.floor(i / cols) * (cellH + gap);
    for (const el of unit) offsets.set(el, [x - b.x1, y - b.y1]);
  });
  return moveUnits(elements, ids, offsets);
};
