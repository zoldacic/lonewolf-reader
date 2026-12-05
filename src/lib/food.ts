// Backpack food that heals: "This Meal of Laumspur may be consumed when instructed to eat a Meal in which
// case it fulfils the Meal requirement in addition to restoring 3 ENDURANCE points. Laumspur may also be
// consumed at any other time to restore 3 ENDURANCE points without having any significance as a Meal."
// (Book 2, §103, footnote 4.)
import type { Character } from './character';

export interface HealingFood {
  /** The Backpack entry, as written on the chart. */
  item: string;
  /** ENDURANCE restored by eating it. */
  heal: number;
}

/** The herb itself, not a Potion of Laumspur (a different item that isn't a Meal). */
const FOODS: { name: RegExp; heal: number }[] = [
  { name: /^(?:a |some |handful of |sprig of )?laumspur(?: herb)?$/i, heal: 3 },
];

/** Healing food in the Backpack, one entry per item. */
export function healingFoods(c: Character): HealingFood[] {
  return c.backpack.flatMap((item) => {
    const f = FOODS.find((x) => x.name.test(item.trim()));
    return f ? [{ item, heal: f.heal }] : [];
  });
}

/** Eat it: off the Backpack, ENDURANCE up to the maximum. Returns the character and the points restored. */
export function eatFood(c: Character, food: HealingFood): { character: Character; healed: number } {
  const i = c.backpack.indexOf(food.item);
  if (i < 0) return { character: c, healed: 0 };
  const endurance = Math.min(c.maxEndurance, c.endurance + food.heal);
  return {
    character: { ...c, backpack: c.backpack.filter((_, j) => j !== i), endurance },
    healed: endurance - c.endurance,
  };
}
