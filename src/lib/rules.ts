import type { Series } from './books';

export interface SeriesRules {
  label: string;
  disciplines: string[];
  /** Disciplines chosen when starting fresh in this series. */
  startingDisciplines: number;
  baseCombatSkill: number;
  baseEndurance: number;
  /** Disciplines that restore 1 EP per section without combat. */
  healing: string[];
  /** Discipline giving +CS in combat unless the enemy is immune (some cost EP per round). */
  mindblast?: { name: string; bonus: number; enduranceCost?: number };
  /** Discipline giving +CS with a chosen weapon. */
  weaponskill?: { name: string; bonus: number };
  maxWeapons: number;
  maxBackpack: number;
  maxGold: number;
}

const GRANDMASTER_DISCIPLINES = [
  'Grand Weaponmastery', 'Animal Mastery', 'Deliverance', 'Assimilance',
  'Grand Huntmastery', 'Grand Pathsmanship', 'Kai-surge', 'Kai-screen',
  'Grand Nexus', 'Telegnosis', 'Magi-magic', 'Kai-alchemy',
];

export const RULES: Record<Series, SeriesRules> = {
  kai: {
    label: 'Kai',
    disciplines: [
      'Camouflage', 'Hunting', 'Sixth Sense', 'Tracking', 'Healing',
      'Weaponskill', 'Mindshield', 'Mindblast', 'Animal Kinship', 'Mind Over Matter',
    ],
    startingDisciplines: 5,
    baseCombatSkill: 10,
    baseEndurance: 20,
    healing: ['Healing'],
    mindblast: { name: 'Mindblast', bonus: 2 },
    weaponskill: { name: 'Weaponskill', bonus: 2 },
    maxWeapons: 2,
    maxBackpack: 8,
    maxGold: 50,
  },
  magnakai: {
    label: 'Magnakai',
    disciplines: [
      'Weaponmastery', 'Animal Control', 'Curing', 'Invisibility', 'Huntmastery',
      'Pathsmanship', 'Psi-surge', 'Psi-screen', 'Nexus', 'Divination',
    ],
    startingDisciplines: 3,
    baseCombatSkill: 10,
    baseEndurance: 20,
    healing: ['Curing'],
    mindblast: { name: 'Psi-surge', bonus: 4, enduranceCost: 2 },
    weaponskill: { name: 'Weaponmastery', bonus: 3 },
    maxWeapons: 2,
    maxBackpack: 8,
    maxGold: 50,
  },
  grandmaster: {
    label: 'Grand Master',
    disciplines: GRANDMASTER_DISCIPLINES,
    startingDisciplines: 4,
    baseCombatSkill: 25,
    baseEndurance: 30,
    healing: ['Deliverance'],
    mindblast: { name: 'Kai-surge', bonus: 8, enduranceCost: 1 },
    weaponskill: { name: 'Grand Weaponmastery', bonus: 5 },
    maxWeapons: 2,
    maxBackpack: 10,
    maxGold: 50,
  },
  neworder: {
    label: 'New Order',
    disciplines: GRANDMASTER_DISCIPLINES,
    startingDisciplines: 4,
    baseCombatSkill: 25,
    baseEndurance: 30,
    healing: ['Deliverance'],
    mindblast: { name: 'Kai-surge', bonus: 8, enduranceCost: 1 },
    weaponskill: { name: 'Grand Weaponmastery', bonus: 5 },
    maxWeapons: 2,
    maxBackpack: 10,
    maxGold: 50,
  },
};

/** Kai Weaponskill: the weapon is picked from the Random Number Table (index = number). */
export const WEAPONSKILL_TABLE = [
  'Dagger', 'Spear', 'Mace', 'Short Sword', 'Warhammer',
  'Sword', 'Axe', 'Sword', 'Quarterstaff', 'Broadsword',
];

export const WEAPONS = [
  'Dagger', 'Spear', 'Mace', 'Short Sword', 'Warhammer', 'Sword', 'Axe',
  'Quarterstaff', 'Broadsword', 'Bow',
];
