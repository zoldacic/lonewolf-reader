// Parsing of Project Aon's single-page "xhtml-simple" book edition
// (https://www.projectaon.org/en/xhtml-simple/lw/<code>.htm).
//
// Layout of that file:
//   <h1><a id="title">Book title</a></h1>
//   <div class="frontmatter"><h2><a id="gamerulz">The Game Rules</a></h2> ...</div>   (several)
//   <div class="numbered"><h2>Numbered Sections</h2>
//     <h3><a id="sect1">1</a></h3> <p>...</p> <p class="choice">... <a href="#sect141">turn to 141</a></p> ...
//   </div>
//   <div class="backmatter">...</div>

export interface Enemy {
  name: string;
  combatSkill: number;
  endurance: number;
}

export interface ContentsEntry {
  id: string;
  title: string;
  /** A container of numbered sections (most books have one, Book 5 has two parts). */
  numbered: boolean;
  /** For numbered containers: the first section in it. */
  start?: string;
}

export interface Gamebook {
  title: string;
  /** Viewable sections (front/back matter pages and numbered sections), each wrapped in a <div>. */
  sections: Map<string, Element>;
  sectionTitles: Map<string, string>;
  contents: ContentsEntry[];
  /** Maps any element id (anchor, footnote, sub-heading) to the viewable section containing it. */
  anchors: Map<string, string>;
  numberedCount: number;
}

export const isNumberedId = (id: string | null | undefined): id is string =>
  !!id && /^sect\d+$/.test(id);

export function sectionNumber(id: string): number | undefined {
  return isNumberedId(id) ? Number(id.slice(4)) : undefined;
}

const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/** The id of a heading: from its <a id>, or its own id. */
function headingId(h: Element): string | undefined {
  return h.querySelector('a[id]')?.getAttribute('id') ?? h.getAttribute('id') ?? undefined;
}

/** Quick check that a file is a Project Aon single-page book. */
export function looksLikeBook(html: string): boolean {
  return /class="numbered"/.test(html) && /id="sect1"/.test(html);
}

/**
 * A page saved by a browser (e.g. Chrome's offline pages) has its links rewritten to full
 * addresses, like "https://www.projectaon.org/en/xhtml-simple/lw/01fftd.htm#sect141".
 * Turn links to the book's own file back into links within the book ("#sect141").
 */
function relinkSavedPage(body: HTMLElement) {
  const links = Array.from(body.querySelectorAll('a[href]'));
  const fileOf = (href: string) => /^[a-z]+:\/\/[^#]*?([^/#]+)#/i.exec(href)?.[1];
  // The book's own file is the one its "turn to" links point at.
  const counts = new Map<string, number>();
  for (const a of links) {
    const href = a.getAttribute('href')!;
    const file = /#sect\d+$/.test(href) ? fileOf(href) : undefined;
    if (file) counts.set(file, (counts.get(file) ?? 0) + 1);
  }
  const own = [...counts].sort((x, y) => y[1] - x[1])[0]?.[0];
  if (!own) return;
  for (const a of links) {
    const href = a.getAttribute('href')!;
    if (fileOf(href) === own) a.setAttribute('href', href.slice(href.indexOf('#')));
  }
}

export function parseGamebook(html: string): Gamebook {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const body = doc.body;
  if (!body.querySelector('div.numbered')) throw new Error('This file is not a Project Aon book (no numbered sections found).');
  relinkSavedPage(body);

  const sections = new Map<string, Element>();
  const sectionTitles = new Map<string, string>();
  const contents: ContentsEntry[] = [];
  let numberedCount = 0;

  const wrap = (id: string, title: string, nodes: Node[]) => {
    const div = doc.createElement('div');
    div.setAttribute('data-section', id);
    for (const n of nodes) div.appendChild(n);
    sections.set(id, div);
    sectionTitles.set(id, title);
  };

  const pages = Array.from(body.children).filter(
    (d) => d.tagName === 'DIV' && /\b(frontmatter|numbered|backmatter)\b/.test(d.className),
  );
  for (const div of pages) {
    const h2 = Array.from(div.children).find((c) => c.tagName === 'H2');
    const id = h2 && headingId(h2);
    if (/\bnumbered\b/.test(div.className)) {
      const entry: ContentsEntry = { id: id ?? `numbered${contents.length}`, title: clean(h2?.textContent) || 'Numbered Sections', numbered: true };
      contents.push(entry);
      // Split the numbered container at each <h3><a id="sectN">.
      let current: { id: string; nodes: Node[] } | undefined;
      const flush = () => {
        if (!current) return;
        wrap(current.id, String(sectionNumber(current.id)), current.nodes);
        numberedCount++;
      };
      for (const node of Array.from(div.childNodes)) {
        if (node === h2) continue;
        const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : undefined;
        const hid = el?.tagName === 'H3' ? headingId(el) : undefined;
        if (hid && isNumberedId(hid)) {
          flush();
          entry.start ??= hid;
          current = { id: hid, nodes: [] };
        } else if (current) {
          current.nodes.push(node);
        }
      }
      flush();
    } else if (id && h2) {
      // The book's own table of contents has no id; the app shows its own.
      const title = clean(h2.textContent);
      contents.push({ id, title, numbered: false });
      wrap(id, title, Array.from(div.childNodes).filter((n) => n !== h2));
    }
  }

  const anchors = new Map<string, string>();
  for (const [sid, el] of sections) {
    anchors.set(sid, sid);
    for (const a of Array.from(el.querySelectorAll('[id]'))) {
      if (!anchors.has(a.getAttribute('id')!)) anchors.set(a.getAttribute('id')!, sid);
    }
  }

  return {
    title: clean(body.querySelector('h1')?.textContent) || clean(doc.title) || 'Untitled',
    sections,
    sectionTitles,
    contents,
    anchors,
    numberedCount,
  };
}

/** Parse "Kraan: COMBAT SKILL 16 ENDURANCE 24" (with optional "(TARGET points)"-style notes). */
export function parseCombatText(text: string): Enemy | undefined {
  const t = text.replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
  const m = /^(.*?):?\s*COMBAT SKILL\s*(\d+)\s*ENDURANCE(?:\s*\([^)]*\))?\s*(\d+)/i.exec(t);
  if (!m) return undefined;
  return { name: m[1].trim() || 'Enemy', combatSkill: Number(m[2]), endurance: Number(m[3]) };
}

/** Enemies from the combat lines in a section. */
export function combatsIn(section: Element): Enemy[] {
  return Array.from(section.querySelectorAll('.combat'))
    .map((p) => parseCombatText(p.textContent ?? ''))
    .filter((e): e is Enemy => !!e);
}

/**
 * The link a choice leads by: its "turn to 199", not an "Action Chart" link earlier in the sentence
 * ("If you wish to pay him, remember to mark it on your Action Chart and turn to 199").
 */
export function choiceLink(choice: Element): Element | undefined {
  const links = Array.from(choice.querySelectorAll('a[href^="#"]')).filter((a) => a.getAttribute('href')!.length > 1);
  return links.find((a) => /^#sect\d+$/.test(a.getAttribute('href')!)) ?? links.at(-1);
}

/** Where a choice leads, as a section id or anchor. */
export function choiceTarget(choice: Element): string | undefined {
  return choiceLink(choice)?.getAttribute('href')?.slice(1);
}

/** Section ids that a section's choices lead to. */
export function choicesIn(section: Element): string[] {
  return Array.from(section.querySelectorAll('.choice'))
    .map(choiceTarget)
    .filter((t): t is string => !!t);
}

export function isDeathSection(section: Element): boolean {
  return !!section.querySelector('.deadend') && choicesIn(section).length === 0;
}

const HEADING = /^H([1-6])$/;
const headingLevel = (n: Node) => {
  const m = n.nodeType === Node.ELEMENT_NODE ? HEADING.exec((n as Element).tagName) : null;
  return m ? Number(m[1]) : undefined;
};
const normName = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();

/**
 * Each discipline's description, taken from the book's own "Disciplines" rules section.
 * Headings there may carry a note, e.g. "Deliverance (Advanced Curing)".
 * Returns a map from discipline name to a <div> holding the description.
 */
export function disciplineInfo(gb: Gamebook, names: string[]): Map<string, Element> {
  const out = new Map<string, Element>();
  const pageId = gb.anchors.get('discplnz');
  const page = pageId ? gb.sections.get(pageId) : undefined;
  const start = page?.querySelector('#discplnz');
  const startHeading = start && (headingLevel(start) ? start : start.closest('h1,h2,h3,h4,h5,h6'));
  if (!page || !startHeading) return out;
  const top = headingLevel(startHeading)!;

  // Every heading between "Disciplines" and the next heading at its level or above.
  const region: Node[] = [];
  for (let n = startHeading.nextSibling; n; n = n.nextSibling) {
    const lv = headingLevel(n);
    if (lv !== undefined && lv <= top) break;
    region.push(n);
  }
  const wanted = new Map(names.map((n) => [normName(n), n]));
  region.forEach((node, i) => {
    const lv = headingLevel(node);
    if (lv === undefined) return;
    const text = normName((node as Element).textContent ?? '').replace(/\s*\(.*\)$/, '');
    const name = wanted.get(text);
    if (!name || out.has(name)) return;
    const div = page.ownerDocument.createElement('div');
    for (let j = i + 1; j < region.length; j++) {
      const l2 = headingLevel(region[j]);
      if (l2 !== undefined && l2 <= lv) break;
      div.appendChild(region[j].cloneNode(true));
    }
    out.set(name, div);
  });
  return out;
}

export interface CombatSkillHint {
  /** The sentence from the book. */
  text: string;
  /** Change to COMBAT SKILL, e.g. +4 or −2. */
  delta: number;
  /** True when the sentence has no condition or round limit, so it can be applied automatically. */
  auto: boolean;
  /** The −4 for fighting without a weapon: apply as the No weapon option rather than an extra modifier. */
  unarmed?: boolean;
  /** Only for the first rounds of the fight: "for the first two rounds of combat". */
  rounds?: number;
  /** Only from this round on: "for the second and subsequent rounds of fighting". */
  fromRound?: number;
}

const WORD_NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
/** "for the first round of this fight only", "in the first 3 rounds of combat". */
const FIRST_ROUNDS = /\b(?:for|during|in) the first (?:(\d+|two|three|four|five) )?rounds? of (?:the |this )?(?:combat|fight)(?: only)?/i;
const LATER_ROUNDS = /\bfor the (second|third) and subsequent rounds(?: of (?:the |this )?(?:combat|fight|fighting))?/i;
const CONDITIONAL = /\b(if|unless|except|instead|further|every|each|per|first|round|rounds|only|choose|possess|have the|has the)\b/i;

/** COMBAT SKILL changes the section's text asks for, e.g. "add 4 points to your COMBAT SKILL". */
export function combatSkillHints(section: Element): CombatSkillHint[] {
  const out: CombatSkillHint[] = [];
  for (const p of Array.from(section.querySelectorAll('p'))) {
    if (/\b(combat|choice)\b/.test(p.className)) continue;
    const text = (p.textContent ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
    const unarmedHere = /\b(unarmed|bare[ -]?hand(ed|s)?|open[ -]?handed|without (a|your) weapon|weaponless)\b/i.test(text);
    // Don't end a sentence at abbreviations such as "e.g.".
    const sentences = text
      .replace(/\b(e\.g|i\.e|etc)\./gi, (m) => m.replace(/\./g, '․'))
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.replace(/․/g, '.'));
    for (const sentence of sentences) {
      if (!/combat skill/i.test(sentence)) continue;
      const verb = /\b(add|adds|increase|raise|gain|deduct|subtract|reduce|lose|lower|decrease)\b/i.exec(sentence);
      if (!verb) continue;
      const after = sentence.slice(verb.index);
      const num = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.exec(after);
      if (!num || !/combat skill/i.test(after)) continue;
      // "reduce your COMBAT SKILL score to 15" sets a value; leave that to the reader.
      if (/combat skill(?: score)?\s+to\s+\d+/i.test(after)) continue;
      const n = /^\d+$/.test(num[1]) ? Number(num[1]) : WORD_NUMBERS[num[1].toLowerCase()];
      if (!n) continue;
      const sign = /^(add|adds|increase|raise|gain)$/i.test(verb[1]) ? 1 : -1;
      const unarmed = unarmedHere && sign < 0 && n === 4;
      // A round limit alone doesn't stop it being applied: the fight drops it after those rounds.
      const first = FIRST_ROUNDS.exec(sentence);
      const rounds = first ? (first[1] ? (/^\d+$/.test(first[1]) ? Number(first[1]) : WORD_NUMBERS[first[1].toLowerCase()]) : 1) : undefined;
      const later = LATER_ROUNDS.exec(sentence);
      const fromRound = later ? (later[1].toLowerCase() === 'second' ? 2 : 3) : undefined;
      const auto = !CONDITIONAL.test(sentence.replace(first?.[0] ?? later?.[0] ?? '', ''));
      out.push({ text: sentence, delta: sign * n, auto, ...(unarmed ? { unarmed } : {}), ...(rounds ? { rounds } : {}), ...(fromRound ? { fromRound } : {}) });
    }
  }
  return out;
}

/**
 * Whether the section says the enemy can't be hurt by a psychic discipline: "This creature is immune to
 * Mindblast (but not Psi-surge)", "immune to all forms of psychic attack, except Kai-surge and Kai-blast",
 * but not "Kai-surge, to which the Wild Dogs are not immune".
 */
export function immuneTo(section: Element, discipline: string): boolean {
  const text = (section.textContent ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ');
  const name = discipline.toLowerCase();
  for (const m of text.matchAll(/\b(not )?immune to ([^.;]*)/gi)) {
    if (m[1]) continue;
    // What it's immune to, up to an exception: "(but not ...)", ", but he is vulnerable to ...", "except ...".
    const [list, ...rest] = m[2].split(/\(?\bbut\b|\bexcept\b|\bonly\b|\bpartial\b/i);
    const except = rest.join(' ').toLowerCase();
    if (except.includes(name)) continue;
    const l = list.toLowerCase();
    if (l.includes(name) || /\b(all forms of )?psychic( attacks?| powers?)?\b|\ball psychic\b/.test(l)) return true;
  }
  return false;
}

export interface DoubleLoss {
  /** The sentence from the book. */
  text: string;
  /** Only with the Sommerswerd ("If you wield the Sommerswerd in this combat, you may double..."). */
  sommerswerd: boolean;
  /** No other condition, so it can be ticked for you (not "If you choose to use Mindblast..."). */
  auto: boolean;
}

/** Where the text says the enemy loses double ENDURANCE: undead against the Sommerswerd, a helping ally, ... */
export function doubleEnemyLoss(section: Element): DoubleLoss | undefined {
  for (const p of Array.from(section.querySelectorAll('p'))) {
    if (/\b(combat|choice)\b/.test(p.className)) continue;
    const text = (p.textContent ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ');
    for (const s of text.split(/(?<=[.!?])\s+/)) {
      if (!/\bdouble\b/i.test(s) || !/ENDURANCE/.test(s)) continue;
      // Your own losses doubled (venom, burns), or a description of what the sword does in general.
      if (/\b(you lose|you sustain|that you lose|you must double all ENDURANCE point losses sustained during)\b/i.test(s)) continue;
      if (/\b(always remind|doubles the total|now inflicts|will double)\b/i.test(s)) continue;
      if (!/\b(enemy|enemies|lost by|it loses|they lose|they sustain|creatures?|inflict|undead|against him|upon him|Agarashi)\b/i.test(s)) continue;
      return { text: s.trim(), sommerswerd: /Sommerswerd/.test(s), auto: !/\b(if you (choose|decide|use)|unless)\b/i.test(s) };
    }
  }
  return undefined;
}

export interface AllyDamage {
  /** The sentence from the book. */
  text: string;
  /** ENDURANCE the enemy loses on top each round. */
  loss: number;
  /** Who inflicts it, e.g. "Fenor", if the text says. */
  by?: string;
}

/**
 * Extra damage to the enemy every round: "Deduct an additional 3 ENDURANCE points from the Kalkoth's ENDURANCE
 * point total for each round of combat you fight. This represents the damage inflicted by Fenor." (Book 3, §180)
 */
export function allyDamage(section: Element): AllyDamage | undefined {
  for (const p of Array.from(section.querySelectorAll('p'))) {
    if (/\b(combat|choice)\b/.test(p.className)) continue;
    const text = (p.textContent ?? '').replace(/\s+/g, ' ');
    const m = /\bdeduct an (?:additional|extra) (\d+) ENDURANCE points? from (?!your\b)[^.]*\b(?:each|every) round of combat\b[^.]*\./i.exec(text);
    if (!m) continue;
    const by = /\bdamage inflicted by (\p{Lu}[\p{L}’'-]*)/u.exec(text)?.[1];
    return { text: m[0], loss: Number(m[1]), ...(by ? { by } : {}) };
  }
  return undefined;
}
