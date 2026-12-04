// The story of a run through a book in numbers: fights won, ENDURANCE lost and healed, gold found
// and spent, items gained, deaths and steps back. Kept while playing, and saved when the book is done.
import type { Character } from './character';
import { isNumberedId } from './gamebook';
import type { BookSave } from './storage';

export interface FightWon {
  name: string;
  combatSkill: number;
  endurance: number;
  rounds: number;
}

export interface RunStats {
  fights: FightWon[];
  enduranceLost: number;
  enduranceHealed: number;
  goldFound: number;
  goldSpent: number;
  itemsGained: string[];
  deaths: number;
  backs: number;
}

export interface Chronicle {
  finishedAt: string;
  /** Numbered sections on the way, in order. */
  path: string[];
  stats: RunStats;
  /** The Action Chart at the end. */
  character?: Character;
}

export const emptyStats = (): RunStats => ({
  fights: [], enduranceLost: 0, enduranceHealed: 0, goldFound: 0, goldSpent: 0, itemsGained: [], deaths: 0, backs: 0,
});

const count = (list: string[]) => list.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>());

/** Adds what changed on the Action Chart between two moments of play to the run's numbers. */
export function trackChange(stats: RunStats, from: Character, to: Character): RunStats {
  const d = to.endurance - from.endurance;
  const g = to.gold - from.gold;
  const before = count([...from.weapons, ...from.backpack, ...from.specialItems]);
  const gained: string[] = [];
  for (const [item, n] of count([...to.weapons, ...to.backpack, ...to.specialItems])) {
    for (let i = before.get(item) ?? 0; i < n; i++) gained.push(item);
  }
  if (!d && !g && !gained.length) return stats;
  return {
    ...stats,
    enduranceLost: stats.enduranceLost + Math.max(0, -d),
    enduranceHealed: stats.enduranceHealed + Math.max(0, d),
    goldFound: stats.goldFound + Math.max(0, g),
    goldSpent: stats.goldSpent + Math.max(0, -g),
    itemsGained: [...stats.itemsGained, ...gained],
  };
}

/** The chronicle of the run so far, as it stands at the end of the book. */
export function chronicleOf(save: BookSave, now = new Date()): Chronicle {
  const path = [...save.history.map((h) => h.section), save.section].filter(isNumberedId);
  return { finishedAt: now.toISOString(), path, stats: save.run ?? emptyStats(), character: save.character };
}

/** The strongest enemy beaten: highest COMBAT SKILL, then ENDURANCE. */
export function toughest(fights: FightWon[]): FightWon | undefined {
  return [...fights].sort((a, b) => b.combatSkill - a.combatSkill || b.endurance - a.endurance)[0];
}
