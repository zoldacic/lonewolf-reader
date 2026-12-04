import { describe, expect, it } from 'vitest';
import { agoText, chartChanges, recapOf } from '../src/lib/recap';
import { newCharacter } from '../src/lib/character';
import { emptySave, goTo } from '../src/lib/storage';
import type { Gamebook } from '../src/lib/gamebook';

const sect = (html: string) => { const d = document.createElement('div'); d.innerHTML = html; return d; };
const gb = {
  sections: new Map([
    ['title', sect('<p>Title</p>')],
    ['sect1', sect('<p>You stand at the gate. It is cold.</p><p class="choice">If you wish to enter, <a href="#sect2">turn to 2</a>.</p><p class="choice">Otherwise <a href="#sect3">turn to 3</a>.</p>')],
    ['sect2', sect('<p>A long hall stretches ahead.</p><p class="choice"><a href="#sect4">Turn to 4</a>.</p>')],
    ['sect4', sect('<p>A Giak leaps at you!</p>')],
  ]),
} as unknown as Gamebook;

describe('recap', () => {
  it('lists the last sections, the choices taken and what changed', () => {
    const c = newCharacter('kai', 15, 25);
    let s = goTo({ ...emptySave('01fftd', 'title'), character: c }, 'sect1');
    s = goTo(s, 'sect2');
    s = goTo(s, 'sect4', { ...c, endurance: 20, backpack: ['Rope'], gold: c.gold + 3 });
    const r = recapOf(gb, s)!;
    expect(r.steps.map((x) => [x.number, x.choice])).toEqual([[1, 'If you wish to enter, turn to 2.'], [2, 'Turn to 4.']]);
    expect(r.here).toMatchObject({ number: 4, excerpt: 'A Giak leaps at you!' });
    expect(r.changes).toEqual(['+ Rope', `Gold Crowns ${c.gold} → ${c.gold + 3}`, 'ENDURANCE 25 → 20']);
    expect(s.playedAt).toBeTruthy();
  });
  it('has nothing to recap at the start', () => {
    expect(recapOf(gb, goTo(emptySave('01fftd', 'title'), 'sect1'))).toBeUndefined();
  });
  it('describes item changes and time', () => {
    const c = { ...newCharacter('kai', 15, 25), backpack: ['Laumspur', 'Laumspur'] };
    expect(chartChanges(c, { ...c, backpack: [] })).toEqual(['− 2 × Laumspur']);
    const now = Date.parse('2026-12-04T12:00:00Z');
    expect(agoText('2026-12-01T12:00:00Z', now)).toBe('3 days ago');
    expect(agoText('2026-12-03T10:00:00Z', now)).toBe('yesterday');
    expect(agoText('2026-12-04T09:00:00Z', now)).toBe('3 hours ago');
    expect(agoText(undefined, now)).toBeUndefined();
  });
});
