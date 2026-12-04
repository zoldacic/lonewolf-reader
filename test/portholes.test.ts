import { describe, expect, it } from 'vitest';
import { diceGame, playRound, spinWheel, wheelGame } from '../src/lib/portholes';

const section = (...paras: string[]) => {
  const div = document.createElement('div');
  div.innerHTML = paras.map((p) => `<p>${p}</p>`).join('');
  return div;
};

const BOOK2 = section(
  'Each player stakes 3 Gold Crowns per throw. There are two other players in the game and they all place their stake money into a hat before the dice are rolled.',
  'Pick two numbers from the Random Number Table for each of the other two players, and note these scores down. Now pick two numbers from the Random Number Table for yourself. If your total is higher than the other players, you win 6 Gold Crowns. If either of the other players beat your score, you lose 3 Gold Crowns. You may leave the game at any time, but you must stop playing if you lose all your Crowns (bad luck!).',
);

describe('Portholes', () => {
  it('reads the stake and what you win or lose (Book 2, §308)', () => {
    expect(diceGame(BOOK2)).toMatchObject({ stake: 3, win: 6, loss: 3 });
  });

  it('reads it in Lune too (Book 10, §218)', () => {
    const g = diceGame(section(
      'Each player must stake 12 Lune (3 Gold Crowns) per throw of the dice, and this money is bet before the dice are rolled.',
      'Pick two numbers from the Random Number Table for each of the other two players and note these scores in the margin of your Action Chart. Now pick two numbers from the Random Number Table for yourself. If your total is greater than the other players you win 24 Lune. If either of the other players beats your score, you lose your stake (12 Lune or 3 Gold Crowns).',
    ));
    expect(g).toMatchObject({ stake: 3, win: 6, loss: 3 });
  });

  it('is not every section with two numbers to pick', () => {
    expect(diceGame(section('Pick two numbers from the Random Number Table and add them together.'))).toBeUndefined();
  });

  it('plays a round: highest wins, anyone higher loses, a tie for the top keeps your gold', () => {
    const g = diceGame(BOOK2)!;
    expect(playRound(g, [3, 4, 2, 2, 9, 1])).toMatchObject({ outcome: 'won', delta: 6, you: { total: 10 } });
    expect(playRound(g, [9, 4, 2, 2, 5, 1])).toMatchObject({ outcome: 'lost', delta: -3 });
    expect(playRound(g, [3, 4, 2, 2, 5, 2])).toMatchObject({ outcome: 'tie', delta: 0 });
  });

  it('two 0s win outright', () => {
    const g = diceGame(BOOK2)!;
    expect(playRound(g, [9, 9, 8, 8, 0, 0])).toMatchObject({ outcome: 'won', delta: 6, you: { portholes: true } });
    expect(playRound(g, [0, 0, 8, 8, 9, 9])).toMatchObject({ outcome: 'lost', delta: -3 });
  });
});

describe('Cartwheel (Book 2, §238)', () => {
  const s = section(
    'You are excited by the chance of being able to win some gold and you quickly enter. You are given a silver token worth 1 Gold Crown, that can only be used in this gaming-house. (You only receive the free silver token once, regardless of how many times you may enter the gaming-house.)',
    'To play ‘Cartwheel’, you must first decide the number you would like to bet on and just how many Gold Crowns you would like to stake. Make a note of these numbers and then pick a number from the Random Number Table. If you pick exactly the same number, you win 8 Gold Crowns for every 1 Gold Crown that you gamble. If the number you pick is immediately before or after the correct choice, you win 5 Gold Crowns for every 1 Gold Crown that you stake. (Note that 0 sits between 9 and 1 in Cartwheel.) There is a limit to how much you can win on this table: 40 Gold Crowns.',
  );
  it('reads the odds, the limit and the token', () => {
    expect(wheelGame(s)).toMatchObject({ exact: 8, near: 5, limit: 40, token: 1 });
    expect(wheelGame(section('Pick a number from the Random Number Table.'))).toBeUndefined();
  });
  it('pays on the number and next to it, with 0 between 9 and 1', () => {
    const g = wheelGame(s)!;
    expect(spinWheel(g, 4, 2, 4)).toMatchObject({ outcome: 'exact', delta: 16 });
    expect(spinWheel(g, 4, 2, 5)).toMatchObject({ outcome: 'near', delta: 10 });
    expect(spinWheel(g, 0, 1, 9)).toMatchObject({ outcome: 'near', delta: 5 });
    expect(spinWheel(g, 9, 1, 0)).toMatchObject({ outcome: 'near', delta: 5 });
    expect(spinWheel(g, 4, 3, 7)).toMatchObject({ outcome: 'miss', delta: -3 });
  });
});
