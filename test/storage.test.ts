import { newCharacter } from '../src/lib/character';
import { addBookmark, type BookSave, emptySave, goBack, goTo, loadSave, restoreBookmark, writeSave } from '../src/lib/storage';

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
