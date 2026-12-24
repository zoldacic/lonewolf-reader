import { describe, expect, it } from 'vitest';
import { endsWhenWounded, isOneRoundFight, roundChoices, woundChoices } from '../src/lib/oneround';

const el = (html: string) => { const d = document.createElement('div'); d.innerHTML = html; return d; };
const o = (you: number, enemy: number, killed = false) => ({ you, enemy, killed });
/** The index of the choice taken. */
const pick = (choices: string[], you: number, enemy: number, killed = false) => roundChoices(choices, o(you, enemy, killed)).indexOf(true);

describe('one-round fights', () => {
  const combat = '<p class="combat">Ice Barbarian Scout: COMBAT SKILL 20 ENDURANCE 28</p>';
  it('recognises them', () => {
    expect(isOneRoundFight(el(`<p>As the scout is on skis, you will only be able to fight one round of combat before the momentum of his attack carries him past you.</p>${combat}`))).toBe(true);
    expect(isOneRoundFight(el(`${combat}<p>Conduct this combat for one round only.</p>`))).toBe(true);
    expect(isOneRoundFight(el(`${combat}<p>You may evade after one round of combat by turning to 23.</p>`))).toBe(false);
  });
  it('picks the choice by who lost more (book 3, 158)', () => {
    const c = [
      'If you sustain a higher ENDURANCE point loss than the enemy in this one round of combat, turn to 165.',
      'If the Ice Barbarian scout loses more ENDURANCE points than you in this one round of combat, turn to 271.',
      'If you both lose exactly the same number of ENDURANCE points in this one round of combat, turn to 337.',
    ];
    expect([pick(c, 5, 3), pick(c, 3, 5), pick(c, 4, 4)]).toEqual([0, 1, 2]);
    expect(roundChoices(c, o(5, 3))).toEqual([true, false, false]);
  });
  it('knows "or if the loss is identical" and "equal or greater"', () => {
    const lavas = ['If in this single round of combat you lose more ENDURANCE points than your enemy, turn to 263.', 'If your enemy loses more ENDURANCE points, or if the loss is identical, turn to 226.'];
    expect([pick(lavas, 5, 3), pick(lavas, 3, 5), pick(lavas, 4, 4)]).toEqual([0, 1, 1]);
    const golasyx = ['If you inflict an equal or greater ENDURANCE loss upon the enemy in this single round of combat, turn to 163.', 'If you sustain a greater ENDURANCE loss than your enemy, turn to 221.'];
    expect([pick(golasyx, 5, 3), pick(golasyx, 3, 5), pick(golasyx, 4, 4)]).toEqual([1, 0, 0]);
  });
  it('knows a kill', () => {
    const scout = ['If you kill the Chagarashi in this single round of combat, turn to 267.', 'If you do not kill the Chagarashi outright with your single blow, turn to 142.', 'If you lose more ENDURANCE points than the Chagarashi in this single round of combat, turn to 88.'];
    expect([pick(scout, 1, 38, true), pick(scout, 2, 6), pick(scout, 6, 2)]).toEqual([0, 1, 2]);
    const wolf = ['If you kill the doomwolf outright, or if your loss of ENDURANCE points is lower than the number of points lost by the doomwolf, turn to 141.', 'If you lose more ENDURANCE points than the doomwolf in this single round of combat, turn to 32.'];
    expect([pick(wolf, 0, 26, true), pick(wolf, 2, 6), pick(wolf, 6, 2)]).toEqual([0, 0, 1]);
    // The book says nothing about equal losses: nothing is ruled out.
    expect(roundChoices(wolf, o(4, 4))).toEqual([]);
  });
});

describe('fights the first wound decides (book 3, 147 and 138)', () => {
  const c = ['If you lose any ENDURANCE points during the course of the combat, turn immediately to 66.', 'If you win the combat without losing any ENDURANCE points, turn to 84.', 'You may evade the fight by turning to 277.'];
  it('recognises them', () => {
    const page = (choices: string[]) => el(`<p class="combat">Kalkoth: COMBAT SKILL 10 ENDURANCE 28</p>${choices.map((x) => `<p class="choice">${x}</p>`).join('')}`);
    expect(endsWhenWounded(page(c))).toBe(true);
    expect(endsWhenWounded(page(['If you win the combat, turn to 210.']))).toBe(false);
  });
  it('leads on by whether you were hurt', () => {
    expect(woundChoices(c, 2)).toEqual([true, false, false]);
    expect(woundChoices(c, 0)).toEqual([false, true, undefined]);
  });
});
