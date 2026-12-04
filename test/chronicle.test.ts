import { describe, expect, it } from 'vitest';
import { chronicleOf, emptyStats, toughest, trackChange } from '../src/lib/chronicle';
import { newCharacter } from '../src/lib/character';
import { emptySave, goTo } from '../src/lib/storage';

describe('chronicle', () => {
  const c = { ...newCharacter('kai', 15, 25), gold: 10, backpack: ['Rope'] };
  it('adds up what changed on the Action Chart', () => {
    let s = trackChange(emptyStats(), c, { ...c, endurance: 20, gold: 16, backpack: ['Rope', 'Torch', 'Torch'] });
    s = trackChange(s, { ...c, endurance: 20 }, { ...c, endurance: 22, gold: 4 });
    expect(s).toMatchObject({ enduranceLost: 5, enduranceHealed: 2, goldFound: 6, goldSpent: 6, itemsGained: ['Torch', 'Torch'] });
    expect(trackChange(s, c, c)).toBe(s);
  });
  it('records the path and the toughest enemy', () => {
    let save = goTo({ ...emptySave('01fftd', 'title'), character: c }, 'sect1');
    save = goTo(save, 'sect2');
    save = { ...save, run: { ...emptyStats(), fights: [{ name: 'Giak', combatSkill: 9, endurance: 9, rounds: 2 }, { name: 'Vordak', combatSkill: 17, endurance: 25, rounds: 5 }] } };
    const ch = chronicleOf(save, new Date('2026-12-04T12:00:00Z'));
    expect(ch.path).toEqual(['sect1', 'sect2']);
    expect(toughest(ch.stats.fights)?.name).toBe('Vordak');
  });
});
