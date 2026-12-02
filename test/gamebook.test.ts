import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  choicesIn, combatsIn, isDeathSection, parseGamebook, preprocessXml, sectionTitle, textOf,
} from '../src/lib/gamebook';

const xml = readFileSync(join(__dirname, 'fixtures/minibook.xml'), 'utf8');

describe('preprocessXml', () => {
  it('drops the DOCTYPE and its internal subset', () => {
    const out = preprocessXml(xml);
    expect(out).not.toContain('DOCTYPE');
    expect(out).not.toContain('ENTITY');
  });
  it('maps known entities, drops unknown ones and keeps XML built-ins', () => {
    expect(preprocessXml('a&ellips;b&link.project.website;c&amp;d&lt;')).toBe('a…bc&amp;d&lt;');
    expect(preprocessXml('&ch.ampersand;')).toBe('&amp;');
  });
});

describe('parseGamebook', () => {
  const gb = parseGamebook(xml);

  it('reads the title and the contents list', () => {
    expect(gb.title).toBe('Test of the Dark');
    expect(gb.contents.map((c) => [c.id, c.numbered])).toEqual([
      ['gamerulz', false], ['action', false], ['numbered', true],
    ]);
  });

  it('indexes pages and numbered sections, but not the container', () => {
    expect([...gb.sections.keys()].sort()).toEqual(['action', 'gamerulz', 'sect1', 'sect2', 'sect3']);
    expect(gb.numberedCount).toBe(3);
  });

  it('maps nested anchors to the page that contains them', () => {
    expect(gb.anchors.get('discplnz')).toBe('gamerulz');
    expect(gb.anchors.get('hunting')).toBe('gamerulz');
    expect(gb.anchors.get('sect2-1-foot')).toBe('sect2');
    expect(gb.anchors.get('sect1')).toBe('sect1');
  });

  it('expands <ch.*> elements in text', () => {
    const p = gb.sections.get('gamerulz')!.querySelector('#discplnz p')!;
    expect(textOf(p)).toBe('Lone Wolf’s skills—choose five.');
  });

  it('extracts choices, combats and death sections', () => {
    expect(choicesIn(gb.sections.get('sect1')!)).toEqual(['sect2', 'sect3']);
    expect(combatsIn(gb.sections.get('sect2')!)).toEqual([{ name: 'Kraan', combatSkill: 16, endurance: 24 }]);
    expect(combatsIn(gb.sections.get('sect1')!)).toEqual([]);
    expect(isDeathSection(gb.sections.get('sect3')!)).toBe(true);
    expect(isDeathSection(gb.sections.get('sect2')!)).toBe(false);
    expect(sectionTitle(gb.sections.get('sect2')!)).toBe('2');
  });

  it('rejects non-gamebook XML', () => {
    expect(() => parseGamebook('<html/>')).toThrow(/Not a gamebook/);
    expect(() => parseGamebook('<gamebook><oops></gamebook>')).toThrow(/parse/);
  });
});
