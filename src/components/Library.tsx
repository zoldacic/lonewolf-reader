import { useEffect, useState } from 'react';
import { BOOKS, bookFromHtml, type Series } from '../lib/books';
import { unwrapSavedPage } from '../lib/savedpage';
import { storeBook, storedBooks } from '../lib/aon';
import { sectionNumber } from '../lib/gamebook';
import { deleteSave, loadSave } from '../lib/storage';
import { createBackup, parseBackup, requestPersistentStorage, restoreBackup, saveBackupFile } from '../lib/backup';
import { RULES } from '../lib/rules';
import { APP_BUILT_AT, APP_VERSION, formatBuildTime } from '../lib/version';

const SERIES: Series[] = ['kai', 'magnakai', 'grandmaster', 'neworder'];

export function Library({ onOpen }: { onOpen: (code: string) => void }) {
  const [cached, setCached] = useState<Set<string>>(new Set());
  const [tick, setTick] = useState(0);
  const [msg, setMsg] = useState<string>();
  const [backupMsg, setBackupMsg] = useState<string>();

  useEffect(() => {
    storedBooks(BOOKS.map((b) => b.code)).then(setCached);
  }, [tick]);

  const importFiles = async (files: FileList | null) => {
    const done: string[] = [];
    const failed: string[] = [];
    for (const f of Array.from(files ?? [])) {
      const html = unwrapSavedPage(await f.text());
      const book = bookFromHtml(html);
      try {
        if (!book) throw new Error();
        await storeBook(book.code, html);
        done.push(`${book.number}. ${book.title}`);
      } catch {
        failed.push(f.name);
      }
    }
    setMsg([done.length && `Imported: ${done.join(', ')}.`, failed.length && `Not recognised as a Lone Wolf book: ${failed.join(', ')}.`].filter(Boolean).join(' '));
    setTick((t) => t + 1);
    if (done.length) void requestPersistentStorage();
  };

  const backup = async () => {
    const b = createBackup();
    const n = Object.keys(b.saves).length;
    if (!n) {
      setBackupMsg('There is no progress to back up yet.');
      return;
    }
    const how = await saveBackupFile(b);
    setBackupMsg(how === 'cancelled' ? undefined : `Backed up progress for ${n} book${n > 1 ? 's' : ''}.`);
  };

  const restore = async (file: File | undefined) => {
    if (!file) return;
    try {
      const b = parseBackup(await file.text());
      const codes = Object.keys(b.saves);
      if (!codes.length) throw new Error('That backup contains no progress.');
      const names = codes.map((c) => BOOKS.find((x) => x.code === c)!.number).sort((a, z) => a - z).join(', ');
      if (!confirm(`Restore progress for book${codes.length > 1 ? 's' : ''} ${names}? Current progress for ${codes.length > 1 ? 'those books' : 'that book'} will be replaced.`)) return;
      restoreBackup(b);
      setBackupMsg(`Restored progress for book${codes.length > 1 ? 's' : ''} ${names}.`);
      setTick((t) => t + 1);
    } catch (e) {
      setBackupMsg(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="library">
      <header>
        <h1>Lone Wolf Reader</h1>
        <p className="hint">
          The Lone Wolf gamebooks by Joe Dever, from <a href="https://www.projectaon.org/" target="_blank" rel="noreferrer">Project Aon</a>.
          Books are stored on this device when you first open them, and then work offline.
        </p>
        <label className="file-button">
          Import book files…
          <input type="file" multiple onChange={(e) => importFiles(e.target.files)} />
        </label>
        {msg && <p className="hint">{msg}</p>}
      </header>
      {SERIES.map((series) => (
        <section key={series}>
          <h2>{RULES[series].label} series</h2>
          <div className="book-grid">
            {BOOKS.filter((b) => b.series === series).map((b) => {
              const s = loadSave(b.code);
              const num = s && sectionNumber(s.section);
              const status = s?.completed ? 'Completed' : num !== undefined ? `At §${num}` : s?.setupDone ? 'Started' : '';
              return (
                <div key={b.code} className={`book-card ${s?.completed ? 'completed' : ''}`}>
                  <button type="button" className="book-open" onClick={() => onOpen(b.code)}>
                    <span className="book-num">{b.number}</span>
                    <span className="book-text-col">
                      <span className="book-title">{b.title}</span>
                      {(status || s?.character || cached.has(b.code)) && (
                        <span className="book-status">
                          {status}
                          {s?.character && `${status ? ' · ' : ''}CS ${s.character.combatSkill} EP ${s.character.endurance}/${s.character.maxEndurance}`}
                          {cached.has(b.code) && <span title="Stored on this device" className="dl">{status || s?.character ? ' · ' : ''}✓ on device</span>}
                        </span>
                      )}
                    </span>
                  </button>
                  {s && (
                    <button type="button" className="icon" title="Delete progress for this book"
                      onClick={() => { if (confirm(`Delete all progress and bookmarks for ${b.title}?`)) { deleteSave(b.code); setTick((t) => t + 1); } }}>
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <section className="backup">
        <h2>Your progress</h2>
        <p className="hint">
          Characters, positions and bookmarks are saved on this device. Keep a backup file to protect them
          or move them to another phone. Books aren't included; import them again from Project Aon.
        </p>
        <div className="backup-actions">
          <button type="button" onClick={backup}>Back up progress</button>
          <label className="file-button secondary">
            Restore from backup…
            <input type="file" onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </div>
        {backupMsg && <p className="hint">{backupMsg}</p>}
      </section>
      <footer className="hint">
        App updated {formatBuildTime(APP_BUILT_AT)} (version {APP_VERSION.split('-')[0]}).{' '}
        Lone Wolf text and illustrations © Joe Dever and the illustrators, distributed by Project Aon under the
        {' '}<a href="https://www.projectaon.org/en/Main/License" target="_blank" rel="noreferrer">Project Aon License</a>.
      </footer>
    </div>
  );
}
