import { describe, expect, it } from 'vitest';
import type { Gamebook } from '../src/lib/gamebook';
import { bans, huntingBan, huntingRule } from '../src/lib/hunting';

const W346 = 'You must eat a Meal here which will cost you 1 Gold Crown unless you have a Meal in your Backpack. The Kai Discipline of Hunting cannot be used when instructed to eat a Meal on your journey through the Wildlands, as it is a barren wasteland inhabited only by creatures called Szalls, a weak and cowardly breed of Giak.';
const W150 = 'You are no more than a day’s ride from Port Bax, but you are tired after your night ride and you must eat a Meal or lose 3 ENDURANCE Points. If you have the Kai Discipline of Hunting, you may use this skill to trap a wild moor-rat or marsh-bird for your breakfast. (You are leaving the Wildlands and heading into the Durenor Forest and may once again use Hunting to hunt for food.)';

function book(texts: Record<string, string>): Gamebook {
  const sections = new Map(Object.entries(texts).map(([id, t]) => {
    const el = document.createElement('div');
    el.innerHTML = `<p>${t}</p><p class="choice">If you wish, turn to 1.</p>`;
    return [id, el] as const;
  }));
  return { sections } as unknown as Gamebook;
}

describe('Hunting banned for a stretch of the book', () => {
  it('reads the rules that set and lift a ban', () => {
    expect(huntingRule(W346)).toMatchObject({ disciplines: ['Hunting'] });
    expect(huntingRule(W150)).toBeNull();
    expect(huntingRule('(You have entered the Wildlands south of the Pass of Moytura and cannot use the Kai Discipline of Hunting to hunt for food in this desolate area.)')).toMatchObject({ disciplines: ['Hunting'] });
    expect(huntingRule('(You have left the Wildlands and may once again use the Kai Discipline of Hunting to hunt for your food.)')).toBeNull();
    // Only the Kai Discipline: Huntmastery still finds food.
    expect(huntingRule('(If you only possess the Kai Discipline of Hunting—not Huntmastery—you may no longer hunt for food as you venture deeper into the Darklands.)')).toMatchObject({ disciplines: ['Hunting'] });
  });
  it('leaves a ban for one section or place alone', () => {
    expect(huntingRule('During your wait you must eat a Meal or lose 3 ENDURANCE points (you are unable to use Grand Huntmastery to forage for food in this instance).')).toBeUndefined();
    expect(huntingRule('(If you possess the Kai Discipline of Hunting, you are unable to use it within the Maaken Mines to hunt for food.)')).toBeUndefined();
    expect(huntingRule('If you have the Kai Discipline of Hunting, add 3 to the number you have picked.')).toBeUndefined();
  });
  it('follows the path: on at §346, still on later, off again at §150', () => {
    const gb = book({ sect39: 'At dusk the coach stops at an inn.', sect346: W346, sect37: 'During the journey you must eat a Meal or lose 3 ENDURANCE Points.', sect150: W150 });
    expect(huntingBan(gb, ['sect39'])).toBeUndefined();
    expect(huntingBan(gb, ['sect39', 'sect346', 'sect37'])).toMatchObject({ section: 'sect346' });
    expect(huntingBan(gb, ['sect39', 'sect346', 'sect37', 'sect150'])).toBeUndefined();
    const ban = huntingBan(gb, ['sect346']);
    expect(bans(ban, 'Hunting')).toBe(true);
    expect(bans(ban, 'Huntmastery')).toBe(false);
    expect(bans(undefined, 'Hunting')).toBe(false);
  });
});
