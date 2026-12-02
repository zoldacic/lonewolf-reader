import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildMap, revealMap } from '../src/lib/bookmap';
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
