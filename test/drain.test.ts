import { describe, expect, it } from 'vitest';
import { newCharacter } from '../src/lib/character';
import { airRounds, drainApplies, roundDrain } from '../src/lib/drain';

const el = (t: string) => { const d = document.createElement('div'); d.innerHTML = `<p>${t}</p>`; return d; };
const kai = (...disciplines: string[]) => ({ ...newCharacter('kai', 15, 25), disciplines });

describe('ENDURANCE lost every round', () => {
  it('unless you have Mindshield', () => {
    for (const t of [
      'Unless you possess the Kai Discipline of Mindshield, you must lose 2 ENDURANCE points for every round of combat that you fight this creature.',
      'If you do not have the Kai Discipline of Mindshield, you will lose 2 ENDURANCE points for every round of combat that you fight it.',
    ]) {
      const d = roundDrain(el(t))!;
      expect(d.loss).toBe(2);
      expect(drainApplies(d, kai('Tracking')).met).toBe(true);
      expect(drainApplies(d, kai('Mindshield'))).toEqual({ met: false, label: 'You have Mindshield' });
    }
  });
  it('at the beginning of the round, or whatever you have', () => {
    expect(roundDrain(el('Unless you possess the Magnakai Discipline of Psi-screen, you must reduce your ENDURANCE by 2 points at the beginning of every round that you fight this creature.'))).toMatchObject({ loss: 2, atStart: true });
    const lack = roundDrain(el('However, due to your lack of air, you must automatically deduct 2 ENDURANCE points for every round that you fight.'))!;
    expect(lack.cond).toBeUndefined();
    expect(drainApplies(lack, kai())).toEqual({ met: true });
  });
  it('once your air runs out (book 4, 194)', () => {
    const d = roundDrain(el('Pick a number from the Random Number Table. If you have the Kai Discipline of Mind Over Matter, you can add 2 to the number you have picked. If the fight lasts longer than the number of rounds you can endure underwater, you will lose an additional 2 ENDURANCE points for every round of combat thereafter due to lack of oxygen.'))!;
    expect(d.loss).toBe(2);
    expect(airRounds(d, 4, kai())).toBe(4);
    expect(airRounds(d, 0, kai('Mind Over Matter'))).toBe(12);
  });
  it('not the enemy’s loss, or the cost of your own Kai-surge', () => {
    expect(roundDrain(el('Deduct an additional 3 ENDURANCE points from the Kalkoth’s ENDURANCE point total for each round of combat you fight.'))).toBeUndefined();
    expect(roundDrain(el('If you possess Kai-surge and use it during this combat, you may add 4 points to your COMBAT SKILL at a cost of 1 ENDURANCE point per round.'))).toBeUndefined();
  });
});
