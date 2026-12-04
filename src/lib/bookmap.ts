// A map of a book's numbered sections: one node per section, an arrow for each choice.
// The layout is computed from the book alone (no randomness), so the same book always
// gives the same map; what is shown of it depends on how far the reader has explored.
import { choicesIn, isNumberedId, sectionNumber, type Gamebook } from './gamebook';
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
      const to = target(p.querySelector('a[href^="#"]')?.getAttribute('href')?.slice(1));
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
