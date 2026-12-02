import {
  canHeal, carryOver, defaultModifiers, disciplinesToPick, effectiveCombatSkill, newCharacter, rollStats,
} from '../src/lib/character';

describe('character', () => {
  it('rolls stats from the series base plus 0-9', () => {
    expect(rollStats('kai', () => 0)).toEqual({ combatSkill: 10, endurance: 20 });
    expect(rollStats('kai', () => 0.99)).toEqual({ combatSkill: 19, endurance: 29 });
    expect(rollStats('grandmaster', () => 0)).toEqual({ combatSkill: 25, endurance: 30 });
  });

  it('computes combat skill from disciplines and weapons', () => {
    const c = { ...newCharacter('kai', 15, 25), disciplines: ['Mindblast', 'Weaponskill'], skilledWeapons: ['Sword'], weapons: ['Sword'] };
    const m = defaultModifiers(c);
    expect(m).toEqual({ mindblast: true, weaponskill: true, unarmed: false, extra: 0 });
    expect(effectiveCombatSkill(c, m)).toBe(19);
    const unarmed = { ...c, weapons: [] };
    expect(effectiveCombatSkill(unarmed, defaultModifiers(unarmed))).toBe(13);
  });

  it('heals only with a healing discipline', () => {
    expect(canHeal({ ...newCharacter('kai', 10, 20), disciplines: ['Healing'] })).toBe(true);
    expect(canHeal(newCharacter('kai', 10, 20))).toBe(false);
  });

  it('carries over within a series, restoring endurance', () => {
    const c = { ...newCharacter('kai', 15, 25), endurance: 4, disciplines: ['Hunting', 'Healing', 'Tracking', 'Camouflage', 'Mindblast'], gold: 12 };
    const next = carryOver(c, 'kai');
    expect(next.endurance).toBe(25);
    expect(next.gold).toBe(12);
    expect(disciplinesToPick(next, 'kai', true)).toBe(1);
    expect(disciplinesToPick(newCharacter('kai', 10, 20), 'kai', false)).toBe(5);
  });

  it('keeps old disciplines aside when entering a new series', () => {
    const c = { ...newCharacter('kai', 15, 25), disciplines: ['Hunting', 'Healing'] };
    const next = carryOver(c, 'magnakai');
    expect(next.series).toBe('magnakai');
    expect(next.disciplines).toEqual([]);
    expect(next.previousDisciplines).toEqual(['Hunting', 'Healing']);
    expect(disciplinesToPick(next, 'magnakai', true)).toBe(3);
  });
});
