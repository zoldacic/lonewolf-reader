import { fightRound, lookup, ratioColumn } from '../src/lib/combat';

describe('ratioColumn', () => {
  it.each([
    [-20, 0], [-11, 0], [-10, 1], [-9, 1], [-8, 2], [-7, 2], [-2, 5], [-1, 5],
    [0, 6], [1, 7], [2, 7], [3, 8], [9, 11], [10, 11], [11, 12], [30, 12],
  ])('ratio %i -> column %i', (ratio, col) => expect(ratioColumn(ratio)).toBe(col));
});

describe('lookup', () => {
  it('reads known cells of the Combat Results Table', () => {
    expect(lookup(-11, 1)).toEqual([0, 'K']);
    expect(lookup(-11, 0)).toEqual([6, 0]);
    expect(lookup(0, 1)).toEqual([3, 5]);
    expect(lookup(0, 0)).toEqual([12, 0]);
    expect(lookup(11, 1)).toEqual([9, 3]);
    expect(lookup(11, 0)).toEqual(['K', 0]);
    expect(lookup(5, 5)).toEqual([10, 2]);
  });
  it('gets steadily better for Lone Wolf as the ratio and random number rise', () => {
    const n = (l: number | 'K') => (l === 'K' ? 99 : l);
    for (let rn = 1; rn <= 10; rn++) {
      for (let ratio = -11; ratio < 11; ratio++) {
        const [e1, l1] = lookup(ratio, rn % 10);
        const [e2, l2] = lookup(ratio + 1, rn % 10);
        expect(n(e2)).toBeGreaterThanOrEqual(n(e1));
        expect(n(l2)).toBeLessThanOrEqual(n(l1));
      }
    }
  });
  it('rejects random numbers outside 0-9', () => {
    expect(() => lookup(0, 10)).toThrow();
  });
});

describe('fightRound', () => {
  it('applies losses and never goes below zero', () => {
    const r = fightRound({ combatSkill: 15, endurance: 3 }, { combatSkill: 15, endurance: 25 }, 1, 1);
    expect(r).toMatchObject({ ratio: 0, enemyEndurance: 22, playerEndurance: 0 });
  });
  it('K kills outright', () => {
    const r = fightRound({ combatSkill: 30, endurance: 20 }, { combatSkill: 10, endurance: 50 }, 0, 1);
    expect(r.enemyEndurance).toBe(0);
    expect(r.playerEndurance).toBe(20);
  });
  it('supports double enemy loss and ignoring player loss', () => {
    const r = fightRound({ combatSkill: 10, endurance: 20 }, { combatSkill: 10, endurance: 20 }, 1, 1,
      { enemyLossMultiplier: 2, ignorePlayerLoss: true });
    expect(r.enemyEndurance).toBe(14);
    expect(r.playerEndurance).toBe(20);
  });
});

// The Combat Results Table as printed in Book 1 (Project Aon edition):
// random number, then "enemy/Lone Wolf" losses for ratio <= -11 ... >= +11.
const BOOK1_CRT = [
  '1 0/k 0/k 0/8 0/6 1/6 2/5 3/5 4/5 5/4 6/4 7/4 8/3 9/3',
  '2 0/k 0/8 0/7 1/6 2/5 3/5 4/4 5/4 6/3 7/3 8/3 9/3 10/2',
  '3 0/8 0/7 1/6 2/5 3/5 4/4 5/4 6/3 7/3 8/3 9/2 10/2 11/2',
  '4 0/8 1/7 2/6 3/5 4/4 5/4 6/3 7/3 8/2 9/2 10/2 11/2 12/2',
  '5 1/7 2/6 3/5 4/4 5/4 6/3 7/2 8/2 9/2 10/2 11/2 12/2 14/1',
  '6 2/6 3/6 4/5 5/4 6/3 7/2 8/2 9/2 10/2 11/1 12/1 14/1 16/1',
  '7 3/5 4/5 5/4 6/3 7/2 8/2 9/1 10/1 11/1 12/0 14/0 16/0 18/0',
  '8 4/4 5/4 6/3 7/2 8/1 9/1 10/0 11/0 12/0 14/0 16/0 18/0 k/0',
  '9 5/3 6/3 7/2 8/0 9/0 10/0 11/0 12/0 14/0 16/0 18/0 k/0 k/0',
  '0 6/0 7/0 8/0 9/0 10/0 11/0 12/0 14/0 16/0 18/0 k/0 k/0 k/0',
];

describe('Combat Results Table', () => {
  it('matches the table printed in Book 1', () => {
    const ratios = [-11, -9, -7, -5, -3, -1, 0, 1, 3, 5, 7, 9, 11];
    const parse = (x: string) => (x === 'k' ? 'K' : Number(x));
    for (const line of BOOK1_CRT) {
      const [rn, ...cells] = line.split(' ');
      cells.forEach((cell, i) => {
        const [e, l] = cell.split('/');
        expect([rn, ratios[i], ...lookup(ratios[i], Number(rn))]).toEqual([rn, ratios[i], parse(e), parse(l)]);
      });
    }
  });
});
