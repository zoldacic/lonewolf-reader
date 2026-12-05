import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  choicesIn, choiceTarget, combatsIn, disciplineInfo, isDeathSection, looksLikeBook, parseCombatText, parseGamebook,
} from '../src/lib/gamebook';
import { RULES } from '../src/lib/rules';
import { BOOKS, bookFromHtml } from '../src/lib/books';
import { romanToInt } from '../src/components/BookContent';

const html = readFileSync(join(__dirname, 'fixtures/minibook.htm'), 'utf8');

describe('parseGamebook (xhtml-simple edition)', () => {
  const gb = parseGamebook(html);

  it('reads the title and contents, skipping the book’s own table of contents', () => {
    expect(gb.title).toBe('Test of the Dark');
    expect(gb.contents.map((c) => [c.id, c.title, c.numbered])).toEqual([
      ['gamerulz', 'The Game Rules', false],
      ['action', 'Action Chart', false],
      ['numbered', 'Numbered Sections', true],
      ['footnotz', 'Footnotes', false],
    ]);
  });

  it('splits the numbered sections', () => {
    expect(gb.numberedCount).toBe(3);
    expect(gb.sections.get('sect1')!.textContent).toContain('hurry to the King');
    expect(gb.sections.get('sect1')!.textContent).not.toContain('Kraan');
    expect(gb.sectionTitles.get('sect2')).toBe('2');
  });

  it('maps anchors to the section containing them', () => {
    expect(gb.anchors.get('discplnz')).toBe('gamerulz');
    expect(gb.anchors.get('hunting')).toBe('gamerulz');
    expect(gb.anchors.get('sect2-1')).toBe('sect2');
    expect(gb.anchors.get('sect2-1-foot')).toBe('footnotz');
  });

  it('decodes HTML entities', () => {
    expect(gb.sections.get('gamerulz')!.textContent).toContain('Lone Wolf’s skills—choose five.');
  });

  it('leads a choice by its "turn to", not an Action Chart link before it (Book 2, §217)', () => {
    const div = document.createElement('div');
    div.innerHTML = '<p class="choice">If you wish to pay him, remember to mark it on your <a href="#action">Action Chart</a> and <a href="#sect199">turn to 199</a>.</p><p class="choice">If you wish to leave the inn now, <a href="#sect143">turn to 143</a>.</p>';
    expect(choiceTarget(div.firstElementChild!)).toBe('sect199');
    expect(choicesIn(div)).toEqual(['sect199', 'sect143']);
  });

  it('extracts choices, combats and death sections', () => {
    expect(choicesIn(gb.sections.get('sect1')!)).toEqual(['sect2', 'sect3']);
    expect(combatsIn(gb.sections.get('sect2')!)).toEqual([
      { name: 'Kraan', combatSkill: 16, endurance: 24 },
      { name: 'Sewer Door', combatSkill: 13, endurance: 35 },
    ]);
    expect(isDeathSection(gb.sections.get('sect3')!)).toBe(true);
    expect(isDeathSection(gb.sections.get('sect2')!)).toBe(false);
  });

  it('rejects files that are not books', () => {
    expect(looksLikeBook('<html><body>hi</body></html>')).toBe(false);
    expect(looksLikeBook(html)).toBe(true);
    expect(() => parseGamebook('<html><body>hi</body></html>')).toThrow(/not a Project Aon book/);
  });
});

describe('disciplineInfo', () => {
  it('finds descriptions under the Disciplines heading', () => {
    const info = disciplineInfo(parseGamebook(html), ['Hunting', 'Camouflage']);
    expect([...info.keys()]).toEqual(['Hunting']);
    expect(info.get('Hunting')!.textContent).toContain('Eat for free.');
  });
});

describe('helpers', () => {
  it('parses combat lines', () => {
    expect(parseCombatText('Altan: COMBAT SKILL 28   ENDURANCE (TARGET points) 50')).toEqual({ name: 'Altan', combatSkill: 28, endurance: 50 });
    expect(parseCombatText('Nothing here')).toBeUndefined();
  });
  it('identifies a book from its title', () => {
    expect(bookFromHtml(html)?.code).toBe('01fftd');
    expect(bookFromHtml('<title>Wolf&rsquo;s Bane</title>')?.code).toBe('19wb');
    expect(bookFromHtml('<title>Something else</title>')).toBeUndefined();
  });
  it('converts roman numerals', () => {
    expect([romanToInt('I'), romanToInt('IV'), romanToInt('IX'), romanToInt('XIV'), romanToInt('XX')]).toEqual([1, 4, 9, 14, 20]);
  });
});

// Optional check against real downloaded books (not stored in this repo, see README):
//   LWR_BOOKS_DIR=/path/to/folder/with/01fftd.htm... npm test
const dir = process.env.LWR_BOOKS_DIR;
describe.runIf(!!dir)('real Project Aon books', () => {
  for (const b of BOOKS) {
    it(`${b.number}. ${b.title}`, () => {
      const file = join(dir!, `${b.code}.htm`);
      if (!existsSync(file)) return;
      const src = readFileSync(file, 'utf8');
      expect(bookFromHtml(src)?.code).toBe(b.code);
      const gb = parseGamebook(src);
      expect(gb.numberedCount).toBeGreaterThanOrEqual(300);
      for (let n = 1; n <= gb.numberedCount; n++) expect(gb.sections.has(`sect${n}`)).toBe(true);
      // Every choice leads somewhere that exists.
      for (const [id, el] of gb.sections) {
        for (const t of choicesIn(el)) expect(gb.anchors.has(t), `${id} -> ${t}`).toBe(true);
      }
      // Every combat line parses.
      const lines = [...gb.sections.values()].flatMap((el) => [...el.querySelectorAll('.combat')]);
      const parsed = [...gb.sections.values()].flatMap((el) => combatsIn(el));
      expect(parsed.length).toBe(lines.length);
      expect(gb.contents.some((c) => c.id === 'gamerulz')).toBe(true);
      // Every discipline of the series has a description in the book.
      const names = RULES[b.series].disciplines;
      const info = disciplineInfo(gb, names);
      expect(names.filter((n) => !info.has(n))).toEqual([]);
      for (const n of names) expect(info.get(n)!.textContent!.trim().length, n).toBeGreaterThan(80);
    });
  }
});
