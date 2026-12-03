import { describe, expect, it } from 'vitest';
import { checkChoice, choiceCondition, sectionConditions } from '../src/lib/choices';
import { newCharacter } from '../src/lib/character';

const kai = { ...newCharacter('kai', 15, 25), disciplines: ['Sixth Sense', 'Healing', 'Mindblast', 'Hunting', 'Camouflage'] };

describe('choice conditions', () => {
  it('finds a required discipline', () => {
    expect(choiceCondition('If you wish to use your Kai Discipline of Tracking, turn to 67.')).toEqual({ names: ['Tracking'], all: false, negated: false });
    expect(checkChoice(choiceCondition('If you have the Kai Discipline of Tracking, turn to 67.'), kai))
      .toEqual({ met: false, label: "Requires Tracking, which you don't have" });
    expect(checkChoice(choiceCondition('If you possess and wish to use the Kai Discipline of Sixth Sense, turn to 178.'), kai))
      .toEqual({ met: true, label: 'You have Sixth Sense' });
  });

  it('handles "not", "neither" and "and"', () => {
    expect(checkChoice(choiceCondition('If you do not have the Kai Discipline of Sixth Sense, turn to 3.'), kai)?.met).toBe(false);
    expect(checkChoice(choiceCondition('If you have neither Tracking nor Animal Kinship, turn to 9.'), kai))
      .toEqual({ met: true, label: "You don't have Tracking or Animal Kinship" });
    const both = choiceCondition('If you possess Grand Pathsmanship and Telegnosis, turn to 288.');
    expect(both).toMatchObject({ names: ['Grand Pathsmanship', 'Telegnosis'], all: true });
  });

  it('resolves "this Discipline" and "neither of these" from earlier choices', () => {
    const c = sectionConditions([
      'If you possess Grand Mastery of Assimilance, turn to 154.',
      'If you possess Animal Mastery and wish to use it, turn to 207.',
      'If you have neither of these Grand Master Disciplines, turn to 36.',
    ]);
    expect(c[2]).toEqual({ names: ['Assimilance', 'Animal Mastery'], all: false, negated: true });
    expect(sectionConditions(['If you possess Grand Pathsmanship, turn to 97.', 'If you do not possess mastery of this Discipline, turn to 245.'])[1])
      .toEqual({ names: ['Grand Pathsmanship'], all: false, negated: true });
  });

  it('leaves open choices alone', () => {
    expect(choiceCondition('If you wish to search the room, turn to 12.')).toBeUndefined();
    expect(choiceCondition('If you do not possess this healing herb, turn to 225.')).toBeUndefined();
    expect(choiceCondition('If you possess neither of these Grand Master Disciplines or choose not to use them, turn to 81.')).toBeUndefined();
    expect(checkChoice(choiceCondition('If you have the Kai Discipline of Tracking, turn to 67.'), undefined)).toBeUndefined();
  });
});
