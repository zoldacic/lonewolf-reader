import { newCharacter } from '../src/lib/character';
import { addBookmark, type BookSave, emptySave, exploredOf, goBack, goForward, goTo, loadSave, restartSave, restoreBookmark, savePoints, itemsEverHeld, writeSave } from '../src/lib/storage';

describe('storage', () => {
  it('goTo/goBack restore the earlier section and character', () => {
    const c = newCharacter('kai', 15, 25);
    let s: BookSave = { ...emptySave('01fftd', 'sect1'), character: c };
    s = goTo(s, 'sect2', { ...c, endurance: 20 });
    expect(s.section).toBe('sect2');
    expect(s.visited).toEqual(['sect2']);
    s = goBack(s);
    expect(s.section).toBe('sect1');
    expect(s.character?.endurance).toBe(25);
    expect(goBack(s)).toBe(s);
  });

  it('bookmarks snapshot position and character', () => {
    const c = newCharacter('kai', 15, 25);
    let s: BookSave = { ...emptySave('01fftd', 'sect5'), character: c };
    s = addBookmark(s, 'before fight');
    s = goTo(s, 'sect9', { ...c, endurance: 1 });
    s = restoreBookmark(s, s.bookmarks[0].id);
    expect(s.section).toBe('sect5');
    expect(s.character?.endurance).toBe(25);
    expect(s.bookmarks).toHaveLength(1);
  });

  it('round-trips through storage', () => {
    localStorage.clear();
    const s = goTo(emptySave('02fotw', 'sect1'), 'sect7');
    writeSave(s);
    expect(loadSave('02fotw')).toEqual(s);
    expect(loadSave('03tcok')).toBeUndefined();
  });
});

describe('explored sections', () => {
  it('survive a restart while the attempt itself starts over', () => {
    let s = goTo(goTo(emptySave('01fftd', 'title'), 'sect1'), 'sect3');
    expect(s.explored).toEqual(['sect1', 'sect3']);
    s = restartSave(s, 'title');
    expect(s.visited).toEqual([]);
    expect(s.section).toBe('title');
    s = goTo(s, 'sect1');
    s = goTo(s, 'sect2');
    expect(s.visited).toEqual(['sect1', 'sect2']);
    expect(s.explored).toEqual(['sect1', 'sect3', 'sect2']);
  });
  it('fall back to visited for older saves', () => {
    const old = { ...emptySave('01fftd', 'sect4'), visited: ['sect1', 'sect4'] };
    expect(exploredOf(old)).toEqual(['sect1', 'sect4']);
  });
});

describe('deaths across attempts', () => {
  it('keeps where adventures ended when the book is restarted', async () => {
    const { restartSave: restart, emptySave: empty } = await import('../src/lib/storage');
    const s = { ...empty('01fftd', 'sect108'), deaths: ['sect108'] };
    expect(restart(s, 'title').deaths).toEqual(['sect108']);
  });
});

describe('Back, then forward the same way', () => {
  const c = newCharacter('kai', 15, 25);
  const start: BookSave = { ...emptySave('01fftd', 'sect1'), character: c };
  // At sect2 a fight was won and cost 6 ENDURANCE.
  const fought = { ...goTo(start, 'sect2'), character: { ...c, endurance: 19 }, won: ['sect2|Giak|12'] };
  it('picks up the section as it was left', () => {
    const back = goBack(fought);
    expect(back.character?.endurance).toBe(25);
    const again = goForward(back, 'sect2')!;
    expect(again.section).toBe('sect2');
    expect(again.character?.endurance).toBe(19);
    expect(again.won).toEqual(['sect2|Giak|12']);
    expect(again.ahead).toEqual([]);
    expect(again.history.map((h) => h.section)).toEqual(['sect1']);
  });
  it('arrives afresh elsewhere, or once the chart was changed after going back', () => {
    const back = goBack(fought);
    expect(goForward(back, 'sect3')).toBeUndefined();
    expect(goForward({ ...back, character: { ...c, gold: 5 } }, 'sect2')).toBeUndefined();
  });
});

describe('going forward another way', () => {
  it('arrives afresh when the choice taken differs', () => {
    const c = newCharacter('kai', 15, 25);
    let s: BookSave = { ...emptySave('x'), section: 'sect1', character: c };
    s = { ...goTo(s, 'sect2', { ...c, endurance: 22 }), via: '[lose]' };
    const back = goBack(s);
    expect(goForward(back, 'sect2', '[lose]')?.character?.endurance).toBe(22);
    expect(goForward(back, 'sect2', '[eat]')).toBeUndefined();
  });
});

describe('buttons pressed under the text', () => {
  it('come back with the section, Back and forward', () => {
    const c = newCharacter('kai', 15, 25);
    let s: BookSave = { ...emptySave('x'), section: 'sect1', character: c, notes: { 'sect1-0': { taken: [0] } } };
    s = goTo(s, 'sect2', { ...c, endurance: 22 });
    expect(s.notes).toBeUndefined();
    s = { ...s, notes: { 'sect2-0': { taken: [1], as: [[1, 'lose']] } } };
    const back = goBack(s);
    expect(back.notes).toEqual({ 'sect1-0': { taken: [0] } });
    expect(goForward(back, 'sect2')?.notes).toEqual({ 'sect2-0': { taken: [1], as: [[1, 'lose']] } });
  });
});

describe('save points', () => {
  it('groups bookmarks by the section they were made at', () => {
    let s = goTo(emptySave('02fotw'), '12');
    s = addBookmark(s, 'Before the fight');
    s = addBookmark(s, 'Again');
    s = addBookmark(goTo(s, '40'), 'Harbour');
    expect([...savePoints(s.bookmarks)]).toEqual([['12', ['Before the fight', 'Again']], ['40', ['Harbour']]]);
    expect(savePoints([]).size).toBe(0);
  });
});

describe('items ever held', () => {
  it('collects items from earlier books and earlier points in this one', () => {
    const store = new Map<string, string>();
    const fake = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } as unknown as Storage;
    let one = emptySave('01fftd'); one.character = { ...newCharacter('kai', 15, 25), specialItems: ['Crystal Star Pendant'] };
    one = goTo(one, '2'); one.character = { ...one.character!, specialItems: [] };
    writeSave(one, fake);
    const two = { ...emptySave('02fotw'), character: { ...newCharacter('kai', 15, 25), backpack: ['Rope'] } };
    writeSave(two, fake);
    expect(itemsEverHeld('02fotw', fake).sort()).toEqual(['Crystal Star Pendant', 'Rope']);
    expect(itemsEverHeld('01fftd', fake)).toEqual(['Crystal Star Pendant']);
  });
});
