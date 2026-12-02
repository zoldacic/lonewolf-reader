import { createBackup, parseBackup, restoreBackup } from '../src/lib/backup';
import { newCharacter } from '../src/lib/character';
import { addBookmark, type BookSave, emptySave, goTo, loadSave, writeSave } from '../src/lib/storage';

describe('backup', () => {
  beforeEach(() => localStorage.clear());

  it('round-trips all saved books', () => {
    let s1: BookSave = { ...goTo(emptySave('01fftd', 'sect1'), 'sect85'), character: { ...newCharacter('kai', 15, 25), gold: 7 } };
    s1 = addBookmark(s1, 'before the bridge');
    writeSave(s1);
    writeSave({ ...emptySave('05sots', 'sect201'), completed: true });
    localStorage.setItem('unrelated', 'x');

    const text = JSON.stringify(createBackup());
    localStorage.clear();
    const restored = restoreBackup(parseBackup(text));

    expect(restored.sort()).toEqual(['01fftd', '05sots']);
    expect(loadSave('01fftd')).toEqual(s1);
    expect(loadSave('05sots')?.completed).toBe(true);
    expect(localStorage.getItem('unrelated')).toBeNull();
  });

  it('replaces only the books in the backup', () => {
    writeSave(emptySave('01fftd', 'sect9'));
    const backup = createBackup();
    writeSave(emptySave('01fftd', 'sect300'));
    writeSave(emptySave('02fotw', 'sect4'));
    restoreBackup(backup);
    expect(loadSave('01fftd')?.section).toBe('sect9');
    expect(loadSave('02fotw')?.section).toBe('sect4');
  });

  it('rejects other files and ignores unknown books', () => {
    expect(() => parseBackup('not json')).toThrow(/not a Lone Wolf Reader backup/);
    expect(() => parseBackup('{"app":"other","saves":{}}')).toThrow(/not a Lone Wolf Reader backup/);
    expect(() => parseBackup('{"app":"lonewolf-reader","version":2,"saves":{}}')).toThrow(/newer version/);
    const b = parseBackup(JSON.stringify({
      app: 'lonewolf-reader', version: 1, saves: { '99zzz': emptySave('99zzz'), '01fftd': { junk: true }, '02fotw': emptySave('02fotw', 'sect3') },
    }));
    expect(Object.keys(b.saves)).toEqual(['02fotw']);
  });
});
