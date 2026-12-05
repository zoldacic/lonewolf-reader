import { describe, expect, it } from 'vitest';
import { newCharacter } from '../src/lib/character';
import { eatFood, healingFoods } from '../src/lib/food';

describe('Laumspur (Book 2, §103)', () => {
  const c = { ...newCharacter('kai', 15, 25), endurance: 20, backpack: ['Rope', 'Laumspur', 'Potion of Laumspur'] };
  it('finds the herb, not the potion', () => {
    expect(healingFoods(c)).toEqual([{ item: 'Laumspur', heal: 3 }]);
  });
  it('eating it takes it from the Backpack and restores 3 ENDURANCE, up to the maximum', () => {
    const r = eatFood(c, { item: 'Laumspur', heal: 3 });
    expect(r.character.backpack).toEqual(['Rope', 'Potion of Laumspur']);
    expect(r.character.endurance).toBe(23);
    expect(eatFood({ ...c, endurance: 24 }, { item: 'Laumspur', heal: 3 })).toMatchObject({ healed: 1, character: { endurance: 25 } });
  });
});
