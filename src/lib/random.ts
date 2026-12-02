/** A pick from the Random Number Table: an integer 0-9. */
export function randomNumber(rng: () => number = Math.random): number {
  return Math.floor(rng() * 10);
}
