import { fightRound } from '../src/lib/combat';
import { describe, expect, it } from 'vitest';
import { allyDamage, combatSkillHints, doubleEnemyLoss, immuneTo } from '../src/lib/gamebook';
import { newCharacter, withBook1Equipment, defaultModifiers } from '../src/lib/character';

const section = (...paras: string[]) => {
  const div = document.createElement('div');
  div.innerHTML = paras.join('');
  return div;
};

describe('combatSkillHints', () => {
  it('applies an unconditional bonus automatically (Book 1, §55)', () => {
    const h = combatSkillHints(section(
      '<p>You jump onto the struggling Giak and strike again. Due to the surprise of your attack, add 4 points to your <span>COMBAT SKILL</span> for the duration of this fight but remember to deduct it again as soon as the fight is over.</p>',
      '<p class="combat">Giak: COMBAT SKILL 9 ENDURANCE 9</p>',
      '<p class="choice">If you win, turn to 325.</p>',
    ));
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ delta: 4, auto: true });
  });

  it('reads penalties, with words or digits', () => {
    expect(combatSkillHints(section('<p>Reduce your COMBAT SKILL by 4 for the duration of this fight due to your immobility.</p>'))[0])
      .toMatchObject({ delta: -4, auto: true });
    expect(combatSkillHints(section('<p>Deduct two points from your COMBAT SKILL due to the heat.</p>'))[0])
      .toMatchObject({ delta: -2, auto: true });
  });

  it('only suggests conditional changes', () => {
    const h = combatSkillHints(section(
      '<p>Deduct 2 points from your COMBAT SKILL unless you have the Kai Discipline of Mindshield.</p>',
      '<p>If you possess Animal Mastery, add 2 to your COMBAT SKILL for the duration of this fight.</p>',
      '<p>If you have Hunting, add 3 to your COMBAT SKILL for the first round of combat only.</p>',
    ));
    expect(h.map((x) => [x.delta, x.auto])).toEqual([[-2, false], [2, false], [3, false]]);
  });

  it('applies changes for the first rounds, with how many rounds', () => {
    const h = combatSkillHints(section(
      '<p>Due to the surprise of your attack, you may add 2 points to your COMBAT SKILL for the first round of combat only.</p>',
      '<p>Deduct 2 from your COMBAT SKILL for the first 3 rounds of combat.</p>',
      '<p>Add 1 point to your COMBAT SKILL for the first two rounds of this fight.</p>',
    ));
    expect(h.map((x) => [x.delta, x.auto, x.rounds])).toEqual([[2, true, 1], [-2, true, 3], [1, true, 2]]);
  });

  it('reads changes from a later round on (Book 1, §283)', () => {
    const [h] = combatSkillHints(section('<p>Unless you have the Kai Discipline of Mindshield, deduct 2 points from your COMBAT SKILL for the second and subsequent rounds of fighting, for the creature is attacking you with the power of its Mindforce.</p>'));
    expect(h).toMatchObject({ delta: -2, auto: false, fromRound: 2 });
  });

  it('ignores sentences that only mention the stat', () => {
    expect(combatSkillHints(section('<p>Your COMBAT SKILL is a measure of your prowess.</p>'))).toEqual([]);
  });
});

describe('withBook1Equipment', () => {
  it('gives the Axe, a Meal, the Map and gold', () => {
    const c = withBook1Equipment(newCharacter('kai', 15, 25), 7, 5);
    expect(c.weapons).toEqual(['Axe', 'Mace']);
    expect(c.meals).toBe(1);
    expect(c.gold).toBe(7);
    expect(c.specialItems).toEqual(['Map of Sommerlund']);
    expect(defaultModifiers(c).unarmed).toBe(false);
  });

  it('applies Endurance from armour and extra gold or meals', () => {
    const chain = withBook1Equipment(newCharacter('kai', 15, 25), 0, 4);
    expect([chain.endurance, chain.maxEndurance, chain.specialItems]).toEqual([29, 29, ['Map of Sommerlund', 'Chainmail Waistcoat']]);
    expect(withBook1Equipment(newCharacter('kai', 15, 25), 3, 9).gold).toBe(15);
    expect(withBook1Equipment(newCharacter('kai', 15, 25), 3, 3).meals).toBe(3);
    expect(withBook1Equipment(newCharacter('kai', 15, 25), 3, 6).backpack).toEqual(['Healing Potion']);
  });
});

describe('combatSkillHints edge cases', () => {
  it('marks fighting bare-handed as the No weapon penalty', () => {
    const h = combatSkillHints(section('<p>You are unarmed and must fight the Giaks with your bare hands. Deduct 4 points from your COMBAT SKILL and fight them one at a time.</p>'));
    expect(h).toEqual([expect.objectContaining({ delta: -4, auto: true, unarmed: true })]);
  });

  it('skips setting COMBAT SKILL to a value', () => {
    expect(combatSkillHints(section('<p>For this psychic combat reduce your current COMBAT SKILL score to 15 and conduct the combat in the normal way.</p>'))).toEqual([]);
  });

  it('keeps sentences whole across "e.g."', () => {
    const h = combatSkillHints(section('<p>If you are not using an edged weapon (e.g. a Mace, a Quarterstaff, or a Warhammer), deduct 4 points from your COMBAT SKILL for the duration of this combat.</p>'));
    expect(h).toEqual([expect.objectContaining({ delta: -4, auto: false })]);
    expect(h[0].text.startsWith('If you')).toBe(true);
  });
});

describe('immuneTo', () => {
  const p = (t: string) => section(`<p>${t}</p>`);
  it('reads the books’ immunity sentences', () => {
    expect(immuneTo(p('This creature is immune to Mindblast (but not Psi-surge).'), 'Mindblast')).toBe(true);
    expect(immuneTo(p('This creature is immune to Mindblast (but not Psi-surge).'), 'Psi-surge')).toBe(false);
    expect(immuneTo(p('These beings are immune to all forms of psychic attack, except Kai-surge and Kai-blast.'), 'Psi-surge')).toBe(true);
    expect(immuneTo(p('These beings are immune to all forms of psychic attack, except Kai-surge and Kai-blast.'), 'Kai-surge')).toBe(false);
    expect(immuneTo(p('Arch Druid Cadak is immune to Mindblast and Psi-surge, but he is vulnerable to Kai-surge.'), 'Psi-surge')).toBe(true);
    expect(immuneTo(p('These undead creatures are immune to Mindblast, Psi-surge, and Kai-surge.'), 'Kai-surge')).toBe(true);
    expect(immuneTo(p('You possess the Grand Master Discipline of Kai-surge to which the Wild Dogs are not immune, so you add 8 points.'), 'Kai-surge')).toBe(false);
    expect(immuneTo(p('Zashnor is immune to Mindblast, and has partial resistance to Kai-surge and Kai-blast.'), 'Kai-surge')).toBe(false);
    expect(immuneTo(p('Two Giaks attack you.'), 'Mindblast')).toBe(false);
  });
});

describe('doubleEnemyLoss', () => {
  const p = (t: string) => section(`<p>${t}</p>`);
  it('finds the enemy losing double, and its condition', () => {
    expect(doubleEnemyLoss(p('If you wield the Sommerswerd in this combat, you may double this undead creature’s ENDURANCE point loss.')))
      .toMatchObject({ sommerswerd: true, auto: true });
    expect(doubleEnemyLoss(p('Fight the combat as usual, but double all ENDURANCE points lost by the bird.'))).toMatchObject({ sommerswerd: false, auto: true });
    expect(doubleEnemyLoss(p('If you choose to use Mindblast or Psi-surge during combat, double all ENDURANCE point losses sustained by the enemy.')))
      .toMatchObject({ sommerswerd: false, auto: false });
    expect(doubleEnemyLoss(p('Unless you have the Magnakai Discipline of Curing, double all ENDURANCE points you lose during this combat due to the venomous bite of the monster.'))).toBeUndefined();
    expect(doubleEnemyLoss(p('Two Giaks attack you.'))).toBeUndefined();
  });
});

describe('an ally’s damage each round (Book 3, §180)', () => {
  it('finds it and who inflicts it', () => {
    expect(allyDamage(section('<p>Deduct an additional 3 ENDURANCE points from the Kalkoth’s ENDURANCE point total for each round of combat you fight. This represents the damage inflicted by Fenor.</p>')))
      .toMatchObject({ loss: 3, by: 'Fenor' });
    expect(allyDamage(section('<p>You must deduct an additional 2 ENDURANCE points for every round of combat thereafter, due to lack of oxygen.</p>'))).toBeUndefined();
  });
  it('comes on top of your own blow, and can finish the enemy', () => {
    const you = { combatSkill: 15, endurance: 20 };
    const plain = fightRound(you, { combatSkill: 11, endurance: 35 }, 5, 1);
    expect(fightRound(you, { combatSkill: 11, endurance: 35 }, 5, 1, { enemyExtraLoss: 3 }).enemyEndurance).toBe(plain.enemyEndurance - 3);
    expect(fightRound(you, { combatSkill: 11, endurance: 2 }, 5, 1, { enemyExtraLoss: 3 }).enemyEndurance).toBe(0);
  });
});
