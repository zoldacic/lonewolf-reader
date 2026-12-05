import { describe, expect, it } from 'vitest';
import { newCharacter } from '../src/lib/character';
import { footnoteRule, ruleApplies } from '../src/lib/footnotes';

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
