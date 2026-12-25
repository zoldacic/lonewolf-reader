// Fights that cost you ENDURANCE every round, whatever the blows do: "Unless you possess the Kai Discipline of
// Mindshield, you must lose 2 ENDURANCE points for every round of combat that you fight this creature."
import type { Character } from './character';
import { checkChoice, choiceCondition, type ChoiceCondition } from './choices';

export interface RoundDrain {
  /** The sentence from the book. */
  text: string;
  /** ENDURANCE lost each round. */
  loss: number;
  /** Only if this holds ("Unless you possess Mindshield"). */
  cond?: ChoiceCondition;
  /** Taken "at the beginning of every round", before the blows. */
  atStart?: boolean;
  /**
   * Only once your air runs out: a number picked before the fight (0 is ten) is the rounds you can hold your
   * breath, with `bonus` more if `bonusCond` holds.
   */
  air?: { bonus: number; bonusCond?: ChoiceCondition };
}

const PER_ROUND = String.raw`\b(?:every|each|per) round\b`;
const DRAINS = [
  new RegExp(String.raw`\b(?:you (?:will|must)|you must automatically|you will automatically|,)\s+(?:lose|deduct)\s+(?:an additional\s+)?(\d+) ENDURANCE points?\b[^.]*?${PER_ROUND}`, 'i'),
  new RegExp(String.raw`\breduce your ENDURANCE by (\d+) points?\b[^.]*?${PER_ROUND}`, 'i'),
  new RegExp(String.raw`\binflicts (\d+) ENDURANCE points? of damage to you\b[^.]*?${PER_ROUND}`, 'i'),
  new RegExp(String.raw`\bdrains you of (\d+) ENDURANCE points?\b[^.]*?${PER_ROUND}`, 'i'),
];

/** The ENDURANCE a section's fight costs you every round, if any. */
export function roundDrain(section: Element): RoundDrain | undefined {
  const text = Array.from(section.querySelectorAll('p')).filter((p) => !/\b(combat|choice)\b/.test(p.className))
    .map((p) => (p.textContent ?? '').replace(/\s+/g, ' ').trim()).join(' ');
  const sentences = text.split(/(?<=[.!?])\s+/);
  for (const s of sentences) {
    const m = DRAINS.map((re) => re.exec(s)).find(Boolean);
    // An ally's damage is the enemy's to lose.
    if (!m || /\bfrom the\b[^.]*\btotal\b/i.test(s)) continue;
    if (/\blonger than the number of rounds\b/i.test(s)) {
      const more = sentences.find((x) => /\badd (\d+) to the number\b/i.test(x));
      return { text: s, loss: Number(m[1]), air: { bonus: Number(/\badd (\d+)/i.exec(more ?? '')?.[1] ?? 0), bonusCond: more ? choiceCondition(more) : undefined } };
    }
    const cond = /\b(?:unless|if)\b/i.test(s) ? choiceCondition(s.slice(s.search(/\b(?:unless|if)\b/i))) : undefined;
    return { text: s, loss: Number(m[1]), ...(cond ? { cond } : {}), ...(/\bat the beginning of every round\b/i.test(s) ? { atStart: true } : {}) };
  }
  return undefined;
}

/** Whether it takes ENDURANCE from this character, and why (or why not). */
export function drainApplies(d: RoundDrain, c: Character): { met: boolean; label?: string } {
  const check = checkChoice(d.cond, c);
  return check ? { met: check.met, label: check.met ? check.label : check.label.replace(/^Only without .*?, and you have /, 'You have ') } : { met: true };
}

/** The rounds of air for a number picked. */
export function airRounds(d: RoundDrain, pick: number, c: Character): number {
  return (pick === 0 ? 10 : pick) + (d.air?.bonusCond && checkChoice(d.air.bonusCond, c)?.met ? d.air.bonus : 0);
}
