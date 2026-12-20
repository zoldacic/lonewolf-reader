import {
  canHeal, carryOver, defaultModifiers, isSkilledWith, skilledWeaponIn, disciplinesToPick, effectiveCombatSkill, newCharacter, rollStats,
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

  it('applies Weaponskill to named weapons of the skilled kind', () => {
    expect(isSkilledWith('Giak Spear', 'Spear')).toBe(true);
    expect(isSkilledWith('Short Sword', 'Sword')).toBe(false);
    expect(isSkilledWith('Short Sword', 'Short Sword')).toBe(true);
    expect(isSkilledWith('Broadsword', 'Sword')).toBe(false);
    expect(isSkilledWith('Spear', 'Spear')).toBe(true);
    const c = { ...newCharacter('kai', 15, 25), disciplines: ['Weaponskill'], skilledWeapons: ['Spear'], weapons: ['Axe', 'Giak Spear'] };
    expect(skilledWeaponIn(c)).toBe('Giak Spear');
    expect(defaultModifiers(c).weaponskill).toBe(true);
    const s = { ...c, skilledWeapons: ['Sword'], weapons: ['Axe'], specialItems: ['Sommerswerd'] };
    expect(skilledWeaponIn(s)).toBe('Sommerswerd');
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

describe('series rules', () => {
  it('Grand Master and New Order heal without a discipline and fight unarmed without penalty', () => {
    const gm = newCharacter('grandmaster', 30, 35);
    expect(canHeal(gm)).toBe(true);
    expect(effectiveCombatSkill(gm, defaultModifiers(gm))).toBe(30);
    const no = newCharacter('neworder', 30, 35);
    expect(canHeal(no)).toBe(true);
    expect(disciplinesToPick(no, 'neworder', false)).toBe(5);
    const kai = newCharacter('kai', 15, 25);
    expect(canHeal(kai)).toBe(false);
    expect(effectiveCombatSkill(kai, defaultModifiers(kai))).toBe(11);
  });
});

describe('the Sommerswerd', () => {
  it('adds 8 COMBAT SKILL in combat when carried, 10 with Weaponskill in swords', () => {
    const c = { ...newCharacter('kai', 15, 25), specialItems: ['Sommerswerd'] };
    const m = defaultModifiers(c);
    expect(m.sommerswerd).toBe(true);
    expect(effectiveCombatSkill(c, m)).toBe(23);
    const ws = { ...c, disciplines: ['Weaponskill'], skilledWeapons: ['Sword'] };
    expect(effectiveCombatSkill(ws, defaultModifiers(ws))).toBe(25);
    expect(defaultModifiers(newCharacter('kai', 15, 25)).sommerswerd).toBeUndefined();
  });
});
