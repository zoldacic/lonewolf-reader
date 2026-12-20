import type { Series } from './books';
import { RULES } from './rules';
import { randomNumber } from './random';

export interface Character {
  series: Series;
  combatSkill: number;
  endurance: number;
  maxEndurance: number;
  disciplines: string[];
  /** Disciplines from an earlier series (e.g. Kai disciplines kept in Magnakai). */
  previousDisciplines: string[];
  /** Weapon(s) the Weaponskill-type discipline applies to. */
  skilledWeapons: string[];
  weapons: string[];
  backpack: string[];
  /** The Backpack itself is lost: no Backpack Items or Meals until you get another. Absent = you have one. */
  noBackpack?: boolean;
  meals: number;
  specialItems: string[];
  gold: number;
  notes: string;
}

export function rollStats(series: Series, rng: () => number = Math.random) {
  const r = RULES[series];
  return {
    combatSkill: r.baseCombatSkill + randomNumber(rng),
    endurance: r.baseEndurance + randomNumber(rng),
  };
}

export function newCharacter(series: Series, combatSkill: number, endurance: number): Character {
  return {
    series,
    combatSkill,
    endurance,
    maxEndurance: endurance,
    disciplines: [],
    previousDisciplines: [],
    skilledWeapons: [],
    weapons: [],
    backpack: [],
    meals: 0,
    specialItems: [],
    gold: 0,
    notes: '',
  };
}

/**
 * Prepare a character from a finished book for the next one: Endurance is
 * restored to maximum, everything else is kept. Entering a new series keeps
 * the old disciplines aside and starts the new series' list empty.
 */
export function carryOver(prev: Character, nextSeries: Series): Character {
  const c: Character = structuredClone(prev);
  c.endurance = c.maxEndurance;
  if (nextSeries !== prev.series) {
    c.previousDisciplines = [...prev.previousDisciplines, ...prev.disciplines];
    c.disciplines = [];
    c.skilledWeapons = [];
    c.series = nextSeries;
  }
  return c;
}

/** How many disciplines a character should pick before starting this book. */
export function disciplinesToPick(c: Character, series: Series, carried: boolean): number {
  const r = RULES[series];
  if (c.disciplines.length < r.startingDisciplines) return r.startingDisciplines - c.disciplines.length;
  // One new discipline per completed book within the same series.
  return carried ? 1 : 0;
}

export function hasDiscipline(c: Character | undefined, name: string): boolean {
  return !!c && c.disciplines.includes(name);
}

export function canHeal(c: Character | undefined): boolean {
  if (!c) return false;
  const r = RULES[c.series];
  return r.healingBuiltIn || r.healing.some((d) => c.disciplines.includes(d));
}

export function backpackCount(c: Character): number {
  return c.backpack.length + c.meals;
}

export interface CombatModifiers {
  mindblast: boolean;
  weaponskill: boolean;
  unarmed: boolean;
  extra: number;
  /** Fighting with the Sommerswerd: +8 COMBAT SKILL. */
  sommerswerd?: boolean;
}

/** What the Sommerswerd adds to COMBAT SKILL when used in combat. */
export const SOMMERSWERD_BONUS = 8;

/** Carries the Sommerswerd (a Special Item, or written under Weapons). */
export function hasSommerswerd(c: Character): boolean {
  return [...c.specialItems, ...c.weapons].some((i) => /\bSommerswerd\b/i.test(i));
}

/** Default modifiers for a fight, from the character's disciplines and weapons. */
/** Has something to fight with: a weapon, or a Special Item weapon such as the Sommerswerd. */
export function isArmed(c: Character): boolean {
  return c.weapons.length > 0 || c.specialItems.some((i) => /\bSommerswerd\b/i.test(i));
}

/** Whether a weapon is one you have Weaponskill with: "Giak Spear" counts as a Spear, "Short Sword" isn't a Sword. */
export function isSkilledWith(weapon: string, skilled: string): boolean {
  const w = weapon.toLowerCase().trim(), s = skilled.toLowerCase().trim();
  if (!s) return false;
  if (w === s) return true;
  if (s === 'sword' && /\bshort sword$/.test(w)) return false;
  return new RegExp(`(^|\\s)${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`).test(w);
}

/** The weapon you carry that your Weaponskill-type discipline applies to (the Sommerswerd counts as a sword). */
export function skilledWeaponIn(c: Character): string | undefined {
  const sommerswerd = c.specialItems.find((i) => /\bSommerswerd\b/i.test(i));
  return c.weapons.find((w) => c.skilledWeapons.some((s) => isSkilledWith(w, s)))
    ?? (sommerswerd && c.skilledWeapons.some((s) => /^(sword|short sword|broadsword)$/i.test(s.trim())) ? sommerswerd : undefined);
}

export function defaultModifiers(c: Character): CombatModifiers {
  const r = RULES[c.series];
  return {
    mindblast: !!r.mindblast && hasDiscipline(c, r.mindblast.name),
    weaponskill:
      !!r.weaponskill &&
      hasDiscipline(c, r.weaponskill.name) &&
      !!skilledWeaponIn(c),
    unarmed: r.unarmedPenalty > 0 && !isArmed(c),
    extra: 0,
    ...(hasSommerswerd(c) ? { sommerswerd: true } : {}),
  };
}

export function effectiveCombatSkill(c: Character, m: CombatModifiers): number {
  const r = RULES[c.series];
  let cs = c.combatSkill + m.extra;
  if (m.mindblast && r.mindblast) cs += r.mindblast.bonus;
  if (m.weaponskill && r.weaponskill) cs += r.weaponskill.bonus;
  if (m.unarmed) cs -= r.unarmedPenalty;
  if (m.sommerswerd) cs += SOMMERSWERD_BONUS;
  return cs;
}

/** What Lone Wolf finds in the ruins of the monastery at the start of Book 1, by random number. */
export const BOOK1_FINDS: { item: string; kind: 'weapon' | 'special' | 'meals' | 'backpack' | 'gold'; endurance?: number; amount?: number }[] = [
  { item: 'Broadsword', kind: 'weapon' },
  { item: 'Sword', kind: 'weapon' },
  { item: 'Helmet', kind: 'special', endurance: 2 },
  { item: 'Two Meals', kind: 'meals', amount: 2 },
  { item: 'Chainmail Waistcoat', kind: 'special', endurance: 4 },
  { item: 'Mace', kind: 'weapon' },
  { item: 'Healing Potion', kind: 'backpack' },
  { item: 'Quarterstaff', kind: 'weapon' },
  { item: 'Spear', kind: 'weapon' },
  { item: '12 Gold Crowns', kind: 'gold', amount: 12 },
];

/**
 * Book 1's starting equipment: an Axe, 1 Meal, the Map of Sommerlund,
 * Gold Crowns equal to one random number and one find from a second random number.
 */
export function withBook1Equipment(c: Character, gold: number, find: number): Character {
  const f = BOOK1_FINDS[find];
  const out: Character = {
    ...c,
    weapons: ['Axe'],
    meals: 1,
    gold,
    specialItems: ['Map of Sommerlund'],
    backpack: [],
  };
  if (f.kind === 'weapon') out.weapons = [...out.weapons, f.item];
  if (f.kind === 'special') out.specialItems = [...out.specialItems, f.item];
  if (f.kind === 'backpack') out.backpack = [f.item];
  if (f.kind === 'meals') out.meals += f.amount!;
  if (f.kind === 'gold') out.gold += f.amount!;
  if (f.endurance) {
    out.endurance += f.endurance;
    out.maxEndurance += f.endurance;
  }
  return out;
}
