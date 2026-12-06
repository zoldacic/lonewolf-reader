import type { Character } from '../lib/character';
import { backpackCount, skilledWeaponIn } from '../lib/character';
import { eatFood, healingFoods } from '../lib/food';
import { RULES, WEAPONS } from '../lib/rules';
import { ListEditor } from './ListEditor';
import { DisciplinePicker } from './DisciplinePicker';

interface Props {
  character: Character;
  onChange: (c: Character) => void;
  /** Discipline descriptions from the book. */
  disciplineInfo?: Map<string, Element>;
  bookCode: string;
}

function Stepper({ label, value, onChange, min = 0, max }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number;
}) {
  const clamp = (v: number) => Math.max(min, max === undefined ? v : Math.min(max, v));
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" aria-label={`Decrease ${label}`} onClick={() => onChange(clamp(value - 1))}>−</button>
      <input type="number" aria-label={label} value={value} onChange={(e) => onChange(clamp(Number(e.target.value) || 0))} />
      <button type="button" aria-label={`Increase ${label}`} onClick={() => onChange(clamp(value + 1))}>+</button>
    </div>
  );
}

export function ActionChart({ character: c, onChange, disciplineInfo, bookCode }: Props) {
  const r = RULES[c.series];
  const set = <K extends keyof Character>(k: K, v: Character[K]) => onChange({ ...c, [k]: v });
  const bp = backpackCount(c);
  const ws = r.weaponskill && c.disciplines.includes(r.weaponskill.name) ? r.weaponskill : undefined;
  const skilled = ws ? skilledWeaponIn(c) : undefined;
  return (
    <div className="panel action-chart">
      <h2>Action Chart <small>({r.label})</small></h2>
      <div className="stats">
        <Stepper label="Combat Skill" value={c.combatSkill} onChange={(v) => set('combatSkill', v)} />
        <Stepper label="Endurance" value={c.endurance} max={c.maxEndurance} onChange={(v) => set('endurance', v)} />
        <Stepper label="Max Endurance" value={c.maxEndurance} min={1} onChange={(v) => onChange({ ...c, maxEndurance: v, endurance: Math.min(c.endurance, v) })} />
        <Stepper label="Gold Crowns" value={c.gold} max={r.maxGold} onChange={(v) => set('gold', v)} />
        <Stepper label="Meals" value={c.meals} onChange={(v) => set('meals', v)} />
      </div>
      <div className="ep-bar" title={`${c.endurance} / ${c.maxEndurance}`}>
        <div style={{ width: `${Math.round((100 * c.endurance) / Math.max(1, c.maxEndurance))}%` }} />
      </div>

      <ListEditor label="Weapons" items={c.weapons} max={r.maxWeapons} suggestions={WEAPONS} onChange={(v) => set('weapons', v)} />
      {ws && (
        <p className={`weaponskill-note ${skilled ? 'on' : ''}`}>
          {skilled
            ? <>⚔ {ws.name}: <b>+{ws.bonus}</b> Combat Skill with your {skilled}</>
            : c.skilledWeapons.length
              ? <>{ws.name} in {c.skilledWeapons.join(', ')}: none of your weapons, so no bonus</>
              : <>{ws.name}: choose your weapon below</>}
        </p>
      )}
      <div className="list-head">
        <span>Backpack (incl. meals)</span>
        <span className={c.noBackpack ? 'warn' : bp > r.maxBackpack ? 'warn' : 'muted'}>{c.noBackpack ? 'No Backpack' : `${bp}/${r.maxBackpack}`}</span>
      </div>
      <label className="has-backpack">
        <input type="checkbox" checked={!c.noBackpack} onChange={(ev) => onChange({ ...c, noBackpack: ev.target.checked ? undefined : true })} />
        I have a Backpack
      </label>
      <ListEditor label="Backpack items" items={c.backpack} onChange={(v) => set('backpack', v)} />
      {/* "Laumspur may also be consumed at any other time to restore 3 ENDURANCE points." */}
      {[...new Map(healingFoods(c).map((f) => [f.item, f])).values()].map((f) => (
        <button key={f.item} type="button" className="eat-food" disabled={c.endurance >= c.maxEndurance}
          title={c.endurance >= c.maxEndurance ? 'Your ENDURANCE is already at its maximum' : undefined}
          onClick={() => onChange(eatFood(c, f).character)}>
          🌿 Eat {f.item} <small>(+{f.heal} ENDURANCE)</small>
        </button>
      ))}
      <ListEditor label="Special Items" items={c.specialItems} onChange={(v) => set('specialItems', v)} />

      <div className="list-editor">
        <div className="list-head"><span>Disciplines</span><span className="muted">{c.disciplines.length}</span></div>
        <DisciplinePicker
          disciplines={r.disciplines}
          selected={c.disciplines}
          onToggle={(d) => set('disciplines', c.disciplines.includes(d) ? c.disciplines.filter((x) => x !== d) : [...c.disciplines, d])}
          info={disciplineInfo}
          bookCode={bookCode}
        />
        {c.previousDisciplines.length > 0 && (
          <p className="hint">Earlier disciplines: {c.previousDisciplines.join(', ')}</p>
        )}
      </div>

      {r.weaponskill && c.disciplines.includes(r.weaponskill.name) && (
        <ListEditor label={`${r.weaponskill.name} weapons`} items={c.skilledWeapons} suggestions={WEAPONS} onChange={(v) => set('skilledWeapons', v)} />
      )}
      <label className="notes">
        <span>Notes</span>
        <textarea value={c.notes} rows={4} onChange={(e) => set('notes', e.target.value)} />
      </label>
    </div>
  );
}
