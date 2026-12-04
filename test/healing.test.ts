import { describe, expect, it } from 'vitest';
import { newCharacter } from '../src/lib/character';
import { healOnArrival, healingDiscipline } from '../src/lib/healing';

const section = (html = '<p>A quiet road.</p>') => {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
};
const kai = (endurance: number, disciplines = ['Healing']) => ({ ...newCharacter('kai', 15, 25), endurance, disciplines });

describe('healing on arrival', () => {
  it('restores 1 ENDURANCE on a new section without a fight, and says so', () => {
    const r = healOnArrival(kai(20), 'sect5', section(), ['sect1']);
    expect(r.character?.endurance).toBe(21);
    expect(r.healed).toBe(1);
    expect(r.note).toEqual({ section: 'sect5', discipline: 'Healing', to: 21, max: 25 });
  });
  it('does nothing on a fight, a section seen before, at full ENDURANCE, or without the discipline', () => {
    expect(healOnArrival(kai(20), 'sect5', section('<p class="combat">Giak: COMBAT SKILL 9 ENDURANCE 9</p>'), []).note).toBeUndefined();
    expect(healOnArrival(kai(20), 'sect5', section(), ['sect5']).note).toBeUndefined();
    expect(healOnArrival(kai(25), 'sect5', section(), []).note).toBeUndefined();
    expect(healOnArrival(kai(20, ['Tracking']), 'sect5', section(), []).note).toBeUndefined();
    expect(healOnArrival(kai(20), 'sect5', section(), []).character?.endurance).toBe(21);
  });
  it('does nothing where the text takes ENDURANCE (Book 2, §29)', () => {
    const burnt = section('<p>The sudden draught of air causes flames to billow out of the hold. You stumble backwards, clutching your burnt face. Lose 2 ENDURANCE points.</p>');
    expect(healOnArrival(kai(20), 'sect29', burnt, []).character?.endurance).toBe(20);
    expect(healOnArrival(kai(20), 'sect29', burnt, []).note).toBeUndefined();
    // Only for those without a discipline you have: no loss, so Healing works.
    const spared = section('<p>Unless you have the Kai Discipline of Healing, lose 2 ENDURANCE points.</p>');
    expect(healOnArrival(kai(20), 'sect9', spared, []).character?.endurance).toBe(21);
    // A loss only on one outcome of a random pick doesn't stop it.
    const maybe = section('<p>If the number you have picked is 0–4, you are wounded. Lose 3 ENDURANCE points.</p>');
    expect(healOnArrival(kai(20), 'sect9', maybe, []).character?.endurance).toBe(21);
  });
  it('names the discipline of the series', () => {
    expect(healingDiscipline({ ...newCharacter('magnakai', 15, 25), disciplines: ['Curing'] })).toBe('Curing');
  });
  it('says when the New Order limit is used up', () => {
    const c = { ...newCharacter('neworder', 25, 30), endurance: 20 };
    const r = healOnArrival(c, 'sect5', section(), [], 10);
    expect(r.character?.endurance).toBe(20);
    expect(r.healed).toBe(10);
    expect(r.note).toMatchObject({ capped: true, to: 20 });
  });
});
