// "Previously..." written by Claude, with the reader's own API key (kept only in this browser).
// The built-in recap stays the default; this runs only when a key has been entered.
import type { Character } from './character';
import { isNumberedId, sectionNumber, type Gamebook } from './gamebook';
import { recapOf } from './recap';
import type { BookSave } from './storage';

export const AI_MODELS = [
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', cost: 'about 0.02¢ a recap' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', cost: 'about ½¢ a recap' },
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', cost: 'about 1¢ a recap' },
] as const;
export type AiModel = (typeof AI_MODELS)[number]['id'];
export const DEFAULT_AI_MODEL: AiModel = 'claude-haiku-5-5';

const KEY = 'lwr.anthropicKey';
/** The key lives in its own entry, apart from settings and saves, so backups never carry it. */
export const loadApiKey = (store: Storage = localStorage) => store.getItem(KEY) ?? '';
export function writeApiKey(key: string, store: Storage = localStorage): void {
  if (key.trim()) store.setItem(KEY, key.trim());
  else store.removeItem(KEY);
}

/** Which recap a text belongs to: the same place and the same number of steps taken. */
export const recapKey = (save: BookSave) => `${save.section}|${save.history.length}`;

const SYSTEM = `You write the "Previously…" recap shown to a reader coming back to a Lone Wolf gamebook after a break.
The reader is Lone Wolf, so address them as "you".
Write one paragraph of 3 to 5 sentences, under 110 words, in the past tense, then one closing sentence in the present tense saying where they are now and what they face.
Cover what happened in the sections given and the choices the reader took, in order.
Use only the text given: don't reveal or guess at anything beyond it, and don't suggest what to choose next.
Plain prose only: no title, list, markdown or section numbers.`;

const storyText = (el: Element, max = 2500) => {
  const text = Array.from(el.querySelectorAll('p'))
    .filter((p) => !p.classList.contains('choice'))
    .map((p) => (p.textContent ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
  return text.length > max ? `${text.slice(0, max)}…` : text;
};

const status = (c: Character) => [
  `ENDURANCE ${c.endurance}/${c.maxEndurance}`, `COMBAT SKILL ${c.combatSkill}`, `Gold Crowns ${c.gold}`, `Meals ${c.meals}`,
  c.weapons.length ? `Weapons: ${c.weapons.join(', ')}` : '',
  c.backpack.length ? `Backpack: ${c.backpack.join(', ')}` : '',
  c.specialItems.length ? `Special Items: ${c.specialItems.join(', ')}` : '',
].filter(Boolean).join('; ');

/** What Claude is given: the last few sections in full with the choice taken from each, and where the reader is. */
export function recapInput(gb: Gamebook, title: string, save: BookSave, steps = 3): string | undefined {
  const recap = recapOf(gb, save, steps);
  if (!recap || !isNumberedId(save.section)) return undefined;
  const parts = [`Book: ${title}`];
  for (const s of recap.steps) {
    parts.push(`--- Section ${s.number} ---\n${storyText(gb.sections.get(s.section)!)}${s.choice ? `\nThe reader chose: "${s.choice}"` : ''}`);
  }
  const here = gb.sections.get(save.section)!;
  parts.push(`--- Section ${sectionNumber(save.section)} (where the reader is now; recap only its opening) ---\n${storyText(here, 600)}`);
  if (recap.changes.length) parts.push(`Action Chart changes along the way: ${recap.changes.join('; ')}`);
  if (save.character) parts.push(`Action Chart now: ${status(save.character)}`);
  return parts.join('\n\n');
}

/** Claude's recap of `input`; throws an Error with a message fit to show the reader. The SDK loads only when needed. */
export async function writeAiRecap(apiKey: string, model: AiModel, input: string): Promise<string> {
  const { requestRecap } = await import('./airecap-client');
  return requestRecap(apiKey, model, input, SYSTEM);
}
