// Builds src/data/enemy-art.json: for each enemy name, illustrations in the books that show it.
// Usage: node scripts/build-enemy-art.mjs <folder with the xhtml-simple book files>
// Only names and illustration numbers are stored, no book text.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { enemyKey } from '../src/lib/enemy-key.js';

const dir = process.argv[2];
if (!dir) throw new Error('Pass the folder with the book files.');

const ROMAN = { I: 1, V: 5, X: 10, L: 50 };
const romanToInt = (s) => [...s].reduce((t, c, i) => t + (ROMAN[s[i + 1]] > ROMAN[c] ? -ROMAN[c] : ROMAN[c]), 0);
const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&rsquo;/g, '’').replace(/&uuml;/g, 'ü').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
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
  kraan: [['01fftd', 3], ['25totw', 10]],
  vordak: [['01fftd', 3]],
  helghast: [['02fotw', 8], ['02fotw', 4]],
  barbarian: [['03tcok', 12]],
  drakkarim: [['12tmod', 1], ['05sots', 17]],
  akataz: [['10tdot', 4]],
  ghoul: [['09tcof', 6]],
  ciquali: [['10tdot', 2], ['15tdc', 20]],
  deathstalker: [['21votm', 12]],
  agtah: [['11tpot', 9]],
  vazhag: [['13tplor', 17]],
  beastman: [['07cd', 8]],
  beastmen: [['07cd', 8]],
  zombie: [['14tcok', 11]],
  lekhor: [['07cd', 12]],
  serpent: [['07cd', 12], ['25totw', 5]],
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
// Hand-picked pictures go first; pictures from the fights themselves follow.
for (const [k, v] of Object.entries(CURATED)) art[k] = [...v, ...(art[k] ?? []).filter(([c, n]) => !v.some(([c2, n2]) => c2 === c && n2 === n))].slice(0, 4);
writeFileSync(new URL('../src/data/enemy-art.json', import.meta.url), JSON.stringify(art));
console.log(`${Object.keys(art).length} of ${names.size} enemy names have illustrations.`);
