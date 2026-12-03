// Pictures for the combat screen: the books' own illustrations of the enemy.
import art from '../data/enemy-art.json';
import { illustrationUrl } from './aon';
import { bookByCode } from './books';
import { enemyKey } from './enemy-key.js';
import { romanToInt } from '../components/BookContent';

export interface EnemyArt {
  url: string;
  /** Where the picture comes from, e.g. "Book 1, illustration IV". */
  source: string;
}

const INDEX = art as unknown as Record<string, [string, number][]>;
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'XXII', 'XXIII', 'XXIV', 'XXV'];

const make = (code: string, n: number): EnemyArt => ({
  url: illustrationUrl(code, n),
  source: `Book ${bookByCode(code)?.number ?? '?'}, illustration ${ROMAN[n] ?? n}`,
});

/** Name keys to try, most specific first: "Helkona Drakkarim" -> helkona drakkarim, drakkarim. */
function keys(name: string): string[] {
  const full = enemyKey(name);
  const parts = full.split(/\s*(?:\+|&|\band\b)\s*/).map(enemyKey).filter(Boolean);
  const last = parts.map((p) => enemyKey(p.split(/\s+/).at(-1) ?? ''));
  return [...new Set([full, ...parts, ...last])].filter((k) => k.length >= 3);
}

/**
 * The best illustration of this enemy: the one in the fight's own section, else one
 * from a fight against the same kind of enemy (this book first), else none.
 */
export function enemyArt(bookCode: string, section: Element | undefined, enemyName: string): EnemyArt | undefined {
  const marker = section?.querySelector('.illustration')?.textContent ?? '';
  const own = /Illustration\s+([IVXL]+)/i.exec(marker);
  if (own) return make(bookCode, romanToInt(own[1].toUpperCase()));
  for (const k of keys(enemyName)) {
    const found = INDEX[k];
    if (!found?.length) continue;
    const [code, n] = found.find(([c]) => c === bookCode) ?? found[0];
    return make(code, n);
  }
  return undefined;
}
