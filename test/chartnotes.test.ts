import { describe, expect, it } from 'vitest';
import { OFFER, shopEffects, FULL_ENDURANCE, needsBackpack, listedEffects, listOffers, acceptsFee, acceptsOffer, declinesFee, offersBribe, feeIn, goldOfferIn, applyEffect, arrivalEffects, feedsYou, chartEffects, choiceEffects, describe as describeEffect, enduranceDeltaIn, huntingDiscipline, isApplied, offeredItems } from '../src/lib/chartnotes';
import { newCharacter } from '../src/lib/character';

const section = (...paras: string[]) => {
  const div = document.createElement('div');
  div.innerHTML = paras.map((p) => `<p>${p}</p>`).join('');
  return div;
};
const effects = (...paras: string[]) => chartEffects(section(...paras)).flatMap((p) => p.effects);

describe('Action Chart changes in the text', () => {
  it('adds items the text says to record', () => {
    expect(effects('(Record this Platinum Amulet, which you wear around your neck, as a Special Item on your Action Chart.)'))
      .toEqual([{ kind: 'add', item: 'Platinum Amulet', slot: 'specialItems', optional: false }]);
    expect(effects('You place the Scroll in your pocket. (Mark this as a Special Item on your Action Chart.)'))
      .toEqual([{ kind: 'add', item: 'Scroll', slot: 'specialItems', optional: false }]);
  });
  it('offers a Meal named in the sentence before "mark this"', () => {
    expect(effects('Most of the cupboards and drawers are empty. Whoever lived here took nearly everything they owned with them, but you do manage to scrape together enough fruit in the cellar for one Meal. You may mark this on your Action Chart.'))
      .toEqual([{ kind: 'add', item: 'Meal', slot: 'meals', optional: true }]);
    expect(effects('You find enough food for two Meals. Mark them on your Action Chart.'))
      .toEqual([{ kind: 'add', item: 'Meal', slot: 'meals', optional: false }, { kind: 'add', item: 'Meal', slot: 'meals', optional: false }]);
    expect(effects('You must now eat one Meal. Mark this on your Action Chart.')).toEqual([{ kind: 'meal', count: 1, loss: 3, hunting: true, optional: true }]);
  });
  it('adds a thing named in lower case just before "(mark this…)" (Book 2, §10)', () => {
    expect(effects('You pocket the ticket (mark this as a Special Item on your Action Chart) and the man takes you to a coach that is waiting near the east gate of the seaport.'))
      .toEqual([{ kind: 'add', item: 'Ticket', slot: 'specialItems', optional: false }]);
    expect(effects('You slip the Sash into your belt (mark this on your Action Chart as a Special Item).'))
      .not.toContainEqual(expect.objectContaining({ item: 'Belt' }));
  });
  it('adds the thing the paragraph is about, not a place, past a footnote mark (Book 2, §103)', () => {
    expect(effects('Laumspur is a delicious herb, much sought after in the Lastlands for its healing properties. You have picked enough for one Meal. Eating this meal will restore 3 ENDURANCE points to your total.<sup><a href="#sect103-1-foot">4</a></sup> (Remember to add this to your Action Chart if you possess a Backpack. Otherwise you must consume it now or abandon it.) You wrap the herb up, and return to the coach with the other passengers.'))
      .toEqual([{ kind: 'add', item: 'Laumspur', slot: 'backpack', optional: true }]);
  });
  it('offers items the reader may take', () => {
    expect(effects('If you wish to take this Silver Rod, mark it on your Action Chart as a Special Item which you carry tucked through your belt.'))
      .toEqual([{ kind: 'add', item: 'Silver Rod', slot: 'specialItems', optional: true }]);
    expect(effects('At one of the exits you discover a Quarterstaff propped against the wall. (If you wish to take this, remember to mark it on your Action Chart.)'))
      .toEqual([{ kind: 'add', item: 'Quarterstaff', slot: 'weapons', optional: true }]);
    expect(effects('If you wish to take either a Pick or a Shovel, do so and mark it on your Action Chart as a Backpack Item.')).toEqual([]);
  });
  it('removes items and handles gold', () => {
    expect(effects('Then, Lord Axim removes the Seal of Hammerdal from your finger. (Remember to erase the Seal of Hammerdal from your Action Chart.)'))
      .toEqual([{ kind: 'remove', item: 'Seal of Hammerdal', optional: false }]);
    expect(effects('You may still keep the Blue Stone Triangle—you need not erase it from your Action Chart.')).toEqual([]);
    expect(effects('You hand over 7 Gold Crowns (erase these from your Action Chart) to a young ticket seller.'))
      .toEqual([{ kind: 'gold', delta: -7, optional: false }]);
    expect(effects('Inside the box you find 15 Gold Crowns and a Silver Key. If you wish to keep the key, remember to mark it on your Action Chart.'))
      .toEqual([{ kind: 'gold', delta: 15, optional: false }, { kind: 'add', item: 'Silver Key', slot: 'backpack', optional: true }]);
    expect(effects('A quick search reveals 6 Gold Crowns, 2 Spears, and a Dagger.')).toEqual([{ kind: 'gold', delta: 6, optional: true }]);
    expect(effects('You open it to discover 3 Gold Crowns. Pocketing these coins, you leave the lair.')).toEqual([{ kind: 'gold', delta: 3, optional: true }]);
    expect(effects('The search reveals a Mace and 3 Gold Crowns.', 'You take the Mace and Crowns and return to the square.'))
      .toEqual([{ kind: 'gold', delta: 3, optional: true }]);
    expect(effects('You find 12 Gold Crowns in the robber’s purse and another 4 Gold Crowns in a wooden box under the counter.'))
      .toEqual([{ kind: 'gold', delta: 16, optional: false }]);
    expect(effects('You discover 8 Gold Crowns and a Brass Whistle. You may take these if you wish.')).toEqual([{ kind: 'gold', delta: 8, optional: true }]);
    expect(effects('You take a Gold Crown from your money pouch and flick it in the air.')).toEqual([]);
    expect(effects('After a few moments he offers you 15 Gold Crowns.')).toEqual([{ kind: 'gold', delta: 15, optional: true }]);
    expect(effects('‘The fare to Port Bax is 20 Gold Crowns,’ says the coachman.')).toEqual([]);
    expect(effects('If your total is higher than the other players, you win 6 Gold Crowns.')).toEqual([]);
  });
  it('applies changes to a character', () => {
    let c = { ...newCharacter('kai', 15, 25), gold: 45, backpack: ['Rope'] };
    for (const e of arrivalEffects(section('You find 15 Gold Crowns.', '(Record this Tome of Darkness on your Action Chart as a Special Item.)', '(Erase the Rope from your Action Chart.)'))) c = applyEffect(c, e);
    expect(c.gold).toBe(50);
    expect(c.specialItems).toEqual(['Tome of Darkness']);
    expect(c.backpack).toEqual([]);
    expect(isApplied(c, { kind: 'add', item: 'Tome of Darkness', slot: 'specialItems', optional: true })).toBe(true);
    // Adding again doesn't duplicate.
    expect(applyEffect(c, { kind: 'add', item: 'Tome of Darkness', slot: 'specialItems', optional: false }).specialItems).toHaveLength(1);
  });
});

describe('items a paragraph offers', () => {
  it('offers a weapon with a describing word, but not other things', () => {
    const p = document.createElement('p');
    p.textContent = 'As you prepare to continue your journey to Durenor, one of the men offers you a fine Sword as a token of his thanks. If you wish to accept this gift, remember to mark it on your Action Chart.';
    expect(offeredItems(p)).toEqual([{ kind: 'add', item: 'Sword', slot: 'weapons', optional: true }]);
    p.textContent = 'You discover a curious Triangle of Blue Stone. Mark it on your Action Chart.';
    expect(offeredItems(p)).toEqual([]);
  });
  it('offers things named with "the" that you may take', () => {
    const p = document.createElement('p');
    p.textContent = 'What you grabbed was a leather strap with a small pouch and a sheathed Dagger halfway along it. You break open the clasp to find it contains 20 Gold Crowns. You may take both the Dagger and the Crowns if you are able to.';
    expect(offeredItems(p)).toEqual([{ kind: 'add', item: 'Dagger', slot: 'weapons', optional: true }]);
    p.textContent = 'You may keep the Gold and take either the Dagger or a Spear.';
    expect(offeredItems(p).map((e) => e.kind === 'add' && e.item)).toEqual(['Spear', 'Dagger']);
  });
  it('offers "this weapon" named just before', () => {
    const p = document.createElement('p');
    p.textContent = 'The Prince’s Sword lies at your feet. You may pick up and use this weapon if you wish. The Gourgaz is about to strike at you—you must fight him to the death.';
    expect(offeredItems(p)).toEqual([{ kind: 'add', item: 'Prince’s Sword', slot: 'weapons', optional: true }]);
    p.textContent = 'In the last hut that you search, you discover a Giak Spear—proof of your suspicions. You may keep this Weapon if you wish.';
    expect(offeredItems(p)).toEqual([{ kind: 'add', item: 'Giak Spear', slot: 'weapons', optional: true }]);
  });
  it('counts plurals as separate entries', () => {
    const p = document.createElement('p');
    p.textContent = 'Just inside the tunnel entrance, you find a broken crate containing five Torches and a Tinderbox. You may take them if you wish.';
    expect(offeredItems(p)).toEqual([
      { kind: 'add', item: 'Torch', slot: 'backpack', optional: true, count: 5 },
      { kind: 'add', item: 'Tinderbox', slot: 'backpack', optional: true },
    ]);
    p.textContent = 'You discover 3 Gold Crowns, 3 Daggers, and 2 Potions of Laumspur. Take what you wish.';
    expect(offeredItems(p).map((e) => e.kind === 'add' && [e.item, e.count])).toEqual([['Dagger', 3], ['Potion of Laumspur', 2]]);
    const c = applyEffect(newCharacter('kai', 15, 25), offeredItems(p)[0]);
    expect(c.weapons).toEqual(['Dagger', 'Dagger', 'Dagger']);
    p.textContent = 'They had been armed with a crossbow and three Swords. The Swords are untouched and you may keep one if you wish.';
    expect(offeredItems(p)).toEqual([{ kind: 'add', item: 'Sword', slot: 'weapons', optional: true }]);
  });
  const offered = (t: string) => offeredItems(section(t).querySelector('p')!).map((e) => e.kind === 'add' && `${e.item}:${e.slot}`);
  it('finds the things named, not people or descriptions', () => {
    expect(offered('Next to the chest are a Short Sword and a Tinderbox. You may take them and a Torch if you wish but make sure that you mark them on your Action Chart.'))
      .toEqual(['Short Sword:weapons', 'Tinderbox:backpack', 'Torch:backpack']);
    expect(offered('You are also visited by a Durenese herbwarden called Madin Rendalim. Adjust your Action Chart.')).toEqual([]);
    expect(offered('You lose one of your weapons. If this is a Bow, erase it from your Action Chart.')).toEqual([]);
  });
});

describe('things you put in your Backpack', () => {
  it('adds them', () => {
    expect(effects('Kneeling down, you pick a handful of Laumspur and place it in your Backpack. You may eat this herb to regain lost ENDURANCE points.'))
      .toEqual([{ kind: 'add', item: 'Laumspur', slot: 'backpack', optional: false }]);
    const two = effects('Kneeling down, you pick a handful of Laumspur and place it in your Backpack. Each Meal of Laumspur will restore 3 ENDURANCE points, and you have gathered enough for two such Meals.');
    expect(two).toEqual([{ kind: 'add', item: 'Laumspur', slot: 'backpack', optional: false, count: 2 }]);
    expect(applyEffect(newCharacter('kai', 15, 25), two[0]).backpack).toEqual(['Laumspur', 'Laumspur']);
    expect(effects('You quickly grab it with the edge of your cloak and slip this Vordak Gem into your Backpack.'))
      .toEqual([{ kind: 'add', item: 'Vordak Gem', slot: 'backpack', optional: false }]);
    expect(effects('You pick enough fruit for 2 Meals and store it in your Backpack.')).toHaveLength(2);
    expect(effects('You may either swallow the Laumspur now or place it in your Backpack for future use.'))
      .toEqual([{ kind: 'add', item: 'Laumspur', slot: 'backpack', optional: true }]);
    expect(effects('You may drink the Water now or place the glass jar in your Backpack for future use. (Remember to mark the Taunor Water on your Action Chart as a Backpack Item.)'))
      .toHaveLength(1);
    expect(effects('These must be stored in your Backpack.')).toEqual([]);
  });
});

describe('telling items apart', () => {
  it('treats Laumspur and a Potion of Laumspur as different items', () => {
    const c = { ...newCharacter('kai', 15, 25), backpack: ['Potion of Laumspur'], specialItems: ['Tome of Darkness'] };
    const laumspur = { kind: 'add', item: 'Laumspur', slot: 'backpack', optional: false } as const;
    expect(isApplied(c, laumspur)).toBe(false);
    expect(applyEffect(c, laumspur).backpack).toEqual(['Potion of Laumspur', 'Laumspur']);
    // A short form of an item already carried is that item.
    expect(isApplied(c, { kind: 'add', item: 'Tome', slot: 'backpack', optional: false })).toBe(true);
    const both = { ...c, backpack: ['Potion of Laumspur', 'Laumspur'] };
    expect(applyEffect(both, { kind: 'remove', item: 'Laumspur', optional: false }).backpack).toEqual(['Potion of Laumspur']);
  });
});

describe('ENDURANCE changes in the text', () => {
  const kai = (disciplines: string[] = [], endurance = 20) => ({ ...newCharacter('kai', 15, 25), endurance, disciplines });
  it('applies plain losses and gains on arrival', () => {
    expect(effects('An arrow grazes your shoulder: lose 2 ENDURANCE points.')).toEqual([{ kind: 'endurance', delta: -2, optional: false }]);
    expect(effects('Restore 3 ENDURANCE points.')).toEqual([{ kind: 'endurance', delta: 3, optional: false }]);
    expect(effects('You sleep soundly (you may restore 3 ENDURANCE points).')).toEqual([{ kind: 'endurance', delta: 3, optional: false }]);
    const c = arrivalEffects(section('Lose 4 ENDURANCE points.'), kai()).reduce(applyEffect, kai([], 3));
    expect(c.endurance).toBe(0);
    expect(arrivalEffects(section('Restore all lost ENDURANCE points to your original score.')).reduce(applyEffect, kai([], 3)).endurance).toBe(25);
  });
  it('ignores combat, enemies, item descriptions and choices', () => {
    expect(effects('You lose 2 ENDURANCE points for every round of combat.')).toEqual([]);
    expect(effects('Each Meal of Laumspur will restore 3 ENDURANCE points.')).toEqual([]);
    expect(effects('There is enough Kourshah in the bottle to restore a further 4 ENDURANCE points.')).toEqual([]);
    expect(effects('If you lose any ENDURANCE points, turn to 12.')).toEqual([]);
    expect(effects('Lose 2 ENDURANCE points and turn to 140.')).toEqual([]);
  });
  it('judges discipline and item conditions', () => {
    const s = section('Unless you possess the Magnakai Discipline of Nexus, you lose 5 ENDURANCE points.');
    expect(arrivalEffects(s, kai())).toHaveLength(1);
    expect(arrivalEffects(s, { ...kai(), series: 'magnakai', disciplines: ['Nexus'] })).toHaveLength(0);
    const alt = effects('Lose 5 ENDURANCE points.', 'If you possess either a Psychic Ring or a Grey Crystal Ring, lose only 3 ENDURANCE points.');
    const ring = { ...kai(), specialItems: ['Psychic Ring'] };
    const apply = (c: ReturnType<typeof kai>) => arrivalEffects(section('Lose 5 ENDURANCE points.', 'If you possess either a Psychic Ring or a Grey Crystal Ring, lose only 3 ENDURANCE points.'), c).reduce(applyEffect, c).endurance;
    expect(alt).toHaveLength(2);
    expect(apply(ring)).toBe(17);
    expect(apply({ ...kai(), backpack: ['Rope'] })).toBe(15);
  });
  it('leaves outcomes it cannot judge to the reader', () => {
    expect(effects('If the number you have chosen is even (0, 2, 4, 6, 8), deduct 10 ENDURANCE points. If it is odd (1, 3, 5, 7, 9), deduct 6 ENDURANCE points.')
      .every((e) => e.optional)).toBe(true);
    expect(effects('If the number picked is 7–9, you are wounded. Lose 3 ENDURANCE points and run.')).toEqual([{ kind: 'endurance', delta: -3, optional: true }]);
    // Baknar oil is judged now: it's a note on the chart.
    expect(effects('Unless you have rubbed Baknar oil into your skin, you lose 2 ENDURANCE points.')).toEqual([{ kind: 'endurance', delta: -2, optional: false, cond: { kind: 'item', names: ['Baknar oil'], all: false, negated: true } }]);
  });
  it('asks for a Meal, which Hunting may stand in for', () => {
    expect(effects('You must now eat a Meal or lose 3 ENDURANCE points.')).toEqual([{ kind: 'meal', count: 1, loss: 3, hunting: true, optional: true }]);
    expect(effects('You must now eat a Meal or lose 3 ENDURANCE points (you cannot use Grand Huntmastery in this instance, for there is no food here).'))
      .toEqual([{ kind: 'meal', count: 1, loss: 3, hunting: false, optional: true }]);
    expect(arrivalEffects(section('You must now eat a Meal or lose 3 ENDURANCE points.'))).toEqual([]);
    expect(applyEffect({ ...kai(), meals: 2 }, { kind: 'meal', count: 1, loss: 3, hunting: true, optional: true }).meals).toBe(1);
    expect(applyEffect(kai(), { kind: 'meal', count: 1, loss: 3, hunting: true, optional: true }).endurance).toBe(17);
    expect(huntingDiscipline(kai(['Hunting']))).toBe('Hunting');
    expect(huntingDiscipline(kai(['Healing']))).toBeUndefined();
  });
  it('asks for a Meal the text says you must eat, losing 3 ENDURANCE without one', () => {
    const meal = { kind: 'meal', count: 1, loss: 3, hunting: true, optional: true };
    expect(effects('You are hungry and must eat a Meal during your ride.')).toEqual([meal]);
    expect(effects('You are hungry and must now eat a Meal here.')).toEqual([meal]);
    expect(effects('Unless you eat a Meal now you must lose 3 ENDURANCE points.')).toEqual([meal]);
    expect(effects('Unless you have food in your Backpack, the poor meal leaves you hungry and you lose 2 ENDURANCE points.'))
      .toEqual([{ kind: 'meal', count: 1, loss: 2, hunting: false, optional: true }]);
    expect(effects('You must eat a Meal here which will cost you 1 Gold Crown unless you have a Meal in your Backpack.')).not.toContainEqual(meal);
    expect(effects('If you decide to eat a Meal from your Backpack, turn to 38.')).toEqual([]);
  });
});

describe('what choices cost', () => {
  it('reads gold offered for something of yours, and the choice that accepts it (Book 2, §289)', () => {
    expect(goldOfferIn('As you turn to leave, she offers you 40 Gold Crowns.')).toBe(40);
    expect(goldOfferIn('A cloaked man offers to row you across the lake for a fee of 2 Gold Crowns.')).toBeUndefined();
    expect(acceptsOffer('If you wish to accept her offer, turn to 165.')).toBe(true);
    expect(acceptsOffer('If you wish to leave the shop, turn to 186.')).toBe(false);
  });

  it('charges a room that "costs" Crowns to the choice that pays for it (Book 2, §168)', () => {
    const fee = feeIn('There is only one inn at the village, a tavern known as the Forlorn Hope. Its state of disrepair is typical of all the other hovels in this poor sea village. A room for the night costs 1 Gold Crown.');
    expect(fee).toBe(1);
    expect(acceptsFee('If you can pay for the room, turn to 314.')).toBe(true);
    expect(choiceEffects('If you can pay for the room, turn to 314.', fee)).toEqual([{ kind: 'gold', delta: -1, optional: false }]);
    expect(choiceEffects('If you cannot, turn to 25.', fee)).toEqual([]);
    expect(declinesFee('If you cannot, turn to 25.')).toBe(true);
    expect(declinesFee('If you do not have enough money for the fare, turn to 238.')).toBe(true);
    // Open to anyone who'd rather not.
    expect(declinesFee('If you cannot afford the charge, or if you choose not to pay it, turn instead to 234.')).toBe(false);
    expect(declinesFee('If you wish to leave, turn to 2.')).toBe(false);
  });

  it('puts the price on a thing you may buy (Book 2, §55)', () => {
    const [buy] = effects('He bids you good evening and offers you the Broadsword. ‘ ’Tis a fine blade, wrought of Durenese steel. It can be yours for only 12 Gold Crowns.’',
      'If you wish to purchase this Broadsword, mark it on your Action Chart.');
    expect(buy).toEqual({ kind: 'add', item: 'Broadsword', slot: 'weapons', optional: true, price: 12 });
    expect(describeEffect(buy)).toBe('+ Broadsword (Weapon) · −12 Gold Crowns');
    const c = { ...newCharacter('kai', 15, 25), gold: 20, weapons: ['Axe'] };
    expect(applyEffect(c, buy)).toMatchObject({ gold: 8, weapons: ['Axe', 'Broadsword'] });
    // Paid by the text itself: not charged twice.
    expect(effects('You pay the merchant 5 Gold Crowns for the Rope, which costs 5 Gold Crowns. You buy the Rope (mark it on your Action Chart).').some((e) => e.kind === 'add' && e.price)).toBe(false);
  });

  it('charges the price when you need the Crowns to buy something (Book 2, §136)', () => {
    expect(choiceEffects('If you have 20 Gold Crowns and wish to purchase a ticket, turn to 10.', 20)).toEqual([{ kind: 'gold', delta: -20, optional: false }]);
    expect(choiceEffects('If you do not have enough money for the fare, turn to 238.', 20)).toEqual([]);
    // Book 21, §183 takes the Crowns itself.
    expect(choiceEffects('If you possess 3 Gold Crowns and wish to stay here for the night, turn to 183.')).toEqual([]);
  });

  it('charges the fee named in the story to a choice that accepts it (Book 1, §46)', () => {
    const fee = feeIn('A cloaked man approaches you and offers to row you and your horse across the lake for a fee of 2 Gold Crowns.');
    expect(fee).toBe(2);
    expect(choiceEffects('If you accept the offer, turn to 246.', fee)).toEqual([{ kind: 'gold', delta: -2, optional: false }]);
    expect(choiceEffects('If you refuse and try to ride around the lake, turn to 90.', fee)).toEqual([]);
    expect(choiceEffects('If you wish to pay the fee, turn to 140.', feeIn('The charge is 2 Gold Crowns.'))).toEqual([{ kind: 'gold', delta: -2, optional: false }]);
    expect(choiceEffects('If you cannot afford the charge, or if you choose not to pay it, turn instead to 234.', 2)).toEqual([]);
    expect(choiceEffects('If you wish to accept the old woman’s offer, turn to 69.', feeIn('She will tell you the secrets of your future in return for 1 Gold Crown.'))).toEqual([{ kind: 'gold', delta: -1, optional: false }]);
    expect(acceptsFee('If you have the Kai Discipline of Sixth Sense, turn to 296.')).toBe(false);
    expect(feeIn('You find 2 Gold Crowns in his pocket.')).toBeUndefined();
    // Book 2, §217.
    const tip = feeIn('‘The coach station. A coach leaves for Port Bax this afternoon. For a Gold Crown I’ll tell you how to get there.’');
    expect(tip).toBe(1);
    expect(choiceEffects('If you wish to pay him, remember to mark it on your Action Chart and turn to 199.', tip)).toEqual([{ kind: 'gold', delta: -1, optional: false }]);
    expect(choiceEffects('If you wish to leave the inn now, turn to 143.', tip)).toEqual([]);
    // Book 2, §195.
    const toll = feeIn('The Szall demands one Gold Crown from each passenger before the coach will be allowed to pass.');
    expect(toll).toBe(1);
    expect(choiceEffects('If you have enough gold to pay the toll, do so and continue on your journey by turning to 249.', toll)).toEqual([{ kind: 'gold', delta: -1, optional: false }]);
    expect(choiceEffects('If you have no money, turn to 50.', toll)).toEqual([]);
  });

  it('reads payments, ENDURANCE and Meals', () => {
    expect(choiceEffects('If you want a room for the night, pay the innkeeper 2 Gold Crowns and turn to 56.')).toEqual([{ kind: 'gold', delta: -2, optional: false }]);
    expect(choiceEffects('If you wish to board the barge, pay the captain 40 Lune (or 10 Gold Crowns) and turn to 266.')).toEqual([{ kind: 'gold', delta: -10, optional: false }]);
    expect(choiceEffects('Lose 2 ENDURANCE points and turn to 213.')).toEqual([{ kind: 'endurance', delta: -2, optional: false }]);
    expect(choiceEffects('Restore your ENDURANCE score to its original level and turn to 90.')).toEqual([{ kind: 'endurance', delta: 999, optional: false }]);
    expect(choiceEffects('If you prefer to eat a Meal from your Backpack, turn to 231.')).toEqual([{ kind: 'add', item: 'Meal', slot: 'meals', optional: false, count: -1 }]);
  });
  it('costs nothing to decline or to bargain', () => {
    expect(choiceEffects('If you do not have sufficient Gold Crowns, or if you choose not to pay the bribe, turn instead to 9.')).toEqual([]);
    expect(choiceEffects('If you give them less than three Gold Crowns, turn to 235.')).toEqual([]);
    expect(choiceEffects('If you wish to order and eat a meal in the taproom, turn to 142.')).toEqual([]);
    expect(choiceEffects('If you lose any ENDURANCE points during this combat, turn immediately to 9.')).toEqual([]);
    expect(choiceEffects('If you wish to pay the man 5 Nobles (1 Noble = 1 Gold Crown), turn to 3.')).toEqual([]);
  });
  it('adds up ENDURANCE in a passage', () => {
    expect(enduranceDeltaIn('If the number is odd, the effort costs you 4 ENDURANCE points.')).toBe(-4);
    expect(enduranceDeltaIn('If your total is now 4–6, you lose 5 ENDURANCE from damage caused by the lightning bolt.')).toBe(-5);
    expect(enduranceDeltaIn('If the number you have picked is 0–4, reduce your current ENDURANCE points total by 4.')).toBe(-4);
    expect(enduranceDeltaIn('You lose 2 ENDURANCE points for every round of combat.')).toBe(0);
  });
});

describe('losing things', () => {
  const c = { ...newCharacter('kai', 15, 25), gold: 12, meals: 2, weapons: ['Axe', 'Bow'], backpack: ['Rope', 'Torch', 'Laumspur'], specialItems: ['Map'] };
  it('clears what the text takes away, on arrival', () => {
    const s = section('Staying underwater for as long as you can, you finally surface to see the Giaks far behind you. You have lost your Weapon(s) and Backpack but at least you are still alive.');
    const after = arrivalEffects(s, c).reduce(applyEffect, c);
    expect(after).toMatchObject({ weapons: [], backpack: [], meals: 0, gold: 12 });
    expect(arrivalEffects(section('Erase all your Gold Crowns, and the first item recorded on your Backpack Items list.'), c).reduce(applyEffect, c))
      .toMatchObject({ gold: 0, backpack: ['Torch', 'Laumspur'] });
    expect(arrivalEffects(section('Delete from your Action Chart the third item you have recorded on your list of Backpack Items.'), c).reduce(applyEffect, c).backpack).toEqual(['Rope', 'Torch']);
  });
  it('leaves choices and pick outcomes to the reader', () => {
    expect(effects('Erase any two Backpack Items from your Action Chart (excluding your Kai Clothes) of your own choosing.'))
      .toEqual([{ kind: 'drop', slot: 'backpack', count: 2, optional: true }]);
    expect(effects('In addition, you also lose 1 Special Item and 1 Backpack Item of your choice.').map((e) => e.kind === 'drop' && e.slot)).toEqual(['specialItems', 'backpack']);
    expect(effects('If the number you have picked is 0–6, the Kraan has ripped away your Backpack.')).toEqual([{ kind: 'clear', slot: 'backpack', optional: true }]);
    expect(effects('You may play as many rounds as you wish until either you lose all your Gold Crowns, or you stop.')).toEqual([]);
    expect(effects('As you are wearing these items, you need not discard any Backpack Items in their favour.')).toEqual([]);
  });
  it('adds what a choice buys', () => {
    expect(choiceEffects('If you wish to purchase the Ring, pay the merchant 120 Lune (or 30 Gold Crowns) and turn to 139.'))
      .toEqual([{ kind: 'gold', delta: -30, optional: false }, { kind: 'add', item: 'Ring', slot: 'backpack', optional: false }]);
  });
});

describe('gold paid after a pick decides your winnings (Book 2, §116)', () => {
  it('waits for the pick: a button, not done on arrival', () => {
    expect(effects('Pick a number from the Random Number Table and add 5 to it. This equals the number of Gold Crowns that you win before the rogue suspects something is wrong and ends the game.',
      'With gold in your purse once more, you return to the bar and hand over 1 Gold Crown for a room.')).toEqual([{ kind: 'gold', delta: -1, optional: true }]);
  });
});

describe('bribes', () => {
  it('knows a choice that bribes with money (Book 2, §307)', () => {
    expect(offersBribe('If you decide to offer them a bribe, turn to 57.')).toBe(true);
    expect(offersBribe('If you want to try to bribe the guard, turn to 68.')).toBe(true);
    expect(offersBribe('If you wish to bribe them with Gold Crowns, turn to 319.')).toBe(true);
    expect(offersBribe('If you choose not to offer him a bribe, turn to 31.')).toBe(false);
    expect(offersBribe('If you wish to bribe these soldiers with Lune, turn to 253.')).toBe(false);
    expect(offersBribe('If you possess a Medal and wish to offer that as a bribe, turn to 269.')).toBe(false);
  });
  it('charges the bribe the guards name (Book 6, §9)', () => {
    const fee = feeIn('‘Ten Gold Crowns will make you a welcome guest in our town, stranger,’ whispers the shorter of the two men.');
    expect(fee).toBe(10);
    expect(choiceEffects('If you wish to pay the bribe, turn to 332.', fee)).toEqual([{ kind: 'gold', delta: -10, optional: false }]);
    expect(choiceEffects('If you do not wish to pay so large a sum and wish to try to ride past them, turn to 261.', fee)).toEqual([]);
  });
});

describe('lists of things found', () => {
  const html = (h: string) => { const d = document.createElement('div'); d.innerHTML = h; return d; };
  it('offers each entry (Book 2, §187)', () => {
    const [offer] = listOffers(html('<p>A quick search of their bodies reveals the following items:</p><ul><li>2 Spears</li><li>2 Swords</li><li>6 Gold Crowns</li></ul><p>If you decide to take any of these, remember to mark them on your Action Chart.</p>'));
    expect(offer.list.tagName).toBe('UL');
    expect(offer.effects).toEqual([
      { kind: 'add', item: 'Spear', slot: 'weapons', optional: true, each: [1, 2] },
      { kind: 'add', item: 'Spear', slot: 'weapons', optional: true, each: [2, 2] },
      { kind: 'add', item: 'Sword', slot: 'weapons', optional: true, each: [1, 2] },
      { kind: 'add', item: 'Sword', slot: 'weapons', optional: true, each: [2, 2] },
      { kind: 'gold', delta: 6, optional: true },
    ]);
  });
  it('reads the kinds of entry', () => {
    expect(listedEffects('Enough food for 2 Meals')).toEqual([{ kind: 'add', item: 'Meal', slot: 'meals', optional: true, count: 2 }]);
    expect(listedEffects('Food (enough for 3 Meals)')).toEqual([{ kind: 'add', item: 'Meal', slot: 'meals', optional: true, count: 3 }]);
    expect(listedEffects('28 Lune (equivalent to 7 Gold Crowns)')).toEqual([{ kind: 'gold', delta: 7, optional: true }]);
    expect(listedEffects('Gaoler’s Keys (Special Item)')).toEqual([{ kind: 'add', item: 'Gaoler’s Keys', slot: 'specialItems', optional: true }]);
    expect(listedEffects('1 Quiver with 4 Arrows (Special Items)')).toEqual([{ kind: 'add', item: 'Quiver (4 Arrows)', slot: 'specialItems', optional: true }]);
    expect(listedEffects('11 Arrows')).toEqual([{ kind: 'add', item: '11 Arrows', slot: 'backpack', optional: true }]);
    expect(listedEffects('Potion of Laumspur—Restores 4 ENDURANCE points when swallowed after combat')).toEqual([{ kind: 'add', item: 'Potion of Laumspur', slot: 'backpack', optional: true }]);
    expect(listedEffects('30 Feet of Rope')).toEqual([{ kind: 'add', item: 'Rope', slot: 'backpack', optional: true }]);
    expect(listedEffects('2 Axes (Weapons)')[0]).toMatchObject({ item: 'Axe', slot: 'weapons' });
    expect(listedEffects('Lantern 5')).toEqual([{ kind: 'add', item: 'Lantern', slot: 'backpack', optional: true }]);
  });
  it('leaves a shop alone when the price is not on each entry', () => {
    expect(listOffers(html('<p>Of all his selection, the following four interest you the most:</p><ul><li>Potion of Laumspur: restores 4 ENDURANCE points.</li></ul><p>Each of these potions costs 3 Gold Crowns.</p>'))).toEqual([]);
  });
  it('takes a second Spear when you carry one', () => {
    const c = { ...newCharacter('kai', 15, 25), weapons: ['Spear'] };
    expect(applyEffect(c, { kind: 'add', item: 'Spear', slot: 'weapons', optional: true, each: [2, 2] }).weapons).toEqual(['Spear', 'Spear']);
  });
});

describe('papers bought in the text (Book 2, §327)', () => {
  it('is a Buy button for a Special Item, not just gold paid', () => {
    expect(effects('If you wish to buy the documents, pay the boy 6 Gold Crowns. If you refuse them, he will soon lose interest in you and will disappear.'))
      .toEqual([{ kind: 'add', item: 'Documents', slot: 'specialItems', optional: true, price: 6 }]);
  });
  it('for however many Crowns you have', () => {
    const c = { ...newCharacter('kai', 15, 25), gold: 4 };
    expect(applyEffect(c, { kind: 'add', item: 'Documents', slot: 'specialItems', optional: true, price: 6, priceUpTo: true })).toMatchObject({ gold: 0, specialItems: ['Documents'] });
  });
});

describe('discarding what you have', () => {
  it('removes the Chainmail Waistcoat if you wear it', () => {
    const fx = effects('If you are wearing a Chainmail Waistcoat, you must discard this now or you will surely drown.');
    expect(fx).toEqual([{ kind: 'remove', item: 'Chainmail Waistcoat', optional: false }]);
    expect(effects('If you are wearing a Chainmail Waistcoat, you must discard it now or otherwise you will be drowned for sure.')).toEqual(fx);
    const c = { ...newCharacter('kai', 15, 25), specialItems: ['Chainmail Waistcoat', 'Map'] };
    expect(applyEffect(c, fx[0]).specialItems).toEqual(['Map']);
  });
  it('is already done if you have none', () => {
    const c = newCharacter('kai', 15, 25);
    expect(isApplied(c, { kind: 'remove', item: 'Chainmail Waistcoat', optional: false })).toBe(true);
  });
});

describe('things lost in a storm', () => {
  it('empties Weapons and Backpack but keeps Gold and Special Items', () => {
    const fx = effects('The only possessions that you have saved are your Gold Crowns, your Backpack, and any Special Items that you did not discard in the storm. Any Weapons and Backpack Items that you possessed before the storm have been lost. Make the necessary adjustment to your Action Chart.');
    expect(fx).toEqual([{ kind: 'clear', slot: 'weapons', optional: false }, { kind: 'clear', slot: 'backpack', optional: false, itemsOnly: true }]);
    expect(fx.map(describeEffect)).toEqual(['all Weapons lost', 'all Backpack Items lost']);
    let c = { ...newCharacter('kai', 15, 25), weapons: ['Sword'], backpack: ['Rope'], meals: 2, gold: 7, specialItems: ['Seal of Hammerdal'] };
    for (const e of fx) c = applyEffect(c, e);
    expect(c).toMatchObject({ weapons: [], backpack: [], meals: 0, gold: 7, specialItems: ['Seal of Hammerdal'] });
  });
});

describe('shop price lists', () => {
  it('a Buy button per priced entry', () => {
    const sec = document.createElement('div');
    sec.innerHTML = '<p>The cluttered window of a shop to your left catches your attention. In the window are many useful items, all of which bear a price tag.</p><ul><li>Sword—4 Gold Crowns</li><li>Fur Blanket—3 Gold Crowns</li><li>Backpack—1 Gold Crown 7</li></ul><p>You may enter and purchase any of the above items.</p>';
    expect(listOffers(sec)[0].effects).toEqual([
      { kind: 'add', item: 'Sword', slot: 'weapons', optional: true, price: 4 },
      { kind: 'add', item: 'Fur Blanket', slot: 'backpack', optional: true, price: 3 },
      { kind: 'add', item: 'Backpack', slot: 'backpack', optional: true, price: 1 },
    ]);
  });
  it('one of a plural sold each', () => {
    const sec = document.createElement('div');
    sec.innerHTML = '<p>A wooden sign displays his prices:</p><ul><li>Swords—5 Gold Crowns each</li><li>Daggers—3 Gold Crowns each</li></ul><p>You may purchase any of the above weapons if you wish.</p>';
    expect(listOffers(sec)[0].effects.map(describeEffect)).toEqual(['+ Sword (Weapon) · −5 Gold Crowns', '+ Dagger (Weapon) · −3 Gold Crowns']);
  });
});

describe('the Backpack itself', () => {
  const base = () => ({ ...newCharacter('kai', 15, 25), backpack: ['Rope'], meals: 2, gold: 5 });
  it('is gone when lost, and nothing goes in it until you get another', () => {
    const lost = applyEffect(base(), { kind: 'clear', slot: 'backpack', optional: false });
    expect(lost).toMatchObject({ backpack: [], meals: 0, noBackpack: true });
    const blanket = { kind: 'add', item: 'Blanket', slot: 'backpack', optional: true } as const;
    expect(needsBackpack(lost, blanket)).toBe(true);
    expect(applyEffect(lost, blanket).backpack).toEqual([]);
    expect(applyEffect(lost, { kind: 'add', item: 'Meal', slot: 'meals', optional: true, count: 1 }).meals).toBe(0);
    expect(needsBackpack(lost, { kind: 'add', item: 'Sword', slot: 'weapons', optional: true })).toBe(false);
  });
  it('keeps the Backpack when only its contents are lost', () => {
    expect(applyEffect(base(), { kind: 'clear', slot: 'backpack', optional: false, itemsOnly: true }).noBackpack).toBeUndefined();
  });
  it('can be bought only when you have none', () => {
    const sec = document.createElement('div');
    sec.innerHTML = '<p>In the window are many useful items, all of which bear a price tag.</p><ul><li>Backpack—1 Gold Crown 7</li></ul><p>You may enter and purchase any of the above items.</p>';
    const buy = listOffers(sec)[0].effects[0];
    expect(buy).toEqual({ kind: 'add', item: 'Backpack', slot: 'backpack', optional: true, price: 1 });
    expect(isApplied(base(), buy)).toBe(true);
    expect(applyEffect(base(), buy)).toEqual(base());
    const none = { ...base(), backpack: [], meals: 0, noBackpack: true };
    expect(isApplied(none, buy)).toBe(false);
    expect(applyEffect(none, buy)).toMatchObject({ noBackpack: false, gold: 4, backpack: [] });
  });
  it('is found in a list', () => {
    expect(listedEffects('4 Backpacks')).toEqual([{ kind: 'add', item: 'Backpack', slot: 'backpack', optional: true }]);
  });
});

describe('declining food but still eating', () => {
  it('keeps the Meal a declining choice asks for', () => {
    expect(choiceEffects('If you do not want to eat this food, you must eat a Meal or lose 3 ENDURANCE points and turn to 178.'))
      .toEqual([{ kind: 'meal', count: 1, loss: 3, hunting: true, optional: true }]);
    expect(choiceEffects('If you do not wish to pay, turn to 12.')).toEqual([]);
  });
});

describe('ENDURANCE restored after a voyage', () => {
  const text = 'After three uneventful days at sea, you find shipboard life rather dreary. If you have the Kai Discipline of Healing, any ENDURANCE points that you may have lost on your adventure so far are restored. This will bring your ENDURANCE points score back to your original one. If you do not possess the skill, restore half of any points you have lost in combat.';
  it('all with Healing, half without', () => {
    const fx = effects(text);
    expect(fx).toEqual([
      { kind: 'endurance', delta: FULL_ENDURANCE, optional: false, cond: { names: ['Healing'], all: false, negated: false } },
      { kind: 'endurance', delta: 1, half: true, optional: false, cond: { names: ['Healing'], all: false, negated: true } },
    ]);
    const healer = { ...newCharacter('kai', 15, 25), disciplines: ['Healing'], endurance: 10 };
    const other = { ...healer, disciplines: ['Tracking'] };
    expect(arrivalEffects(section(text), healer).reduce(applyEffect, healer).endurance).toBe(25);
    expect(arrivalEffects(section(text), other).reduce(applyEffect, other).endurance).toBe(17);
    expect(describeEffect(fx[1])).toBe('+ half of lost ENDURANCE');
  });
});

describe('a weaponsmith that buys and sells', () => {
  const after = 'You may purchase any of the above weapons if you have enough money to do so. The weaponsmith will also buy any Weapons that you may already have for 1 Gold Crown less than the price shown on his wooden board.';
  it('Buy and Sell buttons from a board without dashes', () => {
    const sec = section('The prices of his weapons are displayed on a wooden board above the counter:', after);
    sec.insertBefore(Object.assign(document.createElement('ul'), { innerHTML: '<li>Swords 4 Gold Crowns each</li><li>Quarterstaves 3 Gold Crowns each</li><li>Daggers 1 Gold Crown each</li>' }), sec.lastElementChild);
    expect(listOffers(sec)[0].effects.map(describeEffect)).toEqual([
      '+ Sword (Weapon) · −4 Gold Crowns', '+ Quarterstaff (Weapon) · −3 Gold Crowns', '+ Dagger (Weapon) · −1 Gold Crown',
      'Sell Sword · +3 Gold Crowns', 'Sell Quarterstaff · +2 Gold Crowns',
    ]);
  });
  it('a signpost of prices', () => {
    const sec = section('Their prices are chalked on a circular slate that hangs above the counter.', 'You may purchase any of the above weapons if you have enough money to do so. The shop owner will also buy any weapons that you may already have for 1 Gold Crown less than the price shown on the slate.');
    sec.insertBefore(Object.assign(document.createElement('div'), { className: 'signpost', innerHTML: 'Broadswords—7 Gold Crowns<br/>Arrows—2 for 1 Gold Crown' }), sec.lastElementChild);
    expect(listOffers(sec)[0].effects.map(describeEffect)).toEqual(['+ Broadsword (Weapon) · −7 Gold Crowns', 'Sell Broadsword · +6 Gold Crowns']);
  });
  it('selling takes the weapon and pays for it', () => {
    const c = { ...newCharacter('kai', 15, 25), weapons: ['Sword', 'Axe'], gold: 2 };
    expect(applyEffect(c, { kind: 'sell', item: 'Sword', price: 3, optional: true })).toMatchObject({ weapons: ['Axe'], gold: 5 });
    expect(applyEffect(c, { kind: 'sell', item: 'Mace', price: 3, optional: true })).toBe(c);
  });
});

describe('food in a price list', () => {
  it('is a Meal', () => {
    expect(shopEffects(['Fine Foods 2 Gold Crowns per Meal'], 'If you have enough money, you may purchase any of the above items.'))
      .toEqual([{ kind: 'add', item: 'Meal', slot: 'meals', optional: true, count: 1, price: 2 }]);
  });
});

describe('a thing named among things found', () => {
  it('the Seal of Hammerdal on his finger', () => {
    const p = section('You roll him over with your foot and search him. You discover 5 Gold Crowns, a Dagger, and to your great relief the Seal of Hammerdal on his finger. Mark on your Action Chart those items you take with you and continue.').querySelector('p')!;
    expect(offeredItems(p).map(describeEffect)).toEqual(['+ Dagger (Weapon)', '+ Seal of Hammerdal (Special Item)']);
    expect(effects(p.textContent!)).toEqual([{ kind: 'gold', delta: 5, optional: true }]);
    expect(OFFER.test(p.textContent!)).toBe(true);
  });
});

describe('a Meal at an inn', () => {
  it('eat your own or pay for one', () => {
    const fx = effects('The inn is warm but poorly furnished. You must eat a Meal here which will cost you 1 Gold Crown unless you have a Meal in your Backpack.');
    expect(fx).toEqual([{ kind: 'meal', count: 1, loss: 0, price: 1, hunting: false, optional: true }]);
    expect(describeEffect(fx[0])).toBe('Eat a Meal or pay 1 Gold Crown');
    const c = { ...newCharacter('kai', 15, 25), gold: 4, meals: 0 };
    expect(applyEffect(c, fx[0])).toMatchObject({ gold: 3, meals: 0 });
    expect(applyEffect({ ...c, meals: 1 }, fx[0])).toMatchObject({ gold: 4, meals: 0 });
  });
  it('the room you can afford is paid for', () => {
    expect(choiceEffects('If you can afford the 1 Gold Crown for the room, turn to 280.')).toEqual([{ kind: 'gold', delta: -1, optional: false }]);
  });
});

describe('giving an item away', () => {
  it('removes what you hand over', () => {
    expect(choiceEffects('If you wish to give him your Magic Spear so that he can defend the tunnel entrance, or if you do not possess a Magic Spear, turn to 118.')).toEqual([{ kind: 'remove', item: 'Magic Spear', optional: false }]);
    expect(choiceEffects('If you possess a Magic Spear but do not wish to give it to Rhygar, turn to 102.')).toEqual([]);
  });
});

describe('buying with the fee named earlier', () => {
  it('pays the fee and adds the thing bought', () => {
    const choice = 'If you wish to sign the forms and purchase a White Pass, mark it on your Action Chart and turn to 142.';
    expect(acceptsFee(choice)).toBe(true);
    expect(choiceEffects(choice, 10)).toEqual([{ kind: 'gold', delta: -10, optional: false }, { kind: 'add', item: 'White Pass', slot: 'specialItems', optional: false }]);
    expect(acceptsFee('If you wish to buy a meal, turn to 3.')).toBe(false);
  });
});

describe('the Noodnics', () => {
  it('gives the Meals offered and takes the gold they stole', () => {
    const fx = chartEffects(section(
      'Before you leave, a pretty female Noodnic offers you some food for your journey ahead. There is enough for two Meals. You thank her for her generosity.',
      'You are thinking how kind the Noodnics were when you discover that they have stolen all your gold! You will have to mark this on your Action Chart.',
    )).map((p) => p.effects);
    expect(fx).toEqual([
      [{ kind: 'add', item: 'Meal', slot: 'meals', optional: true }, { kind: 'add', item: 'Meal', slot: 'meals', optional: true }],
      [{ kind: 'clear', slot: 'gold', optional: false }],
    ]);
  });
  it('leaves other people’s money alone', () => {
    expect(chartEffects(section('If he makes the slightest mistake the men will lose their lives and all the money the regiment has wagered.'))).toEqual([]);
  });
});

describe('erasing a Special Item named in full', () => {
  it('removes it under its full name, or a shorter name for it', () => {
    const remove = { kind: 'remove', item: 'Seal of Hammerdal', optional: false } as const;
    const c = { ...newCharacter('kai', 15, 25), specialItems: ['Map of Sommerlund', 'Seal of Hammerdal'] };
    expect(applyEffect(c, remove).specialItems).toEqual(['Map of Sommerlund']);
    const short = { ...newCharacter('kai', 15, 25), specialItems: ['Seal'] };
    expect(isApplied(short, remove)).toBe(false);
    expect(applyEffect(short, remove).specialItems).toEqual([]);
    // Not a different thing that only shares a word.
    expect(applyEffect({ ...newCharacter('kai', 15, 25), specialItems: ['Hammerdal Map'] }, remove).specialItems).toEqual(['Hammerdal Map']);
    expect(effects('Then, Lord Axim removes the Seal of Hammerdal from your finger and walks over to the King’s side. (Remember to erase the Seal of Hammerdal from your Action Chart.) For nearly an hour they talk.')).toEqual([remove]);
  });
});

describe('a healer’s visit', () => {
  it('restores ENDURANCE in full and offers the Laumspur potion he gives', () => {
    expect(effects('He restores all the ENDURANCE points you may have lost so far on your adventure, and he gives you a potent Laumspur potion that will restore 5 ENDURANCE points if swallowed after combat. (Mark this under Backpack Items on your Action Chart.)')).toEqual([
      { kind: 'endurance', delta: FULL_ENDURANCE, optional: false },
      { kind: 'add', item: 'Potion of Laumspur', slot: 'backpack', optional: true },
    ]);
  });
});

describe('the Sommerswerd', () => {
  it('is yours once you sheathe it', () => {
    expect(effects('You sheathe the Sommerswerd in its jewelled scabbard and follow Lord Axim as he turns and leaves the King’s chamber.')).toEqual([{ kind: 'add', item: 'Sommerswerd', slot: 'specialItems', optional: false }]);
  });
});

describe('Baknar oil', () => {
  const oil = 'Note the fact that you have applied Baknar oil on your Action Chart although it does not take up any space and only applies for the duration of this adventure.';
  it('notes it on the chart, taking no space', () => {
    const note = { kind: 'note', text: 'Applied Baknar oil (this adventure)', optional: false } as const;
    expect(effects(`You smear handfuls of the slimy grease inside your jacket. (${oil})`)).toEqual([note]);
    const c = applyEffect(newCharacter('kai', 15, 25), note);
    expect(c.notes).toBe('Applied Baknar oil (this adventure)');
    expect(isApplied(c, note)).toBe(true);
    expect(applyEffect(c, note)).toBe(c);
  });
  it('spares the ENDURANCE loss when applied', () => {
    const [loss] = effects('Unless you have applied Baknar oil to your skin, you lose 2 ENDURANCE points due to the sudden drop in temperature.');
    expect(loss).toMatchObject({ kind: 'endurance', delta: -2, cond: { kind: 'item', names: ['Baknar oil'], negated: true } });
  });
});

describe('"Unless you have just eaten" (Book 3, §132)', () => {
  it('offers a Meal instead of the loss, as the Collector’s Edition does', () => {
    expect(effects('Unless you have just eaten, you lose 3 ENDURANCE points from hunger. 3 You continue along the tunnel for over a mile.'))
      .toEqual([{ kind: 'meal', count: 1, loss: 3, hunting: false, optional: true, unlessFed: true }]);
  });
  it('knows the sections that fed you', () => {
    expect(feedsYou(section('You are very hungry and quickly consume the cooked animal, pausing only to spit out the bones.'))).toBe(true);
    expect(feedsYou(section('You are very hungry and you quickly consume the cooked animal, pausing only to spit out its bones.'))).toBe(true);
    expect(feedsYou(section('You are very hungry and must soon eat.'))).toBe(false);
  });
});
