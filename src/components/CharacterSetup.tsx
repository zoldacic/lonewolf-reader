import { useMemo, useState } from 'react';
import type { BookInfo } from '../lib/books';
import { BOOK1_FINDS, backpackCount, carryOver, disciplinesToPick, newCharacter, rollStats, withBook1Equipment, type Character } from '../lib/character';
import { randomNumber } from '../lib/random';
import { RULES, WEAPONSKILL_TABLE } from '../lib/rules';
import { DisciplinePicker } from './DisciplinePicker';
import { withEquipment, type BookEquipment } from '../lib/equipment';

interface Props {
  book: BookInfo;
  /** Character from the previous book's save, if any. */
  previous?: { book: BookInfo; character: Character };
  onDone: (c: Character | undefined) => void;
  onCancel: () => void;
  /** Discipline descriptions from the book. */
  disciplineInfo?: Map<string, Element>;
  /** The book's starting equipment (Books 2 onwards). */
  equipment?: BookEquipment;
}

export function CharacterSetup({ book, previous, onDone, onCancel, disciplineInfo, equipment }: Props) {
  const rules = RULES[book.series];
  const [mode, setMode] = useState<'new' | 'carry'>(previous ? 'carry' : 'new');
  const [stats, setStats] = useState(() => rollStats(book.series));
  const [equip, setEquip] = useState(() => ({ gold: randomNumber(), find: randomNumber() }));
  const book1 = book.number === 1 && mode === 'new';
  const eq = book.number > 1 ? equipment : undefined;
  const [goldRoll, setGoldRoll] = useState(() => randomNumber());
  const [chosen, setChosen] = useState<number[]>([]);
  const toggleItem = (i: number) =>
    setChosen((p) => (p.includes(i) ? p.filter((x) => x !== i) : !eq?.choose || p.length < eq.choose ? [...p, i] : p));
  const base = useMemo(
    () => (mode === 'carry' && previous ? carryOver(previous.character, book.series) : newCharacter(book.series, stats.combatSkill, stats.endurance)),
    [mode, previous, book.series, stats],
  );
  const toPick = disciplinesToPick(base, book.series, mode === 'carry');
  const [picked, setPicked] = useState<string[]>([]);
  const [skilled, setSkilled] = useState<string>('');

  const available = rules.disciplines.filter((d) => !base.disciplines.includes(d));
  const wsName = rules.weaponskill?.name;
  const needsWeapon = book.series === 'kai' && !!wsName && picked.includes(wsName) && base.skilledWeapons.length === 0;

  const toggle = (d: string) =>
    setPicked((p) => (p.includes(d) ? p.filter((x) => x !== d) : p.length < toPick ? [...p, d] : p));

  const finish = () => {
    let c: Character = {
      ...(book1 ? withBook1Equipment(base, equip.gold, equip.find) : base),
      disciplines: [...base.disciplines, ...picked],
      skilledWeapons: needsWeapon && skilled ? [skilled] : base.skilledWeapons,
    };
    if (eq) c = withEquipment(c, eq, chosen, goldRoll);
    onDone(c);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal setup">
        <h2>Prepare for {book.title}</h2>
        {previous && (
          <div className="tabs">
            <button type="button" className={mode === 'carry' ? 'on' : ''} onClick={() => { setMode('carry'); setPicked([]); }}>
              Continue from book {previous.book.number}
            </button>
            <button type="button" className={mode === 'new' ? 'on' : ''} onClick={() => { setMode('new'); setPicked([]); }}>
              New character
            </button>
          </div>
        )}

        {mode === 'new' ? (
          <div className="stat-roll">
            <div className="stat-roll-fields">
              <label>
                <span>Combat Skill</span>
                <input type="number" value={stats.combatSkill} onChange={(e) => setStats({ ...stats, combatSkill: Number(e.target.value) || 0 })} />
                <small>{rules.baseCombatSkill} + random number</small>
              </label>
              <label>
                <span>Endurance</span>
                <input type="number" value={stats.endurance} onChange={(e) => setStats({ ...stats, endurance: Number(e.target.value) || 0 })} />
                <small>{rules.baseEndurance} + random number</small>
              </label>
            </div>
            <button type="button" className="stat-roll-button" onClick={() => setStats(rollStats(book.series))}>
              🎲 Roll both again
            </button>
            <p className="hint">Or type in numbers you rolled yourself.</p>
          </div>
        ) : null}
        {book1 && (
          <div className="stat-roll equipment">
            <b>Equipment</b>
            <p>
              An Axe, 1 Meal, the Map of Sommerlund and <b>{equip.gold} Gold Crown{equip.gold === 1 ? '' : 's'}</b>. In the ruins you find:{' '}
              <b>{BOOK1_FINDS[equip.find].item}</b>
              {BOOK1_FINDS[equip.find].endurance ? ` (+${BOOK1_FINDS[equip.find].endurance} Endurance)` : ''}.
            </p>
            <button type="button" className="stat-roll-button" onClick={() => setEquip({ gold: randomNumber(), find: randomNumber() })}>
              🎲 Roll gold and find again
            </button>
          </div>
        )}
        {mode !== 'new' && (
          <p>
            Combat Skill {base.combatSkill}, Endurance restored to {base.maxEndurance}. Items, gold and disciplines are kept.
            {previous && previous.character.series !== book.series && ` You are entering the ${rules.label} series: earlier disciplines are kept aside.`}
          </p>
        )}

        {toPick > 0 && (
          <>
            <h3>Choose {toPick} {rules.label} discipline{toPick > 1 ? 's' : ''} ({picked.length}/{toPick})</h3>
            <p className="hint">Tap <span className="info-icon small" aria-hidden="true">i</span> to read what a discipline does.</p>
            <DisciplinePicker disciplines={available} selected={picked} onToggle={toggle} info={disciplineInfo} bookCode={book.code} />
          </>
        )}

        {needsWeapon && (
          <div className="roll">
            <p>Weaponskill: your weapon is chosen from the Random Number Table.</p>
            <button type="button" onClick={() => setSkilled(WEAPONSKILL_TABLE[randomNumber()])}>Pick weapon</button>
            {skilled && <b>{skilled}</b>}
          </div>
        )}

        {eq && (
          <div className="stat-roll equipment">
            <b>Equipment</b>
            {eq.given.length > 0 && <p>You are given: {eq.given.map((g) => g.name).join(', ')}.</p>}
            {eq.goldBase !== undefined && (
              <div className="equip-gold">
                <span>
                  <b>{goldRoll + eq.goldBase} Gold Crowns</b> <small>(random number {goldRoll} + {eq.goldBase})</small>
                  {mode === 'carry' && previous && previous.character.gold > 0 && <small> added to your {previous.character.gold}, at most 50</small>}
                </span>
                <button type="button" className="stat-roll-button" onClick={() => setGoldRoll(randomNumber())}>🎲 Roll again</button>
              </div>
            )}
            {eq.options.length > 0 && (
              <>
                <p className="equip-choose">
                  Choose {eq.choose ? `${eq.choose}` : 'any'} ({chosen.length}{eq.choose ? `/${eq.choose}` : ''})
                  {mode === 'carry' && <small> — added to what you already carry</small>}
                </p>
                <ul className="equip-options">
                  {eq.options.map((o, i) => (
                    <li key={i}>
                      <label className={!chosen.includes(i) && eq.choose > 0 && chosen.length >= eq.choose ? 'full' : ''}>
                        <input type="checkbox" checked={chosen.includes(i)} onChange={() => toggleItem(i)} />
                        <span>
                          {o.count > 1 ? `${o.count} ` : ''}{o.name}{o.slot === 'meals' && !/Meal|Ration/i.test(o.name) ? ' (Meals)' : ''}
                          <small> {o.slot === 'weapons' ? 'Weapon' : o.slot === 'specialItems' ? 'Special Item' : o.slot === 'meals' ? '' : 'Backpack'}{o.endurance ? ` · +${o.endurance} Endurance` : ''}</small>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {(() => {
              const after = withEquipment(base, eq, chosen, goldRoll);
              const weapons = after.weapons.length;
              const packed = backpackCount(after);
              return <>
                {weapons > rules.maxWeapons && <p className="hint warn">That makes {weapons} Weapons, but you can carry only {rules.maxWeapons}: drop the extra on the Action Chart.</p>}
                {packed > rules.maxBackpack && <p className="hint warn">That makes {packed} Backpack Items (Meals included), but the Backpack holds only {rules.maxBackpack}: drop the extra on the Action Chart.</p>}
              </>;
            })()}
          </div>
        )}
        {!eq && !book1 && <p className="hint">Add your starting equipment on the Action Chart after reading the book's Equipment section.</p>}
        <div className="modal-actions">
          <button type="button" onClick={onCancel}>Cancel</button>
          <button type="button" className="primary" disabled={picked.length < toPick || (needsWeapon && !skilled)} onClick={finish}>
            Start
          </button>
        </div>

      </div>
    </div>
  );
}
