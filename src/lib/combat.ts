// The Lone Wolf Combat Results Table.
// Each cell is [enemy loss, Lone Wolf loss]; 'K' means killed outright.

export type Loss = number | 'K';
export type Cell = readonly [Loss, Loss];

/** Column labels, from Combat Ratio <= -11 up to >= +11. */
export const CRT_COLUMNS = [
  '≤ -11', '-10/-9', '-8/-7', '-6/-5', '-4/-3', '-2/-1', '0',
  '+1/+2', '+3/+4', '+5/+6', '+7/+8', '+9/+10', '≥ +11',
] as const;

// Columns from Combat Ratio <= -11 to >= +11; each lists random numbers 1..9 then 0,
// as "enemy loss/Lone Wolf loss".
const COLUMNS: string[] = [
  '0/K 0/K 0/8 0/8 1/7 2/6 3/5 4/4 5/3 6/0', // <= -11
  '0/K 0/8 0/7 1/7 2/6 3/6 4/5 5/4 6/3 7/0', // -10/-9
  '0/8 0/7 1/6 2/6 3/5 4/5 5/4 6/3 7/2 8/0', // -8/-7
  '0/6 1/6 2/5 3/5 4/4 5/4 6/3 7/2 8/0 9/0', // -6/-5
  '1/6 2/5 3/5 4/4 5/4 6/3 7/2 8/1 9/0 10/0', // -4/-3
  '2/5 3/5 4/4 5/4 6/3 7/2 8/2 9/1 10/0 11/0', // -2/-1
  '3/5 4/4 5/4 6/3 7/2 8/2 9/1 10/0 11/0 12/0', // 0
  '4/5 5/4 6/3 7/3 8/2 9/2 10/1 11/0 12/0 14/0', // +1/+2
  '5/4 6/3 7/3 8/2 9/2 10/2 11/1 12/0 14/0 16/0', // +3/+4
  '6/4 7/3 8/3 9/2 10/2 11/1 12/0 14/0 16/0 18/0', // +5/+6
  '7/4 8/3 9/2 10/2 11/2 12/1 14/0 16/0 18/0 K/0', // +7/+8
  '8/3 9/3 10/2 11/2 12/2 14/1 16/0 18/0 K/0 K/0', // +9/+10
  '9/3 10/2 11/2 12/2 14/1 16/1 18/0 K/0 K/0 K/0', // >= +11
];

const parseLoss = (x: string): Loss => (x === 'K' ? 'K' : Number(x));

/** Rows indexed by random number 1..9 then 0 (index 0 = random number 1). */
const ROWS: Cell[][] = Array.from({ length: 10 }, (_, row) =>
  COLUMNS.map((col) => {
    const [e, l] = col.split(' ')[row].split('/');
    return [parseLoss(e), parseLoss(l)] as const;
  }),
);

/** Map a combat ratio to its CRT column index (0..12). */
export function ratioColumn(ratio: number): number {
  if (ratio <= -11) return 0;
  if (ratio >= 11) return 12;
  if (ratio === 0) return 6;
  // -10/-9 -> 1 ... -2/-1 -> 5, +1/+2 -> 7 ... +9/+10 -> 11
  return ratio < 0 ? 6 - Math.ceil(-ratio / 2) : 6 + Math.ceil(ratio / 2);
}

export function lookup(ratio: number, random: number): Cell {
  if (!Number.isInteger(random) || random < 0 || random > 9) throw new RangeError(`random ${random}`);
  const row = random === 0 ? 9 : random - 1;
  return ROWS[row][ratioColumn(ratio)];
}

export function crtRows(): { random: number; cells: Cell[] }[] {
  return ROWS.map((cells, i) => ({ random: i === 9 ? 0 : i + 1, cells }));
}

export interface Combatant {
  combatSkill: number;
  endurance: number;
}

export interface RoundResult {
  round: number;
  random: number;
  ratio: number;
  enemyLoss: Loss;
  playerLoss: Loss;
  enemyEndurance: number;
  playerEndurance: number;
}

export interface RoundOptions {
  /** Multiplier on enemy losses (some fights double damage dealt). */
  enemyLossMultiplier?: number;
  /** ENDURANCE the enemy loses on top, whatever the roll (an ally fighting beside you). */
  enemyExtraLoss?: number;
  /** Lone Wolf takes no damage this round (e.g. "ignore your losses in the first round"). */
  ignorePlayerLoss?: boolean;
}

/** Resolve one round of combat. Endurance never drops below 0. */
export function fightRound(
  player: Combatant,
  enemy: Combatant,
  random: number,
  round: number,
  opts: RoundOptions = {},
): RoundResult {
  const ratio = player.combatSkill - enemy.combatSkill;
  const [eLoss, pLoss] = lookup(ratio, random);
  const mult = opts.enemyLossMultiplier ?? 1;
  const enemyEndurance = eLoss === 'K' ? 0 : Math.max(0, enemy.endurance - eLoss * mult - (opts.enemyExtraLoss ?? 0));
  const playerEndurance = opts.ignorePlayerLoss
    ? player.endurance
    : pLoss === 'K' ? 0 : Math.max(0, player.endurance - pLoss);
  return { round, random, ratio, enemyLoss: eLoss, playerLoss: pLoss, enemyEndurance, playerEndurance };
}
