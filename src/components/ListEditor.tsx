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
  return (
    <div className="list-editor">
      <div className="list-head">
        <span>{label}</span>
        {max !== undefined && <span className={over ? 'warn' : 'muted'}>{items.length}/{max}</span>}
      </div>
      <ul>
        {items.map((it, i) => (
          <li key={i}>
            <span>{it}</span>
            <button type="button" className="icon" title="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}>×</button>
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
