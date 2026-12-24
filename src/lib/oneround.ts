// Fights of a single round, where who lost more decides the way on: "You will only be able to fight one round
// of combat before the momentum of his attack carries him past you. If you sustain a higher ENDURANCE point
// loss than the enemy in this one round of combat, turn to 165."
import { combatsIn } from './gamebook';

/** What the round did. */
export interface RoundOutcome {
  /** ENDURANCE you lost. */
  you: number;
  /** ENDURANCE the enemy lost. */
  enemy: number;
  /** The enemy was killed in it. */
  killed: boolean;
}

const ONE_ROUND = /\bonly (?:be able to )?(?:fight|engage in)(?: for)? one round of combat\b|\bfor one round(?: only)?\s*\./i;

/** The section's fight lasts one round only. */
export function isOneRoundFight(section: Element): boolean {
  if (combatsIn(section).length !== 1) return false;
  return Array.from(section.querySelectorAll('p')).some((p) => !p.classList.contains('choice') && ONE_ROUND.test((p.textContent ?? '').replace(/\s+/g, ' ')));
}

type Test = (o: RoundOutcome) => boolean;

/** When a choice after a one-round fight applies; undefined when it isn't about the round. */
function outcomeTest(text: string): Test | undefined {
  const t = text.replace(/\s+/g, ' ').split(/,? turn(?:ing)? to\b/i)[0];
  if (!/^\s*if\b/i.test(t)) return undefined;
  const tests: Test[] = [];
  // How your loss compares with the enemy's.
  if (/\byou (?:lose|sustain|suffer) (?:an? )?(?:more|higher|greater)\b/i.test(t)) tests.push((o) => o.you > o.enemy);
  else if (/\byou inflict\b.*\b(?:equal or (?:greater|higher)|(?:greater|higher) or equal)\b/i.test(t)) tests.push((o) => o.you <= o.enemy);
  else if (/\blose the same or fewer\b/i.test(t)) tests.push((o) => o.you <= o.enemy);
  else if (/\byour loss of ENDURANCE points is lower\b/i.test(t)) tests.push((o) => o.you < o.enemy);
  else if (/\bboth\b.*\b(?:same|identical)\b/i.test(t)) tests.push((o) => o.you === o.enemy);
  else if (/\b(?:loses|sustains|suffers) (?:an? )?(?:more|higher|greater)\b/i.test(t)) {
    const orSame = /\bor if the loss(?:es)? (?:is|are) identical\b/i.test(t);
    tests.push((o) => o.you < o.enemy || (orSame && o.you === o.enemy));
  }
  // Whether it was killed.
  if (/\bdo not kill\b/i.test(t)) return (o) => !o.killed && tests.every((f) => f(o));
  if (/\bif he is not\b/i.test(t)) return (o) => !o.killed;
  if (/\b(?:you kill|is killed)\b/i.test(t)) return (o) => o.killed || tests.some((f) => f(o));
  return tests[0];
}

/**
 * For each choice, whether it is the one the round leads to; undefined for choices that aren't about it.
 * Empty when no choice fits (nothing is ruled out then).
 */
export function roundChoices(choices: string[], o: RoundOutcome): (boolean | undefined)[] {
  const tests = choices.map(outcomeTest);
  const fits = tests.flatMap((f, i) => (f?.(o) ? [i] : []));
  if (!fits.length) return [];
  // "If you do not kill it outright, turn to 142. If you lose more ENDURANCE points than it, turn to 88": when
  // two fit, a kill comes first, and a comparison before a plain "do not kill".
  const plain = (i: number) => /\bdo not kill\b/i.test(choices[i]) && !/\blose\b/i.test(choices[i]);
  const best = fits.find((i) => !plain(i)) ?? fits[0];
  return tests.map((f, i) => (f ? i === best : undefined));
}

/** "You lost 3 ENDURANCE and the enemy 5". */
export function describeRound(o: RoundOutcome): string {
  const how = o.you > o.enemy ? 'You lost more' : o.you < o.enemy ? 'The enemy lost more' : 'You both lost the same';
  return `${how}: you ${o.you}, the enemy ${o.enemy}${o.killed ? ' (killed)' : ''}`;
}

// Fights where the first wound decides: "If you lose any ENDURANCE points during the course of the combat, turn
// immediately to 66. If you win the combat without losing any ENDURANCE points, turn to 84." (Book 3, §147)
const WOUNDED = /^\s*if you lose any ENDURANCE points\b[^.;]*\b(?:combat|fight)\b/i;
const UNHURT = /^\s*if you (?:win|kill)\b[^.;]*\bwithout losing any ENDURANCE points\b/i;

/** The section's fight ends as soon as you lose any ENDURANCE. */
export function endsWhenWounded(section: Element): boolean {
  return combatsIn(section).length > 0 && Array.from(section.querySelectorAll('.choice')).some((p) => WOUNDED.test((p.textContent ?? '').replace(/\s+/g, ' ')));
}

/**
 * For each choice, whether it applies after such a fight (`lost`: the ENDURANCE it took). Wounded, only that
 * choice is left, evading included; unhurt, choices about neither are undefined.
 */
export function woundChoices(choices: string[], lost: number): (boolean | undefined)[] {
  return choices.map((c) => {
    const t = c.replace(/\s+/g, ' ');
    if (lost > 0) return WOUNDED.test(t);
    return UNHURT.test(t) ? true : WOUNDED.test(t) ? false : undefined;
  });
}
