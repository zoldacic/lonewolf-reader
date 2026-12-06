import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildMap, regionShape, revealMap, terrainRegions, unexploredSections } from '../src/lib/bookmap';
import { parseGamebook } from '../src/lib/gamebook';
import { BOOKS } from '../src/lib/books';

const html = readFileSync(join(__dirname, 'fixtures/minibook.htm'), 'utf8');

describe('buildMap', () => {
  it('lays sections out in rows by distance from section 1', () => {
    const m = buildMap(parseGamebook(html));
    expect(m.edges.get('sect1')).toEqual(['sect2', 'sect3']);
    expect([...m.nodes.values()].map((n) => [n.id, n.depth])).toEqual([['sect1', 0], ['sect2', 1], ['sect3', 1]]);
    expect(m.nodes.get('sect2')!.x).toBeLessThan(m.nodes.get('sect3')!.x);
  });

  it('gives the same layout every time', () => {
    const a = buildMap(parseGamebook(html));
    const b = buildMap(parseGamebook(html));
    expect([...a.nodes.values()]).toEqual([...b.nodes.values()]);
  });
});

describe('revealMap', () => {
  const m = buildMap(parseGamebook(html));
  it('shows explored sections and their choices as unknowns', () => {
    const v = revealMap(m, ['sect1'], ['sect1'], 'sect1');
    expect([...v.shown]).toEqual([['sect1', 'current'], ['sect2', 'unknown'], ['sect3', 'unknown']]);
    expect(v.arrows).toEqual([{ from: 'sect1', to: 'sect2', taken: false }, { from: 'sect1', to: 'sect3', taken: false }]);
  });
  it('marks this attempt’s route and keeps earlier explorations', () => {
    // An earlier attempt died at 3; this attempt went 1 -> 2.
    const v = revealMap(m, ['sect1', 'sect3', 'sect2'], ['sect1', 'sect2'], 'sect2');
    expect(v.shown.get('sect1')).toBe('path');
    expect(v.shown.get('sect2')).toBe('current');
    expect(v.shown.get('sect3')).toBe('explored');
    expect(v.arrows.find((a) => a.from === 'sect1' && a.to === 'sect2')!.taken).toBe(true);
    expect(v.arrows.find((a) => a.from === 'sect1' && a.to === 'sect3')!.taken).toBe(false);
  });
  it('shows nothing before the adventure starts', () => {
    expect(revealMap(m, [], [], 'gamerulz').shown.size).toBe(0);
  });
});

const dir = process.env.LWR_BOOKS_DIR;
describe.runIf(!!dir)('maps of real books', () => {
  for (const b of BOOKS) {
    it(`${b.number}. ${b.title}`, () => {
      const file = join(dir!, `${b.code}.htm`);
      if (!existsSync(file)) return;
      const gb = parseGamebook(readFileSync(file, 'utf8'));
      const m = buildMap(gb);
      expect(m.nodes.size).toBe(gb.numberedCount);
      const spots = new Set([...m.nodes.values()].map((n) => `${n.x},${n.y}`));
      expect(spots.size).toBe(m.nodes.size); // no two sections on the same spot
      const rows = Math.max(...[...m.nodes.values()].map((n) => n.depth)) + 1;
      const perRow = new Map<number, number>();
      for (const n of m.nodes.values()) perRow.set(n.depth, (perRow.get(n.depth) ?? 0) + 1);
      const widest = Math.max(...perRow.values());
      console.log(`${b.code}: ${m.nodes.size} sections, ${rows} rows, widest row ${widest}`);
    });
  }
});

describe('terrainRegions', () => {
  // 1 -> 2 -> 3 in a forest, 2 -> 4 in a cave, 3 -> 5 in the forest again but far away.
  const node = (id: string, x: number, y: number, terrain?: 'forest' | 'cave') => [id, { id, number: Number(id.slice(4)), depth: y / 56, x, y, terrain }] as const;
  const map = {
    nodes: new Map([node('sect1', 0, 0, 'forest'), node('sect2', 0, 56, 'forest'), node('sect3', 0, 112, 'forest'), node('sect4', 34, 112, 'cave'), node('sect5', 300, 600, 'forest')]),
    edges: new Map([['sect1', ['sect2']], ['sect2', ['sect3', 'sect4']], ['sect3', ['sect5']]]),
    directions: new Map(),
  };
  it('joins connected sections of the same kind into one region', () => {
    const v = revealMap(map, ['sect1', 'sect2', 'sect3', 'sect4', 'sect5'], ['sect1', 'sect2', 'sect3', 'sect5'], 'sect5');
    const r = terrainRegions(map, v);
    const forest = r.filter((x) => x.terrain === 'forest');
    expect(forest.map((x) => x.sections.sort())).toEqual([['sect1', 'sect2', 'sect3'], ['sect5']]);
    expect(forest[0].links).toEqual([['sect1', 'sect2'], ['sect2', 'sect3']]);
    expect(forest[0].middle).toBe('sect2');
    expect(r.find((x) => x.terrain === 'cave')!.sections).toEqual(['sect4']);
  });
  it('fills in between near sections of a region, not just along its choices', () => {
    // 1 -> 2 and 1 -> 3, with 2 and 3 side by side in the next row: the gap between 2 and 3 fills in.
    const m = {
      nodes: new Map([node('sect1', 0, 0, 'forest'), node('sect2', -34, 56, 'forest'), node('sect3', 34, 56, 'forest')]),
      edges: new Map([['sect1', ['sect2', 'sect3']]]),
      directions: new Map(),
    };
    const v = revealMap(m, ['sect1', 'sect2', 'sect3'], ['sect1', 'sect2'], 'sect2');
    const forest = terrainRegions(m, v)[0];
    expect(forest.links).toHaveLength(2);
    const shape = regionShape(m, forest);
    expect(shape.bands.map((x) => [...x].sort().join('>')).sort()).toEqual(['sect1>sect2', 'sect1>sect3', 'sect2>sect3']);
    expect(shape.triangles).toEqual([['sect1', 'sect2', 'sect3']]);
  });
  it('leaves out sections not explored yet', () => {
    const v = revealMap(map, ['sect1'], ['sect1'], 'sect1');
    expect(terrainRegions(map, v)).toEqual([{ terrain: 'forest', sections: ['sect1'], links: [], middle: 'sect1' }]);
  });
});

describe('unexploredSections', () => {
  const m = buildMap(parseGamebook(html));
  it('lists every section no attempt reached, marking those a choice away', () => {
    expect(unexploredSections(m, [], ['sect1'], 'sect1')).toEqual([{ id: 'sect2', near: true }, { id: 'sect3', near: true }]);
  });
  it('counts earlier attempts, not just this one', () => {
    expect(unexploredSections(m, ['sect1', 'sect3'], ['sect1', 'sect2'], 'sect2')).toEqual([]);
    expect(unexploredSections(m, ['sect1', 'sect2'], ['sect1'], 'sect1')).toEqual([{ id: 'sect3', near: true }]);
  });
});
