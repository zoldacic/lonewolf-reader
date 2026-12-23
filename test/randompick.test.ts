import { describe, expect, it } from 'vitest';
import { goldFor, modifierApplies, modifierCheck, numberRange, pickTotal, randomPick } from '../src/lib/randompick';
import { newCharacter } from '../src/lib/character';

const section = (paras: string[], choices: string[]) => {
  const div = document.createElement('div');
  div.innerHTML = paras.map((p) => `<p>${p}</p>`).join('') + choices.map((c) => `<p class="choice">${c}</p>`).join('');
  return div;
};
const values = (text: string) => [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((n) => numberRange(text)?.test(n));

describe('Random Number Table choices', () => {
  it('reads the ranges choices give', () => {
    expect(values('If the number you have picked is 0–4, turn to 23.')).toEqual([0, 1, 2, 3, 4]);
    expect(values('If your total score is now 7 or higher, turn to 165.')).toEqual([7, 8, 9, 10, 11, 12]);
    expect(values('If your total is now 3 or less, turn to 2.')).toEqual([-2, -1, 0, 1, 2, 3]);
    expect(values('If you have picked 0–1, turn to 53.')).toEqual([0, 1]);
    expect(values('If the number is 0, turn to 312.')).toEqual([0]);
    expect(values('If your total is now −2–1, turn to 9.')).toEqual([-2, -1, 0, 1]);
    expect(values('If the number you have picked is even (i.e. 0, 2, 4, 6, or 8), turn to 4.')).toEqual([-2, 0, 2, 4, 6, 8, 10, 12]);
    expect(numberRange('If you have the Kai Discipline of Sixth Sense, turn to 96.')).toBeUndefined();
    expect(numberRange('If you have 10 or more ENDURANCE points left, turn to 4.')).toBeUndefined();
  });
  it('finds the pick, its adjustments and 0 = 10', () => {
    const pick = randomPick(section(
      ['Pick a number from the Random Number Table (0 = 10). If you have the Kai Discipline of Sixth Sense, you may add 2 to this number.'],
      ['If your total is now 1–5, turn to 10.', 'If it is 6 or higher, turn to 20.'],
    ))!;
    expect(pick.zeroIsTen).toBe(true);
    expect(pick.modifiers).toEqual([{ delta: 2, text: 'If you have the Kai Discipline of Sixth Sense, you may add 2 to this number.' }]);
    expect(pick.ranges.map((r) => r?.label)).toEqual(['1–5', '6 or higher']);
    expect(pickTotal(pick, 0, [true])).toBe(12);
    expect(pickTotal(pick, 3, [false])).toBe(3);
    expect(randomPick(section(['Pick a number from the Random Number Table.'], ['If you survive, turn to 3.']))).toBeUndefined();
  });
  it('tells whether adjustments apply', () => {
    const c = { ...newCharacter('kai', 15, 25), disciplines: ['Sixth Sense'], endurance: 7 };
    expect(modifierApplies('If you have the Kai Discipline of Sixth Sense, you may add 2 to this number.', c)).toBe(true);
    expect(modifierApplies('If you have the Kai Discipline of Hunting, add 2 to the number you have picked.', c)).toBe(false);
    expect(modifierApplies('If your current ENDURANCE point total is less than 10, deduct 2 from the number that you have picked.', c)).toBe(true);
    expect(modifierApplies('If your current ENDURANCE points score is 10 or higher, add 1 to the number you have picked.', c)).toBe(false);
    expect(modifierApplies('Now add 2 to the number you have picked.', c)).toBe(true);
    expect(modifierApplies('If at any time you have smeared Baknar oil into your skin, add 2 to the number you have picked.', c)).toBeUndefined();
    expect(modifierApplies('If you have completed the Lore-circle of Solaris, add 2 to the number you have picked.', c)).toBeUndefined();
    const bow = { ...newCharacter('magnakai', 15, 25), disciplines: ['Weaponmastery'], skilledWeapons: ['Sword'] };
    expect(modifierApplies('If you have the Magnakai Discipline of Weaponmastery with Bow, add 2 to the number you have picked.', bow)).toBe(false);
  });

  it('reads outcomes told in the text', () => {
    const pick = randomPick(section(
      ['The bolt flies towards you. Pick a number from the Random Number Table.', 'If the number is 0–5, the bolt misses you and shatters part of the wall. If the number is 6–9, then you have been hit in the back and lose a further 4 ENDURANCE points.'],
      ['Turn to 4.'],
    ))!;
    expect(pick.outcomes.map((o) => [o.range.label, o.endurance])).toEqual([['0–5', 0], ['6–9', -4]]);
    const one = randomPick(section(
      ['Pick a number from the Random Number Table.', 'If the number picked is 7–9, your Backpack is intact but you have been wounded in both arms. Lose 3 ENDURANCE points and run to the trees.'],
      ['Turn to 4.'],
    ))!;
    expect(one.outcomes.map((o) => o.endurance)).toEqual([-3]);
    const adjust = randomPick(section(
      ['Pick a number from the Random Number Table. Check your ENDURANCE. If it is 10 or lower, deduct 1.', 'If the number is 0–4, you slip.'],
      ['Turn to 4.'],
    ))!;
    expect(adjust.outcomes.map((o) => o.range.label)).toEqual(['0–4']);
  });
});

describe('a pick that decides a sum of gold', () => {
  it('loses the number picked (Book 2, §57)', () => {
    const pick = randomPick(section(['With the back of his gloved hand, the guard knocks the gold from your grasp and it drops into the dark waters of the Rymerift. Pick a number from the Random Number Table to determine how much gold you have lost (0 = 10 Gold Crowns).'], ['Turn to 282.']))!;
    expect(pick.gold).toEqual({ sign: -1, add: 0 });
    expect(pick.zeroIsTen).toBe(true);
    expect(goldFor(pick, 7)).toBe(-7);
    expect(goldFor(pick, 0)).toBe(-10);
  });
  it('wins the number picked plus 5 (Book 2, §116)', () => {
    const pick = randomPick(section(['Pick a number from the Random Number Table and add 5 to it. This equals the number of Gold Crowns that you win before the rogue suspects something is wrong and ends the game.'], ['Turn to 314.']))!;
    expect(pick.gold).toEqual({ sign: 1, add: 5 });
    expect(goldFor(pick, 0)).toBe(5);
    expect(goldFor(pick, 4)).toBe(9);
  });
  it('gives Bayan the number picked (Book 16, §64)', () => {
    expect(randomPick(section(['Pick a number from the Random Number Table (0=10). The number you have chosen is equal to the number of Gold Crowns you give to Bayan.'], ['Turn to 2.']))?.gold).toEqual({ sign: -1, add: 0 });
  });
  it('leaves other picks alone', () => {
    expect(randomPick(section(['Pick a number from the Random Number Table.'], ['If the number you have picked is 0–4, turn to 2.', 'If it is 5–9, turn to 3.']))?.gold).toBeUndefined();
  });
});

describe('Hunting and low ENDURANCE (book 3, 284)', () => {
  const hunting = 'If you have the Kai Discipline of Hunting, you may add 2 to the number you have picked.';
  const weak = 'If your current ENDURANCE points total is less than 8, deduct 2 from the number you have picked.';
  const c = (endurance: number, disciplines: string[] = []) => ({ ...newCharacter('kai', 15, 25), endurance, disciplines });
  it('says why each counts or not', () => {
    expect(modifierCheck(hunting, c(20, ['Hunting']))).toEqual({ met: true, label: 'You have Hunting' });
    expect(modifierCheck(hunting, c(20, ['Tracking']))).toEqual({ met: false, label: "Requires Hunting, which you don't have" });
    expect(modifierCheck(weak, c(7))).toEqual({ met: true, label: 'Your ENDURANCE is 7' });
    expect(modifierCheck(weak, c(8))).toEqual({ met: false, label: 'Your ENDURANCE is 8' });
    expect(modifierCheck('Add 1 to the number.', c(8))).toEqual({ met: true });
  });
});
