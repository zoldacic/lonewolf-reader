import { useEffect, useState } from 'react';
import { BOOKS, type Series } from '../lib/books';
import { isBookCached } from '../lib/aon';
import { sectionNumber } from '../lib/gamebook';
import { deleteSave, loadSave } from '../lib/storage';
import { RULES } from '../lib/rules';

const SERIES: Series[] = ['kai', 'magnakai', 'grandmaster', 'neworder'];

export function Library({ onOpen }: { onOpen: (code: string) => void }) {
  const [cached, setCached] = useState<Set<string>>(new Set());
  const [, setTick] = useState(0);

  useEffect(() => {
    Promise.all(BOOKS.map(async (b) => [b.code, await isBookCached(b.code)] as const)).then((r) =>
      setCached(new Set(r.filter(([, c]) => c).map(([code]) => code))),
    );
  }, []);

  return (
    <div className="library">
      <header>
        <h1>Lone Wolf Reader</h1>
        <p className="hint">
          The Lone Wolf gamebooks by Joe Dever, from <a href="https://www.projectaon.org/" target="_blank" rel="noreferrer">Project Aon</a>.
          Books are downloaded when you first open them and kept in your browser.
        </p>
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
                    <span className="book-title">{b.title}</span>
                    <span className="book-status">
                      {status}
                      {s?.character && ` · CS ${s.character.combatSkill} EP ${s.character.endurance}/${s.character.maxEndurance}`}
                      {cached.has(b.code) && <span title="Downloaded" className="dl"> ⬇</span>}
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
      <footer className="hint">
        Lone Wolf text and illustrations © Joe Dever and the illustrators, distributed by Project Aon under the
        {' '}<a href="https://www.projectaon.org/en/Main/License" target="_blank" rel="noreferrer">Project Aon License</a>.
      </footer>
    </div>
  );
}
