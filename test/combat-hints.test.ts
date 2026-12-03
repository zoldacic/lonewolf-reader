import { describe, expect, it } from 'vitest';
import { combatSkillHints } from '../src/lib/gamebook';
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

  it('only suggests conditional or round-limited changes', () => {
    const h = combatSkillHints(section(
      '<p>Deduct 2 points from your COMBAT SKILL unless you have the Kai Discipline of Mindshield.</p>',
      '<p>If you possess Animal Mastery, add 2 to your COMBAT SKILL for the duration of this fight.</p>',
      '<p>Deduct 2 from your COMBAT SKILL for the first 3 rounds of combat.</p>',
    ));
    expect(h.map((x) => [x.delta, x.auto])).toEqual([[-2, false], [2, false], [-2, false]]);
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
