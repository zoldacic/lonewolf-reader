import { useState } from 'react';

interface Props {
  label: string;
  items: string[];
  max?: number;
  suggestions?: string[];
  onChange: (items: string[]) => void;
}

export function ListEditor({ label, items, max, suggestions, onChange }: Props) {
  const [draft, setDraft] = useState('');
  const listId = `sugg-${label.replace(/\W/g, '')}`;
  const add = () => {
    const v = draft.trim();
    if (!v) return;
    onChange([...items, v]);
    setDraft('');
  };
  const over = max !== undefined && items.length > max;
  // Several of the same thing are one line with a count: "Laumspur ×2".
  const groups = [...items.reduce((m, it) => m.set(it, (m.get(it) ?? 0) + 1), new Map<string, number>())];
  const removeOne = (it: string) => {
    const i = items.lastIndexOf(it);
    onChange(items.filter((_, j) => j !== i));
  };
  return (
    <div className="list-editor">
      <div className="list-head">
        <span>{label}</span>
        {max !== undefined && <span className={over ? 'warn' : 'muted'}>{items.length}/{max}</span>}
      </div>
      <ul>
        {groups.map(([it, n]) => (
          <li key={it}>
            <span>{it}{n > 1 && <b className="item-count"> ×{n}</b>}</span>
            <span className="item-buttons">
              {n > 1 && <button type="button" className="icon" title="Add one more" onClick={() => onChange([...items, it])}>+</button>}
              <button type="button" className="icon" title={n > 1 ? 'Remove one' : 'Remove'} onClick={() => removeOne(it)}>{n > 1 ? '−' : '×'}</button>
            </span>
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => { e.preventDefault(); add(); }} className="list-add">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add…" list={suggestions ? listId : undefined} />
        {suggestions && (
          <datalist id={listId}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
        )}
        <button type="submit">+</button>
      </form>
    </div>
  );
}
