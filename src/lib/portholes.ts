// "Portholes" (Book 2 §308; "Bullseyes" in Book 10 §218): each player throws two ten-sided dice and adds
// them; the highest total wins, and two 0s win outright. You play against two others for a stake per throw.

export interface DiceGame {
  /** The paragraph that explains how to play, where the game box goes. */
  paragraph: Element;
  /** Gold Crowns staked per throw. */
  stake: number;
  /** Gold Crowns won by beating both other players. */
  win: number;
  /** Gold Crowns lost when either beats you. */
  loss: number;
}

export interface Throw { dice: [number, number]; total: number; portholes: boolean }

export interface DiceRound {
  others: [Throw, Throw];
  you: Throw;
  /** Gold Crowns won (+) or lost (−); 0 on a tie for the best score. */
  delta: number;
  outcome: 'won' | 'lost' | 'tie';
}

const NUM = '(\\d+)';
const clean = (s: string) => s.replace(/ /g, ' ').replace(/\s+/g, ' ');
/** Lune, the currency of some later books: 4 to a Gold Crown. */
const crowns = (n: number, unit: string) => (/^Lune$/i.test(unit) ? n / 4 : n);

/** The section's game of "Portholes", if it has one. */
export function diceGame(section: Element): DiceGame | undefined {
  const paras = Array.from(section.querySelectorAll('p')).filter((p) => !/\bchoice\b/.test(p.className));
  const paragraph = paras.find((p) => /\bPick two numbers from the Random Number Table for each of the other two players\b/i.test(clean(p.textContent ?? '')));
  if (!paragraph) return undefined;
  const all = clean(paras.map((p) => p.textContent ?? '').join(' '));
  const rules = clean(paragraph.textContent ?? '');
  // "Each player stakes 3 Gold Crowns per throw", "must stake 12 Lune (3 Gold Crowns) per throw".
  const stake = new RegExp(`\\bstakes?\\s+${NUM}\\s+(Gold Crowns?|Lune)(?:\\s*\\((${NUM.slice(1, -1)})\\s+Gold Crowns?\\))?`, 'i').exec(all);
  const win = new RegExp(`\\byou win\\s+${NUM}\\s+(Gold Crowns?|Lune)\\b`, 'i').exec(rules);
  const loss = new RegExp(`\\byou lose\\s+${NUM}\\s+Gold Crowns?\\b`, 'i').exec(rules);
  const stakeCrowns = stake ? (stake[3] ? Number(stake[3]) : crowns(Number(stake[1]), stake[2])) : undefined;
  const winCrowns = win ? crowns(Number(win[1]), win[2]) : undefined;
  // "you lose your stake (12 Lune or 3 Gold Crowns)".
  const lossCrowns = loss ? Number(loss[1]) : /\blose your stake\b/i.test(rules) ? stakeCrowns : undefined;
  if (!stakeCrowns || !winCrowns || !lossCrowns) return undefined;
  return { paragraph, stake: stakeCrowns, win: winCrowns, loss: lossCrowns };
}

const throwOf = (a: number, b: number): Throw => ({ dice: [a, b], total: a + b, portholes: a === 0 && b === 0 });

/** One throw for everyone, from six numbers picked (two each for the other players, then two for you). */
export function playRound(game: DiceGame, n: number[]): DiceRound {
  const others: [Throw, Throw] = [throwOf(n[0], n[1]), throwOf(n[2], n[3])];
  const you = throwOf(n[4], n[5]);
  const best = Math.max(...others.map((o) => o.total));
  // Two 0s win outright; when you and another both throw them, neither beats the other.
  const theirPortholes = others.some((o) => o.portholes);
  const outcome = you.portholes ? (theirPortholes ? 'tie' : 'won')
    : theirPortholes || best > you.total ? 'lost'
    : you.total > best ? 'won' : 'tie';
  return { others, you, outcome, delta: outcome === 'won' ? game.win : outcome === 'lost' ? -game.loss : 0 };
}

// "Cartwheel" (Book 2 §238): bet Gold Crowns on a number 0–9 and pick one from the Random Number Table.

export interface WheelGame {
  paragraph: Element;
  /** Gold Crowns won per Crown staked: on the number, and on a number next to it (0 sits between 9 and 1). */
  exact: number;
  near: number;
  /** Most you can take away from the table. */
  limit?: number;
  /** A free token worth this many Crowns, to bet only here and given only once. */
  token?: number;
}

export interface Spin { bet: number; stake: number; number: number; outcome: 'exact' | 'near' | 'miss'; delta: number }

const WHEEL_EXACT = new RegExp(`\\bIf you pick exactly the same number, you win\\s+${NUM}\\s+Gold Crowns? for every 1 Gold Crown`, 'i');
const WHEEL_NEAR = new RegExp(`\\bimmediately before or after the correct (?:choice|number)[^.]*?\\byou win\\s+${NUM}\\s+Gold Crowns? for every 1 Gold Crown`, 'i');

/** The section's game of "Cartwheel", if it has one. */
export function wheelGame(section: Element): WheelGame | undefined {
  const paras = Array.from(section.querySelectorAll('p')).filter((p) => !/\bchoice\b/.test(p.className));
  const paragraph = paras.find((p) => WHEEL_EXACT.test(clean(p.textContent ?? '')));
  if (!paragraph) return undefined;
  const all = clean(paras.map((p) => p.textContent ?? '').join(' '));
  const rules = clean(paragraph.textContent ?? '');
  const near = WHEEL_NEAR.exec(rules);
  const limit = new RegExp(`\\blimit to how much you can win[^.:]*:?\\s*${NUM}\\s+Gold Crowns?`, 'i').exec(rules);
  const token = new RegExp(`\\btoken worth\\s+${NUM}\\s+Gold Crowns?`, 'i').exec(all);
  return {
    paragraph,
    exact: Number(WHEEL_EXACT.exec(rules)![1]),
    near: near ? Number(near[1]) : 0,
    ...(limit ? { limit: Number(limit[1]) } : {}),
    ...(token ? { token: Number(token[1]) } : {}),
  };
}

/** The outcome of betting `stake` Crowns on `bet` when `number` is picked: winnings, or the stake lost. */
export function spinWheel(game: WheelGame, bet: number, stake: number, number: number): Spin {
  const outcome = number === bet ? 'exact' : (number === (bet + 1) % 10 || number === (bet + 9) % 10) && game.near ? 'near' : 'miss';
  const delta = outcome === 'exact' ? game.exact * stake : outcome === 'near' ? game.near * stake : -stake;
  return { bet, stake, number, outcome, delta };
}
