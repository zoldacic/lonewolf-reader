// A map of a book's numbered sections: one node per section, an arrow for each choice.
// The layout is computed from the book alone (no randomness), so the same book always
// gives the same map; what is shown of it depends on how far the reader has explored.
import { choicesIn, choiceTarget, isNumberedId, sectionNumber, type Gamebook } from './gamebook';
import { choiceDirection, DIRECTION_X, sectionTerrain, type Direction, type Terrain } from './terrain';

export const DX = 34; // horizontal distance between neighbours in a row
export const DY = 56; // vertical distance between rows

export interface MapNode {
  id: string;
  number: number;
  /** Row: shortest number of choices from the first section. */
  depth: number;
  x: number;
  y: number;
  /** Where it takes place, from its words or else from the section leading to it. */
  terrain?: Terrain;
}

export interface BookMap {
  nodes: Map<string, MapNode>;
  /** Numbered sections each section's choices lead to. */
  edges: Map<string, string[]>;
  /** Compass direction of a choice, when the text gives one, by "from>to". */
  directions: Map<string, Direction>;
}

export function buildMap(gb: Gamebook): BookMap {
  const ids = [...gb.sections.keys()].filter(isNumberedId).sort((a, b) => sectionNumber(a)! - sectionNumber(b)!);
  const edges = new Map<string, string[]>();
  const directions = new Map<string, Direction>();
  // Sideways pull of a choice on the layout: west and left to the left, east and right to the right.
  const pull = new Map<string, number>();
  const target = (t: string | undefined) => (t && (isNumberedId(t) ? t : gb.anchors.get(t))) || undefined;
  for (const id of ids) {
    const section = gb.sections.get(id)!;
    const targets = choicesIn(section)
      .map(target)
      .filter((t): t is string => !!t && isNumberedId(t) && gb.sections.has(t) && t !== id);
    edges.set(id, [...new Set(targets)]);
    for (const p of Array.from(section.querySelectorAll('p.choice'))) {
      const to = target(choiceTarget(p));
      if (!to || !targets.includes(to) || pull.has(`${id}>${to}`)) continue;
      const { dir, side } = choiceDirection(p.textContent ?? '');
      if (dir) directions.set(`${id}>${to}`, dir);
      const x = dir ? DIRECTION_X[dir] : side ?? 0;
      if (x) pull.set(`${id}>${to}`, x);
    }
  }

  // Rows by breadth-first search from section 1. Sections it can't reach (e.g. the start
  // of a second part) start a new search below what has been placed so far.
  const depth = new Map<string, number>();
  let base = 0;
  for (const root of ids) {
    if (depth.has(root)) continue;
    depth.set(root, base);
    const queue = [root];
    let deepest = base;
    while (queue.length) {
      const id = queue.shift()!;
      const d = depth.get(id)!;
      deepest = Math.max(deepest, d);
      for (const t of edges.get(id)!) {
        if (!depth.has(t)) {
          depth.set(t, d + 1);
          queue.push(t);
        }
      }
    }
    base = deepest + 1;
  }

  // Order each row by the average position of the sections leading into it (from rows
  // above), so arrows mostly run straight down; ties keep section-number order.
  const parents = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const [from, tos] of edges) for (const t of tos) parents.get(t)!.push(from);
  const rows: string[][] = [];
  for (const id of ids) (rows[depth.get(id)!] ??= []).push(id);

  const nodes = new Map<string, MapNode>();
  rows.forEach((row, d) => {
    const key = (id: string) => {
      const xs = parents.get(id)!.map((p) => nodes.get(p)?.x).filter((x): x is number => x !== undefined);
      if (!xs.length) return 0;
      // A choice that goes west sits left of its parent, one going east to the right.
      const sideways = parents.get(id)!.reduce((sum, p) => sum + (pull.get(`${p}>${id}`) ?? 0), 0);
      return xs.reduce((a, b) => a + b, 0) / xs.length + sideways * DX * 0.75;
    };
    const ordered = [...row].sort((a, b) => key(a) - key(b) || sectionNumber(a)! - sectionNumber(b)!);
    ordered.forEach((id, i) => {
      nodes.set(id, { id, number: sectionNumber(id)!, depth: d, x: (i - (ordered.length - 1) / 2) * DX, y: d * DY });
    });
  });
  // Terrain: from the section's own words, or carried on from the nearest section leading to it.
  const own = new Map(ids.map((id) => [id, sectionTerrain(gb.sections.get(id)!)]));
  for (const id of [...ids].sort((a, b) => nodes.get(a)!.depth - nodes.get(b)!.depth)) {
    const n = nodes.get(id)!;
    n.terrain = own.get(id) ?? parents.get(id)!.map((p) => nodes.get(p)!).filter((p) => p.depth < n.depth).find((p) => p.terrain)?.terrain;
  }
  return { nodes, edges, directions };
}

export type NodeState = 'current' | 'path' | 'explored' | 'unknown';

export interface MapView {
  /** Sections shown, with how they are drawn. */
  shown: Map<string, NodeState>;
  /** Arrows shown: from an explored section to any of its choices. */
  arrows: { from: string; to: string; taken: boolean }[];
}

/**
 * What of the map to show: every section explored in any attempt, plus the sections
 * their choices lead to (as unknowns). `path` is this attempt's route in order.
 */
export function revealMap(map: BookMap, explored: Iterable<string>, path: string[], current: string): MapView {
  const known = new Set([...explored, ...path].filter((id) => map.nodes.has(id)));
  if (map.nodes.has(current)) known.add(current);
  const onPath = new Set(path);
  const steps = new Set<string>();
  for (let i = 1; i < path.length; i++) steps.add(`${path[i - 1]}>${path[i]}`);

  const shown = new Map<string, NodeState>();
  const arrows: MapView['arrows'] = [];
  for (const id of known) {
    shown.set(id, id === current ? 'current' : onPath.has(id) ? 'path' : 'explored');
  }
  for (const id of known) {
    for (const t of map.edges.get(id) ?? []) {
      if (!shown.has(t)) shown.set(t, 'unknown');
      arrows.push({ from: id, to: t, taken: steps.has(`${id}>${t}`) });
    }
  }
  return { shown, arrows };
}

export interface TerrainRegion {
  terrain: Terrain;
  /** Explored sections in it. */
  sections: string[];
  /** Choices joining two of them, drawn as part of the region. */
  links: [string, string][];
  /** The section nearest the middle of the region, which carries its icon. */
  middle: string;
}

/** Longest link drawn into a region: further apart, and the band would cross the map. */
const MAX_LINK = 2.6 * DY;

/**
 * Explored sections in the same kind of place that a choice joins, grouped so a forest you walk
 * through several sections of is drawn as one forest. Unexplored sections show no terrain.
 */
export function terrainRegions(map: BookMap, view: MapView): TerrainRegion[] {
  const terrainOf = (id: string) => (view.shown.get(id) && view.shown.get(id) !== 'unknown' ? map.nodes.get(id)?.terrain : undefined);
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    const p = parent.get(id)!;
    if (p === id) return id;
    const root = find(p);
    parent.set(id, root);
    return root;
  };
  for (const id of view.shown.keys()) if (terrainOf(id)) parent.set(id, id);
  const links: [string, string][] = [];
  const seen = new Set<string>();
  for (const { from, to } of view.arrows) {
    const t = terrainOf(from);
    if (!t || terrainOf(to) !== t) continue;
    const key = [from, to].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    const [a, b] = [map.nodes.get(from)!, map.nodes.get(to)!];
    if (Math.hypot(a.x - b.x, a.y - b.y) > MAX_LINK) continue;
    links.push([from, to]);
    parent.set(find(from), find(to));
  }
  const groups = new Map<string, TerrainRegion>();
  for (const id of parent.keys()) {
    const root = find(id);
    const g = groups.get(root) ?? { terrain: terrainOf(id)!, sections: [], links: [], middle: id };
    g.sections.push(id);
    groups.set(root, g);
  }
  for (const l of links) groups.get(find(l[0]))!.links.push(l);
  for (const g of groups.values()) {
    const pts = g.sections.map((id) => map.nodes.get(id)!);
    const [cx, cy] = [pts.reduce((s, n) => s + n.x, 0) / pts.length, pts.reduce((s, n) => s + n.y, 0) / pts.length];
    g.middle = pts.reduce((best, n) => (Math.hypot(n.x - cx, n.y - cy) < Math.hypot(best.x - cx, best.y - cy) ? n : best)).id;
  }
  return [...groups.values()];
}

/** Sections of a region this close together are filled in between, so a region is one wide area. */
const NEAR = 1.7 * DY;

/**
 * The shape of a region: a patch for each section, bands along its choices and between sections
 * near each other, and the triangles between three near sections, so it fills out instead of
 * running along the arrows like a tube.
 */
export function regionShape(map: BookMap, region: TerrainRegion): { bands: [string, string][]; triangles: [string, string, string][] } {
  const pts = region.sections.map((id) => map.nodes.get(id)!);
  const near = (a: MapNode, b: MapNode) => Math.hypot(a.x - b.x, a.y - b.y) <= NEAR;
  const bands = new Map(region.links.map(([a, b]) => [[a, b].sort().join('|'), [a, b] as [string, string]]));
  const triangles: [string, string, string][] = [];
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      if (!near(pts[i], pts[j])) continue;
      bands.set([pts[i].id, pts[j].id].sort().join('|'), [pts[i].id, pts[j].id]);
      for (let k = j + 1; k < pts.length; k++) {
        if (near(pts[i], pts[k]) && near(pts[j], pts[k])) triangles.push([pts[i].id, pts[j].id, pts[k].id]);
      }
    }
  }
  return { bands: [...bands.values()], triangles };
}

/** Numbered sections not reached in any attempt, in order; `near` marks those a known section leads to. */
export function unexploredSections(map: BookMap, explored: Iterable<string>, path: string[], current: string): { id: string; near: boolean }[] {
  const known = new Set([...explored, ...path, current]);
  const near = new Set<string>();
  for (const id of known) for (const t of map.edges.get(id) ?? []) near.add(t);
  return [...map.nodes.keys()]
    .filter((id) => !known.has(id))
    .sort((a, b) => (sectionNumber(a) ?? 0) - (sectionNumber(b) ?? 0))
    .map((id) => ({ id, near: near.has(id) }));
}
