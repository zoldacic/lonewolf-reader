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

// Words that say what someone does, not what they are: only used for an exact name.
const GENERIC = new Set(['bodyguard', 'courier', 'horseman', 'madman', 'bargee', 'guard', 'warrior', 'leader', 'captain', 'sergeant', 'soldier']);

/** Name keys to try, most specific first: "Helkona Drakkarim" -> helkona drakkarim, drakkarim. */
function keys(name: string): string[] {
  const full = enemyKey(name);
  const parts = full.split(/\s*(?:\+|&|\band\b)\s*/).map(enemyKey).filter(Boolean);
  const words = parts.map((p) => p.split(/\s+/));
  const last = words.map((w) => enemyKey(w.at(-1) ?? ''));
  // Then any word: "Drakkarim Warrior" -> drakkarim.
  const any = words.flat().map(enemyKey);
  const rest = [...parts, ...last, ...any].filter((k) => !GENERIC.has(k));
  return [...new Set([full, ...rest])].filter((k) => k.length >= 4);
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
