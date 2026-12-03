import { describe, expect, it } from 'vitest';
import { parseOption, withEquipment, type BookEquipment } from '../src/lib/equipment';
import { newCharacter } from '../src/lib/character';

describe('starting equipment', () => {
  it('reads the options as the books list them', () => {
    expect(parseOption('Chainmail Waistcoat (Special Items). This adds 4 ENDURANCE points to your total.'))
      .toMatchObject({ name: 'Chainmail Waistcoat', slot: 'specialItems', count: 1, endurance: 4 });
    expect(parseOption('Two Meals (Meals)')).toMatchObject({ name: 'Meals', slot: 'meals', count: 2 });
    expect(parseOption('2 Potions of Laumspur (Backpack Items). This restores 4 ENDURANCE points when swallowed after combat.'))
      .toMatchObject({ name: 'Potion of Laumspur', slot: 'backpack', count: 2, endurance: 0 });
    expect(parseOption('Sword—carried in the hand.')).toBeUndefined();
  });
  it('adds the given items, the chosen ones and the gold', () => {
    const eq: BookEquipment = {
      goldBase: 10, choose: 2,
      given: [{ name: 'Map of Kalte', slot: 'specialItems', count: 1, endurance: 0 }],
      options: [
        { name: 'Sword', slot: 'weapons', count: 1, endurance: 0 },
        { name: 'Chainmail Waistcoat', slot: 'specialItems', count: 1, endurance: 4 },
        { name: 'Quiver', slot: 'specialItems', count: 1, endurance: 0, note: 'This contains six Arrows.' },
        { name: 'Meals', slot: 'meals', count: 2, endurance: 0 },
      ],
    };
    const c = withEquipment({ ...newCharacter('kai', 15, 25), gold: 45 }, eq, [0, 1, 2, 3], 7);
    expect(c.weapons).toEqual(['Sword']);
    expect(c.specialItems).toEqual(['Map of Kalte', 'Chainmail Waistcoat', 'Quiver (6 Arrows)']);
    expect(c.meals).toBe(2);
    expect([c.endurance, c.maxEndurance]).toEqual([29, 29]);
    expect(c.gold).toBe(50);
  });
});
