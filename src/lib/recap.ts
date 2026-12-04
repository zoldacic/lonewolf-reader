// "Previously...": where you are and how you got there, for coming back to a book after a break.
import type { Character } from './character';
import { isNumberedId, sectionNumber, type Gamebook } from './gamebook';
import type { BookSave } from './storage';

export interface RecapStep {
  section: string;
  number: number;
  /** The start of the section's text. */
  excerpt: string;
  /** The choice you took from it, e.g. "If you wish to follow it, turn to 42." */
  choice?: string;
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

function step(gb: Gamebook, id: string, next?: string): RecapStep | undefined {
  const el = gb.sections.get(id);
  const number = sectionNumber(id);
  if (!el || number === undefined) return undefined;
  const choice = next
    ? Array.from(el.querySelectorAll('p.choice')).find((p) => p.querySelector(`a[href="#${next}"]`))
    : undefined;
  return { section: id, number, excerpt: excerptOf(el), choice: choice ? clean(choice.textContent) : undefined };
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
  return out;
}

/** A recap of the last `steps` sections, or undefined if the reader hasn't got anywhere yet. */
export function recapOf(gb: Gamebook, save: BookSave, steps = 3): Recap | undefined {
  if (!isNumberedId(save.section)) return undefined;
  const here = step(gb, save.section);
  if (!here) return undefined;
  // The path up to here, without the front matter, and only since the last time it passed this way.
  const path = save.history.map((h) => h.section);
  const start = Math.max(0, path.length - steps);
  const recent = path.slice(start).filter(isNumberedId);
  if (!recent.length) return undefined;
  const ids = [...recent, save.section];
  const out = recent.flatMap((id, i) => step(gb, id, ids[i + 1]) ?? []);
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
