import { describe, expect, it } from 'vitest';
import { checkChoice, choiceCondition, hasItem, sectionConditions } from '../src/lib/choices';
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

const packed = { ...kai, weapons: ['Axe', 'Bow'], backpack: ['Rope', 'Torch'], specialItems: ['Quiver (6 Arrows)'], gold: 5 };
const check = (text: string, c = packed) => checkChoice(choiceCondition(text), c);

describe('item conditions', () => {
  it('checks the Action Chart for an item', () => {
    expect(check('If you possess a Rope, turn to 211.')).toEqual({ met: true, label: 'You have Rope' });
    expect(check('If you possess the Sommerswerd, turn to 213.')).toEqual({ met: false, label: "Requires Sommerswerd, which isn't on your Action Chart" });
    expect(check('If you have a Kalte Firesphere or a Lantern, turn to 9.')?.met).toBe(false);
    expect(check('If you possess a Bow and wish to use it, turn to 286.')?.met).toBe(true);
  });
  it('needs every item joined by "and", and none for "do not have"', () => {
    expect(check('If you possess a Torch and a Tinderbox in your Backpack, turn to 29.'))
      .toEqual({ met: false, label: "Requires Torch and Tinderbox, and Tinderbox isn't on your Action Chart" });
    expect(check('If you possess a Bow and Arrows and wish to use them, turn to 176.')?.met).toBe(true);
    expect(check('If you do not have a Bow, turn to 343.')).toEqual({ met: false, label: 'Only without Bow, and you have Bow' });
    expect(check('If you have no Arrows, turn to 268.')?.met).toBe(false);
  });
  it('leaves tangled or unrelated conditions alone', () => {
    expect(choiceCondition('If you have a Lantern, a Torch and Tinderbox, or a Kalte Firesphere, turn to 283.')).toBeUndefined();
    expect(choiceCondition('If you have no Arrows, or if you choose to defend yourself with a hand weapon, turn to 268.')).toBeUndefined();
    expect(choiceCondition('If you have attained the Kai rank of Grand Crown or higher, turn to 246.')).toBeUndefined();
    // No items on the chart at all: the reader isn't tracking them.
    expect(check('If you possess a Rope, turn to 211.', kai)).toBeUndefined();
  });
  it('reads a lower-case thing that is the whole condition (Book 2, §39)', () => {
    const ticket = { ...kai, specialItems: ['Seal of Hammerdal', 'Ticket'] };
    const none = { ...kai, specialItems: ['Seal of Hammerdal'] };
    const have = 'If you have a ticket for the journey to Port Bax, turn to 346.';
    const not = 'If you do not have a ticket, turn to 156.';
    expect(choiceCondition(have)).toEqual({ kind: 'item', names: ['Ticket'], all: false, negated: false });
    expect(checkChoice(choiceCondition(have), ticket)).toEqual({ met: true, label: 'You have Ticket' });
    expect(checkChoice(choiceCondition(not), ticket)?.met).toBe(false);
    expect(checkChoice(choiceCondition(have), none)?.met).toBe(false);
    expect(checkChoice(choiceCondition(not), none)?.met).toBe(true);
    expect(checkChoice(choiceCondition('If you do not have a pass, you will be refused entry to the harbour. Turn to 2.'), { ...kai, specialItems: ['Red Pass'] })?.met).toBe(false);
    // A kind of thing, or more than the thing itself.
    expect(choiceCondition('If you have a sword, turn to 12.')).toBeUndefined();
    expect(choiceCondition('If you possess a musical instrument, turn to 12.')).toBeUndefined();
    expect(choiceCondition('If you wish to tell them that you do not have a pass, turn to 12.')).toBeUndefined();
  });
  it('needs the thing a choice has you show, hand over or use (Book 2, §232)', () => {
    const seal = { ...kai, specialItems: ['Seal of Hammerdal'] };
    const none = { ...kai, specialItems: ['Ticket'] };
    const show = 'If you want to show him the Seal of Hammerdal (if you still have it), turn to 223.';
    expect(choiceCondition(show)).toEqual({ kind: 'item', names: ['Seal of Hammerdal'], all: false, negated: false });
    expect(checkChoice(choiceCondition(show), seal)?.met).toBe(true);
    expect(checkChoice(choiceCondition(show), none)).toEqual({ met: false, label: "Requires Seal of Hammerdal, which isn't on your Action Chart" });
    expect(checkChoice(choiceCondition('If you wish to show him the Seal, turn to 15.'), seal)?.met).toBe(true);
    expect(choiceCondition('If you wish to give the elder the Iron Skull, turn to 264.')).toMatchObject({ names: ['Iron Skull'] });
    expect(choiceCondition('If you wish to use your Crystal Explosive to destroy the giant ironclad, turn to 69.')).toMatchObject({ names: ['Crystal Explosive'] });
    // Not things you carry.
    expect(choiceCondition('If you wish to offer the Knight Bachelor a bribe in the hope that he will allow you to go on your way, turn to 2.')).toBeUndefined();
    expect(choiceCondition('If you wish to use your Kai skills to try to hide from the approaching Vazhag, turn to 82.')).toBeUndefined();
    expect(choiceCondition('If you do not have the Seal or do not wish to show it, turn to 189.')).toBeUndefined();
  });
  it('needs the thing "if you possess it", whatever the choice says first (Book 2, §62)', () => {
    const t = 'If you do not have the documents he requires or do not wish to show them to him, you will have to risk showing him the Seal of Hammerdal if you possess it. Turn to 263.';
    expect(choiceCondition(t)).toEqual({ kind: 'item', names: ['Seal of Hammerdal'], all: false, negated: false });
    expect(checkChoice(choiceCondition(t), { ...kai, specialItems: ['Ticket'] })?.met).toBe(false);
    expect(checkChoice(choiceCondition(t), { ...kai, specialItems: ['Seal of Hammerdal'] })?.met).toBe(true);
  });
  it('"If you have collected the necessary documents" needs them (Book 2, §62)', () => {
    const t = 'If you have collected the necessary documents on your quest, turn to 126.';
    expect(choiceCondition(t)).toEqual({ kind: 'item', names: ['Documents'], all: false, negated: false });
    expect(checkChoice(choiceCondition(t), { ...kai, specialItems: ['Documents'] })?.met).toBe(true);
    expect(checkChoice(choiceCondition(t), { ...kai, specialItems: ['Ticket'] })?.met).toBe(false);
  });
  it('matches item names loosely', () => {
    expect(hasItem(['Gaoler’s Keys'], "Gaoler's Key")).toBe(true);
    expect(hasItem(['2 Potions of Laumspur'], 'Potion of Laumspur')).toBe(true);
    expect(hasItem(['Map of Sommerlund'], 'Map of Varetta')).toBe(false);
  });
});

describe('gold conditions', () => {
  it('reads how many Gold Crowns a choice needs', () => {
    expect(check('If you want a room for the night, pay the innkeeper 2 Gold Crowns and turn to 56.')).toEqual({ met: true, label: 'You have 5 Gold Crowns' });
    expect(check('If you have 10 Gold Crowns and wish to pay him, turn to 262.')).toEqual({ met: false, label: 'Requires at least 10 Gold Crowns, and you have 5' });
    expect(check('If you decide to offer them a bribe, turn to 57.', { ...packed, gold: 0 })).toBeUndefined();
    expect(checkChoice({ kind: 'gold', min: 1 }, { ...packed, gold: 0 })).toEqual({ met: false, label: 'Requires at least one Gold Crown' });
    expect(check('If you wish to board the barge, pay the captain 40 Lune (or 10 Gold Crowns) and turn to 266.')?.met).toBe(false);
    expect(check('If you give them three Gold Crowns (twelve Lune) or more, turn to 28.')?.met).toBe(true);
    expect(check('If you wish to give her a Gold Crown, make the adjustment to your Action Chart and turn to 397.')?.met).toBe(true);
  });
  it('handles "or less", "no Gold Crowns" and "sufficient"', () => {
    expect(check('If you now possess 2 Gold Crowns or less, turn to 214.')).toEqual({ met: false, label: 'Only with 2 Gold Crowns or less, and you have 5 Gold Crowns' });
    expect(check('If you have no Gold Crowns, turn to 65.')?.met).toBe(false);
    const [, notEnough] = sectionConditions(['If you wish to pay the sergeant 10 Gold Crowns, turn to 332.', 'If you do not have sufficient Gold Crowns, turn to 338.']);
    expect(checkChoice(notEnough, packed)?.met).toBe(true);
    expect(choiceCondition('If you give them less than three Gold Crowns, turn to 235.')).toBeUndefined();
    expect(choiceCondition('If you wish to bribe them with Gold Crowns, turn to 319.')).toBeUndefined();
  });
});

describe('leaving a gambling table', () => {
  it('lost everything, or something left to take away', () => {
    expect(choiceCondition('If you have lost all your Gold Crowns, turn to 169.')).toEqual({ kind: 'gold', max: 0 });
    expect(choiceCondition('If you have winnings to collect, or if you wish to withdraw with what money you have left, leave the building and turn to 186.')).toEqual({ kind: 'gold', min: 1 });
  });
});

describe('no money', () => {
  it('is no Gold Crowns', () => {
    expect(choiceCondition('If you have no money, turn to 205.')).toEqual({ kind: 'gold', max: 0 });
  });
});

describe('having it but declining', () => {
  it('needs the item even when the choice declines to use it', () => {
    expect(choiceCondition('If you possess a Magic Spear but do not wish to give it to Rhygar, turn to 102.')).toEqual({ kind: 'item', names: ['Magic Spear'], all: false, negated: false });
    expect(choiceCondition('If you wish to give him your Magic Spear so that he can defend the tunnel entrance, or if you do not possess a Magic Spear, turn to 118.')).toBeUndefined();
  });
});

describe('ever been given', () => {
  it('counts an item had at any point, even if it is gone now', () => {
    const c = choiceCondition('If you have ever been given a Crystal Star Pendant, turn immediately to 113.');
    expect(c).toEqual({ kind: 'item', names: ['Crystal Star Pendant'], all: false, negated: false, ever: true });
    const now = { ...newCharacter('kai', 15, 25), specialItems: ['Crystal Star Pendant'] };
    expect(checkChoice(c, now)?.met).toBe(true);
    const gone = newCharacter('kai', 15, 25);
    expect(checkChoice(c, gone, ['Crystal Star Pendant'])).toEqual({ met: true, label: 'You were given Crystal Star Pendant earlier' });
    expect(checkChoice(c, gone, ['Rope'])?.met).toBe(false);
  });
});

describe('Baknar oil choices', () => {
  it('checks the note on the chart', () => {
    const c = choiceCondition('If you have coated yourself with Baknar oil, turn to 209.');
    const oiled = { ...newCharacter('kai', 15, 25), notes: 'Applied Baknar oil (this adventure)' };
    expect(checkChoice(c, oiled)?.met).toBe(true);
    expect(checkChoice(c, { ...newCharacter('kai', 15, 25), backpack: ['Rope'] })?.met).toBe(false);
    expect(checkChoice(choiceCondition('If you have not applied Baknar oil to your skin, you can avoid the Kalkoth by turning to 284.'), oiled)?.met).toBe(false);
  });
});

describe('this oil', () => {
  it('refers back to the item named in the choice before', () => {
    expect(sectionConditions(['If you have coated yourself with Baknar oil, turn to 209.', 'If you have not applied this oil to your skin, turn to 339.'])[1])
      .toEqual({ kind: 'item', names: ['Baknar oil'], all: false, negated: true });
  });
});
