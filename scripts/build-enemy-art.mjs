// Builds src/data/enemy-art.json: for each enemy name, illustrations in the books that show it.
// Usage: node scripts/build-enemy-art.mjs <folder with the xhtml-simple book files>
// Only names and illustration numbers are stored, no book text.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { enemyKey } from '../src/lib/enemy-key.js';

const dir = process.argv[2];
if (!dir) throw new Error('Pass the folder with the book files.');

const ROMAN = { I: 1, V: 5, X: 10, L: 50 };
const romanToInt = (s) => [...s].reduce((t, c, i) => t + (ROMAN[s[i + 1]] > ROMAN[c] ? -ROMAN[c] : ROMAN[c]), 0);
const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&rsquo;/g, '’').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
const strip = (s) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');

const books = readdirSync(dir).filter((f) => f.endsWith('.htm')).sort().map((f) => {
  const code = f.slice(0, -4);
  const parts = readFileSync(`${dir}/${f}`, 'utf8').split(/<h3>\s*<a id="sect(\d+)"/);
  const sections = [];
  for (let i = 1; i < parts.length; i += 2) {
    const html = parts[i + 1];
    const ill = /\[Illustration ([IVXL]+)\]/.exec(html);
    const enemies = [...html.matchAll(/<p class="combat">([\s\S]*?)<\/p>/g)].map((m) => enemyKey(strip(m[1]).split(':')[0]));
    sections.push({ id: `sect${parts[i]}`, ill: ill ? romanToInt(ill[1]) : undefined, enemies });
  }
  return { code, sections };
});

// Common enemies whose fights have no illustration of their own, picked by hand from the books' art.
const CURATED = {
  giak: [['01fftd', 4], ['09tcof', 9]],
  doomwolf: [['09tcof', 9], ['01fftd', 4]],
  'giak + doomwolf': [['01fftd', 4], ['09tcof', 9]],
};

const names = new Set(books.flatMap((b) => b.sections.flatMap((s) => s.enemies)).filter((n) => n.length >= 3));
const art = {};
for (const name of [...names].sort()) {
  const found = [];
  for (const b of books) {
    for (const s of b.sections) {
      if (!s.ill) continue;
      // Only illustrations in a section where you fight this enemy: other sections often show something else.
      if (s.enemies.includes(name)) found.push({ code: b.code, ill: s.ill });
    }
  }
  if (found.length) art[name] = found.slice(0, 4).map((f) => [f.code, f.ill]);
}
Object.assign(art, CURATED);
writeFileSync(new URL('../src/data/enemy-art.json', import.meta.url), JSON.stringify(art));
console.log(`${Object.keys(art).length} of ${names.size} enemy names have illustrations.`);
