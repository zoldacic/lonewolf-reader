import { useState } from 'react';
import { BookContent, type RenderContext } from './BookContent';

interface Props {
  disciplines: string[];
  selected: string[];
  onToggle: (name: string) => void;
  /** Descriptions from the book, by discipline name. */
  info?: Map<string, Element>;
  bookCode: string;
  /** Disciplines that can't be toggled (e.g. already known). */
  locked?: string[];
}

const noop = () => {};

export function DisciplinePicker({ disciplines, selected, onToggle, info, bookCode, locked = [] }: Props) {
  const [open, setOpen] = useState<string>();
  const ctx: RenderContext = { bookCode, onNavigate: noop, onFight: noop, visited: new Set(), inertLinks: true };
  const shown = open && info?.get(open);
  return (
    <div className="discipline-picker">
      <ul className="discipline-list">
        {disciplines.map((d) => {
          const on = selected.includes(d) || locked.includes(d);
          return (
            <li key={d} className={`${on ? 'on' : ''} ${open === d ? 'open' : ''}`}>
              <label className="discipline-name">
                <input type="checkbox" checked={on} disabled={locked.includes(d)} onChange={() => onToggle(d)} />
                <span>{d}</span>
              </label>
              {info?.has(d) && (
                <button
                  type="button"
                  className="info-button"
                  aria-expanded={open === d}
                  aria-label={`About ${d}`}
                  onClick={() => setOpen(open === d ? undefined : d)}
                >
                  <span className="info-icon" aria-hidden="true">i</span>
                </button>
              )}
              {open === d && shown && (
                <div className="discipline-info">
                  <BookContent section={shown} ctx={ctx} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
