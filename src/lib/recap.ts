// "Previously...": where you are and how you got there, for coming back to a book after a break.
import type { Character } from './character';
import { combatsIn, isNumberedId, sectionNumber, type Gamebook } from './gamebook';
import type { BookSave } from './storage';

export interface RecapStep {
  section: string;
  number: number;
  /** The start of the section's text. */
  excerpt: string;
  /** The choice you took from it, e.g. "If you wish to follow it, turn to 42." */
  choice?: string;
  /** The section in brief: its key sentences, the fight, and the choice taken ("You chose to head south."). */
  summary: string;
  /** A short heading for it: "The fight with the Kraan", "Port Bax", "The Rope". */
  subtitle: string;
  /** What changed on the Action Chart while there, e.g. "+ Rope", "ENDURANCE 25 → 19". */
  changes: string[];
}

export interface Recap {
  /** The last few sections before the current one, oldest first. */
  steps: RecapStep[];
  /** The current section. */
  here: RecapStep;
  /** What changed on the Action Chart over those steps, e.g. "+ Vordak Gem", "ENDURANCE 25 → 19". */
  changes: string[];
}

const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/** The first sentences of a section's text, up to about `max` characters. */
export function excerptOf(section: Element, max = 220): string {
  const text = Array.from(section.querySelectorAll('p'))
    .filter((p) => !/\b(choice|combat)\b/.test(p.className))
    .map((p) => clean(p.textContent))
    .join(' ');
  const sentences = text.split(/(?<=[.!?’”])\s+/);
  let out = '';
  for (const s of sentences) {
    if (out && out.length + s.length > max) break;
    out = out ? `${out} ${s}` : s;
  }
  return out.length > max + 80 ? `${out.slice(0, max).replace(/\s+\S*$/, '')}…` : out;
}

/** Capitalised words that aren't a person, place or thing worth a heading. */
const NOT_NAME = /^(You|Your|We|I|Gold|Crowns?|Weapons?|Number|Durenese|Sommlending|The|A|An|As|At|In|On|If|It|Its|He|She|They|There|This|That|These|Those|When|Then|With|But|And|Suddenly|Lone Wolf|Kai|ENDURANCE|COMBAT SKILL|Action Chart|Special Items?|Backpack|Meals?|Gold Crowns?|Random Number Table)$/;

/** A heading for a section: its fight, else a name in its story (a place, person or thing), else a find, else the choice taken. */
export function subtitleOf(section: Element, changes: string[] = [], choice?: string): string {
  const enemies = combatsIn(section).map((e) => e.name);
  if (enemies.length) return `The fight with ${/^the\b/i.test(enemies[0]) ? enemies[0].replace(/^The\b/, 'the') : `the ${enemies[0]}`}${enemies.length > 1 ? ' and more' : ''}`;
  const text = Array.from(section.querySelectorAll('p')).filter((p) => !/\b(choice|combat)\b/.test(p.className)).map((p) => clean(p.textContent)).join(' ');
  // Not a word that starts a sentence, a quote or a clause after a dash: "Suddenly", "‘Forgive me", "—Haul".
  for (const m of text.matchAll(/(?<=[\p{Ll},;]\s)(\p{Lu}[\p{Ll}’'-]*[\p{Ll}](?:\s+(?:of|the)\s+\p{Lu}[\p{Ll}’'-]+|\s+\p{Lu}[\p{Ll}’'-]+)*)/gu)) {
    const name = m[1].replace(/[’']s$/, '');
    const head = name.split(' ')[0];
    if (NOT_NAME.test(name) || NOT_NAME.test(head)) continue;
    // A common word, capitalised only here: "Ship", "Gold".
    if (new RegExp(`\\b${head.toLowerCase()}\\b`).test(text)) continue;
    return name;
  }
  const found = changes.find((c) => c.startsWith('+ '));
  if (found) return `The ${found.slice(2).replace(/^\d+ × /, '')}`;
  const chose = /^You chose to (.+)\.$/.exec(choiceClause(choice) ?? '')?.[1];
  if (chose && chose.split(' ').length <= 6) return chose[0].toUpperCase() + chose.slice(1);
  return 'Onward';
}

function step(gb: Gamebook, id: string, next?: string, changes: string[] = []): RecapStep | undefined {
  const el = gb.sections.get(id);
  const number = sectionNumber(id);
  if (!el || number === undefined) return undefined;
  const choice = next
    ? Array.from(el.querySelectorAll('p.choice')).find((p) => p.querySelector(`a[href="#${next}"]`))
    : undefined;
  const choiceText = choice ? clean(choice.textContent) : undefined;
  return { section: id, number, excerpt: excerptOf(el), choice: choiceText, summary: summaryOf(el, choiceText), subtitle: subtitleOf(el, changes, choiceText), changes };
}

/** Rules and instructions rather than story: "Pick a number...", "Mark it on your Action Chart", dialogue. */
const NOT_STORY = /Action Chart|\bturn to\b|Random Number Table|\bENDURANCE\b|COMBAT SKILL|\bCombat Results\b|^[“‘"(]|[”’"]$/;
const EVENT = /\b(find|found|discover|attack|attacks|attacked|hear|see|saw|reach|reached|arrive|kill|killed|escape|escaped|flee|fled|appear|appears|leap|leaps|offer|offers|gives?|gave|take|took|steal|stolen|wound|wounded|dies|dead|collapse|ambush|enter|enters|emerge|lands?|falls?|captured?|lost)\b/i;

/** A sentence's claim to a place in the summary: things happening, and named people, places and things. */
function weight(sentence: string): number {
  const names = (sentence.slice(1).match(/\b\p{Lu}\p{Ll}+/gu) ?? []).length;
  return names * 2 + (EVENT.test(sentence) ? 3 : 0) - (sentence.length > 220 ? 3 : 0);
}

/** Cut a long sentence at a clause boundary. */
function shorten(sentence: string, max = 190): string {
  if (sentence.length <= max) return sentence;
  const cut = sentence.slice(0, max);
  const at = Math.max(cut.lastIndexOf(', '), cut.lastIndexOf('; '), cut.lastIndexOf(' and '));
  return `${(at > 60 ? cut.slice(0, at) : cut.replace(/\s+\S*$/, '')).replace(/[,;]$/, '')}…`;
}

/** "If you wish to head south, turn to 56." -> "You chose to head south." Nothing for "Turn to 222". */
export function choiceClause(choice: string | undefined): string | undefined {
  if (!choice) return undefined;
  const cond = choice.replace(/\s+/g, ' ').split(/,?\s*\b(?:turn(?:ing)? to|by turning)\b/i)[0].trim();
  const m = /^if you (?:wish|want|would like|decide|choose|prefer|would prefer|elect)(?: instead)? to (.+)$/i.exec(cond);
  if (m) return `You chose to ${m[1].replace(/[,.]$/, '')}.`;
  const has = /^if you (?:have|possess) (?:the )?(?:(?:Kai|Magnakai|Grand Master|New Order) )?Discipline of ([\p{L} -]+?)(?:,|$| and)/iu.exec(cond);
  if (has) return `Your ${has[1].trim()} came into play.`;
  return undefined;
}

/** A section in brief: its opening, one more telling sentence, the fight, and the choice taken. */
export function summaryOf(section: Element, choice?: string): string {
  const text = Array.from(section.querySelectorAll('p'))
    .filter((p) => !/\b(choice|combat)\b/.test(p.className))
    .map((p) => clean(p.textContent))
    .join(' ');
  const sentences = text.split(/(?<=[.!?])\s+(?=[\p{Lu}“‘"])/u).filter((x) => x && !NOT_STORY.test(x));
  const picked = new Set<number>();
  if (sentences.length) picked.add(0);
  const best = sentences.map((x, i) => [i, weight(x)] as const).slice(1).sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] >= 3) picked.add(best[0]);
  const parts = [...picked].sort((a, b) => a - b).map((i) => shorten(sentences[i]));
  // "the Gourgaz", but not "the Vonotar the Traitor".
  const enemies = combatsIn(section).map((e) => (/\bthe\b/i.test(e.name) ? e.name : `the ${e.name}`));
  if (enemies.length) parts.push(`You fought ${enemies.length > 1 ? `${enemies.slice(0, -1).join(', ')} and ${enemies[enemies.length - 1]}` : enemies[0]}.`);
  const chose = choiceClause(choice);
  if (chose) parts.push(chose);
  return parts.join(' ');
}

const count = (list: string[]) => list.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>());

/** Items gained and lost, Meals, Gold Crowns and ENDURANCE between two states of the Action Chart. */
export function chartChanges(from: Character | undefined, to: Character | undefined): string[] {
  if (!from || !to) return [];
  const out: string[] = [];
  const items = (c: Character) => count([...c.weapons, ...c.backpack, ...c.specialItems]);
  const [a, b] = [items(from), items(to)];
  for (const [item, n] of b) {
    const d = n - (a.get(item) ?? 0);
    if (d > 0) out.push(`+ ${d > 1 ? `${d} × ` : ''}${item}`);
  }
  for (const [item, n] of a) {
    const d = n - (b.get(item) ?? 0);
    if (d > 0) out.push(`− ${d > 1 ? `${d} × ` : ''}${item}`);
  }
  if (to.meals !== from.meals) out.push(`Meals ${from.meals} → ${to.meals}`);
  if (to.gold !== from.gold) out.push(`Gold Crowns ${from.gold} → ${to.gold}`);
  if (to.endurance !== from.endurance) out.push(`ENDURANCE ${from.endurance} → ${to.endurance}`);
  if (to.combatSkill !== from.combatSkill) out.push(`COMBAT SKILL ${from.combatSkill} → ${to.combatSkill}`);
  if (to.maxEndurance !== from.maxEndurance) out.push(`Max ENDURANCE ${from.maxEndurance} → ${to.maxEndurance}`);
  if (!!to.noBackpack !== !!from.noBackpack) out.push(to.noBackpack ? '− Backpack' : '+ Backpack');
  for (const d of to.disciplines) if (!from.disciplines.includes(d)) out.push(`+ ${d} (Discipline)`);
  for (const d of from.disciplines) if (!to.disciplines.includes(d)) out.push(`− ${d} (Discipline)`);
  const lines = (c: Character) => (c.notes ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const [na, nb] = [lines(from), lines(to)];
  for (const l of nb) if (!na.includes(l)) out.push(`+ Note: ${l}`);
  for (const l of na) if (!nb.includes(l)) out.push(`− Note: ${l}`);
  return out;
}

/** A recap of the last `steps` sections, or undefined if the reader hasn't got anywhere yet. */
export function recapOf(gb: Gamebook, save: BookSave, steps = 3): Recap | undefined {
  if (!isNumberedId(save.section)) return undefined;
  // The path up to here, without the front matter. Each snapshot is the chart as you left that section,
  // so a section's changes run from the snapshot before it to its own.
  const path = save.history.map((h) => h.section);
  const start = Math.max(0, path.length - steps);
  const picked = save.history.map((h, k) => ({ ...h, k })).slice(start).filter((h) => isNumberedId(h.section));
  if (!picked.length) return undefined;
  const ids = [...picked.map((h) => h.section), save.section];
  const changesAt = (k: number) => (k > 0 ? chartChanges(save.history[k - 1].character, save.history[k].character) : []);
  const out = picked.flatMap((h, i) => step(gb, h.section, ids[i + 1], changesAt(h.k)) ?? []);
  const last = save.history[save.history.length - 1]?.character;
  const here = step(gb, save.section, undefined, chartChanges(last, save.character));
  if (!here) return undefined;
  const from = save.history[start]?.character;
  return { steps: out, here, changes: chartChanges(from, save.character) };
}

/** "3 days ago", "yesterday", "2 hours ago"; undefined for a moment ago or an unknown time. */
export function agoText(iso: string | undefined, now = Date.now()): string | undefined {
  if (!iso) return undefined;
  const minutes = (now - Date.parse(iso)) / 60000;
  if (!(minutes >= 1)) return undefined;
  if (minutes < 60) return `${Math.round(minutes)} minute${Math.round(minutes) === 1 ? '' : 's'} ago`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)} hour${Math.round(hours) === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  const weeks = Math.round(days / 7);
  return weeks < 9 ? `${weeks} weeks ago` : `${Math.round(days / 30)} months ago`;
}
