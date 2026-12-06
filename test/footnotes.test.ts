import { describe, expect, it } from 'vitest';
import { newCharacter } from '../src/lib/character';
import { footnoteGivesBackpack, footnoteRule, ruleApplies } from '../src/lib/footnotes';

describe('footnote rules (Book 2, §289)', () => {
  const text = '[11] (Section 289) To preserve continuity, if you no longer possess the Seal of Hammerdal, you leave the shop immediately. Turn to Section 186.';
  it('reads the item and where you go without it', () => {
    expect(footnoteRule(text, '11')).toEqual({ mark: '11', item: 'Seal of Hammerdal', outcome: 'you leave the shop immediately', target: 'sect186' });
    expect(footnoteRule('[8] (Section 286) If you automatically kill Tagazin, he doesn’t die but is severely weakened. You should still turn to Section 20.')).toBeUndefined();
  });
  it('applies only without the item', () => {
    const rule = footnoteRule(text)!;
    const c = newCharacter('kai', 15, 25);
    expect(ruleApplies(rule, { ...c, specialItems: ['Seal of Hammerdal'] })).toBe(false);
    expect(ruleApplies(rule, { ...c, specialItems: [] })).toBe(true);
  });
});

describe('a footnote that hands you a Backpack', () => {
  it('only when it says you are outfitted with one', () => {
    expect(footnoteGivesBackpack('(Section 31) If you do not have a Backpack, you may choose to assume here that you are outfitted with one by Rhygar.')).toBe(true);
    expect(footnoteGivesBackpack('(Section 262) You have lost your Backpack and therefore cannot carry the Meal or the Orange Potion.')).toBe(false);
  });
});
