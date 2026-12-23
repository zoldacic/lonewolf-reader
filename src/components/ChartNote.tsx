import { useEffect, useRef, useState } from 'react';
import { eatFood, healingFoods } from '../lib/food';
import type { Character } from '../lib/character';
import { applyEffect, describe, enduranceCheck, huntingDiscipline, isApplied, needsBackpack, type ChartEffect } from '../lib/chartnotes';
import { bans, type HuntingBan } from '../lib/hunting';
import { RULES } from '../lib/rules';
import { backpackCount } from '../lib/character';
import type { NoteState } from '../lib/storage';

interface Props {
  effects: ChartEffect[];
  character: Character;
  onChange: (c: Character) => void;
  /** Shows a button that opens the Action Chart, for changes the app can't make itself. */
  onOpenChart?: () => void;
  /** Opens the Action Chart from the warning when you carry too many Weapons. */
  onFixChart?: () => void;
  /** A ban on Hunting for food set earlier in the book and not yet lifted. */
  huntingBan?: HuntingBan;
  /** The section just before this one fed you: its number. */
  fedAt?: string;
  /** The buttons pressed when this section was last left, restored on coming Back or forward to it. */
  saved?: NoteState;
  onSave?: (state: NoteState) => void;
}

/** The inverse of an optional change, for taking it back. */
function undo(c: Character, e: ChartEffect): Character {
  if (e.kind === 'endurance') return applyEffect(c, { ...e, delta: -e.delta });
  if (e.kind === 'gold') return applyEffect(c, { ...e, delta: -e.delta });
  if (e.kind === 'note') return { ...c, notes: (c.notes ?? '').split('\n').filter((l) => l.trim() !== e.text).join('\n') };
  if (e.kind === 'add') {
    if (e.item === 'Backpack') return { ...c, noBackpack: true, gold: c.gold + (e.price ?? 0) };
    if (e.slot === 'meals') return { ...c, meals: Math.max(0, c.meals - (e.count ?? 1)) };
    let out = c;
    for (let i = 0; i < (e.count ?? 1); i++) out = applyEffect(out, { kind: 'remove', item: e.item, optional: true });
    // A bought thing given back: the price too.
    return e.price ? { ...out, gold: out.gold + e.price } : out;
  }
  return c;
}

/** Under a paragraph that changes the Action Chart: what was done, and buttons for what the reader may choose. */
export function ChartNote({ effects, character, onChange, onOpenChart, onFixChart, huntingBan, fedAt, saved, onSave }: Props) {
  const [taken, setTaken] = useState<Set<number>>(() => new Set(saved?.taken));
  const [takenAs, setTakenAs] = useState<Map<number, 'eat' | 'lose' | 'herb'>>(() => new Map((saved?.as ?? []) as [number, 'eat' | 'lose' | 'herb'][]));
  // The chart before a loss the reader made, for taking it back; and the items chosen to lose.
  const before = useRef(new Map<number, Character>(saved?.before));
  const [dropped, setDropped] = useState<Map<number, string[]>>(() => new Map(saved?.dropped));
  // Laumspur eaten for a Meal: which entry, and the ENDURANCE it gave (to take back).
  const [herbs, setHerbs] = useState<Map<number, { item: string; healed: number }>>(() => new Map(saved?.herbs));
  // Kept with the section, so Back and forward again show what was done (and don't offer it twice).
  useEffect(() => {
    if (!onSave) return;
    const state: NoteState = { taken: [...taken], as: [...takenAs], before: [...before.current], dropped: [...dropped], herbs: [...herbs] };
    const empty = !state.taken.length && !state.dropped!.length && !state.herbs!.length;
    if (empty && !saved) return;
    if (JSON.stringify(state) !== JSON.stringify(saved)) onSave(state);
  }, [taken, takenAs, dropped, herbs]); // eslint-disable-line react-hooks/exhaustive-deps
  // A change made on arrival that isn't on the chart (e.g. the page was opened from a bookmark) is offered instead.
  const missing = (e: ChartEffect) => (e.kind === 'remove' || (e.kind === 'add' && e.slot !== 'meals')) && !isApplied(character, e);
  // A conditional ENDURANCE change ("Unless you possess Healing, lose 2") was applied on arrival if the
  // condition held, and skipped if not; one that can't be judged (an item, with nothing on the chart) is offered.
  const [checks] = useState(() => effects.map((e) => enduranceCheck(e, character)));
  const [offered] = useState(() => new Set(effects.flatMap((e, i) => (!e.optional && (missing(e) || (e.kind === 'endurance' && e.cond && !checks[i])) ? [i] : []))));
  const auto = effects.flatMap((e, i) => (!e.optional && !offered.has(i) ? [{ e, check: checks[i] }] : []));
  const meals = effects.flatMap((e, i) => (e.kind === 'meal' ? [[e, i] as const] : []));
  const optional = effects.map((e, i) => [e, i] as const).filter(([e, i]) => e.kind !== 'meal' && !(e.kind === 'drop' && e.at === undefined) && (e.optional || offered.has(i)));
  const choices = effects.flatMap((e, i) => (e.kind === 'drop' && e.at === undefined ? [[e, i] as const] : []));
  const discipline = huntingDiscipline(character);
  // "...on your journey through the Wildlands": still in force from an earlier section.
  const banned = bans(huntingBan, discipline);
  const hunter = banned ? undefined : discipline;
  const maxWeapons = RULES[character.series].maxWeapons;
  const tooMany = character.weapons.length > maxWeapons && effects.some((e) => e.kind === 'add' && e.slot === 'weapons' && isApplied(character, e));
  // Backpack Items and Meals share the Backpack's space.
  const maxBackpack = RULES[character.series].maxBackpack;
  const packed = backpackCount(character);
  const tooFull = packed > maxBackpack && effects.some((e, i) => e.kind === 'add' && (e.slot === 'backpack'
    ? isApplied(character, e) : e.slot === 'meals' && (taken.has(i) || (!e.optional && !offered.has(i)))));
  return (
    <div className="chart-note">
      {auto.length > 0 && (
        <p className="chart-done" title="Done for you when you arrived. Back undoes it.">
          📜 Action Chart: {auto.map(({ e, check }) => (check
            ? check.met ? `${describe(e)} (${check.label})` : `no ${describe(e).replace(/^[+−-]\s*/, "")} (${check.label.replace(/^\w/, (x) => x.toLowerCase())})`
            : describe(e))).join(' · ')}
        </p>
      )}
      {meals.map(([e, i]) => {
        if (e.hunting && hunter) {
          return <p key={i} className="chart-done">🏹 {hunter}: you find food, so you needn’t eat a Meal.</p>;
        }
        if (e.unlessFed && fedAt) {
          return <p key={i} className="chart-done">🍖 You have just eaten (section {fedAt}), so you lose no ENDURANCE.</p>;
        }
        const eaten = taken.has(i) && takenAs.get(i) === 'eat';
        const lost = taken.has(i) && takenAs.get(i) === 'lose';
        const herbEaten = taken.has(i) && takenAs.get(i) === 'herb';
        const choose = (how: 'eat' | 'lose') => {
          // Paying for a Meal ("which will cost you 1 Gold Crown") or going hungry.
          const change: ChartEffect = e.price ? { kind: 'gold', delta: -e.price, optional: true } : { kind: 'endurance', delta: -e.loss, optional: true };
          if (taken.has(i)) {
            if (takenAs.get(i) !== how) return;
            onChange(how === 'eat' ? { ...character, meals: character.meals + e.count } : undo(character, change));
            setTaken((t) => { const n = new Set(t); n.delete(i); return n; });
            return;
          }
          onChange(how === 'eat' ? { ...character, meals: character.meals - e.count } : applyEffect(character, change));
          setTakenAs((m) => new Map(m).set(i, how));
          setTaken((t) => new Set(t).add(i));
        };
        // Laumspur fulfils the Meal and heals too.
        const food = e.count === 1 ? healingFoods(character)[0] : undefined;
        const ateHerb = herbs.get(i);
        const chooseHerb = () => {
          if (taken.has(i)) {
            if (!ateHerb) return;
            onChange({ ...character, backpack: [...character.backpack, ateHerb.item], endurance: character.endurance - ateHerb.healed });
            setHerbs((m) => { const n = new Map(m); n.delete(i); return n; });
            setTaken((t) => { const n = new Set(t); n.delete(i); return n; });
            return;
          }
          if (!food) return;
          const r = eatFood(character, food);
          onChange(r.character);
          setHerbs((m) => new Map(m).set(i, { item: food.item, healed: r.healed }));
          setTakenAs((m) => new Map(m).set(i, 'herb'));
          setTaken((t) => new Set(t).add(i));
        };
        const canEat = character.meals >= e.count;
        return (
          <div key={i} className="chart-offers meal-offer">
            {e.hunting && banned && huntingBan && (
              <p className="hunting-ban" title={huntingBan.text}>🏹 No {discipline} here: since section {huntingBan.section.replace(/^sect/, '')}, “{huntingBan.text.replace(/,\s+(?:as|for|since|because)\b.*$/, '').replace(/\.$/, '')}”.</p>
            )}
            {(food || herbEaten) && (
              <button type="button" className={herbEaten ? 'done' : ''} disabled={taken.has(i) && !herbEaten} onClick={chooseHerb} title={herbEaten ? 'Tap to take it back' : 'Counts as your Meal and restores ENDURANCE'}>
                {herbEaten ? `✓ Ate ${ateHerb?.item}` : `🌿 Eat ${food!.item}`} <small>(+{herbEaten ? ateHerb?.healed : food!.heal} ENDURANCE)</small>
              </button>
            )}
            {(canEat || eaten) && (
              <button type="button" className={eaten ? 'done' : ''} disabled={lost || herbEaten} onClick={() => choose('eat')} title={eaten ? 'Tap to take it back' : undefined}>
                {eaten ? '✓ Ate' : '🍞 Eat'} {e.count > 1 ? `${e.count} Meals` : 'a Meal'} <small>({character.meals} left)</small>
              </button>
            )}
            {e.price ? (
              <button type="button" className={lost ? 'done' : ''} disabled={eaten || herbEaten || (!lost && character.gold < e.price)} onClick={() => choose('lose')}
                title={lost ? 'Tap to take it back' : character.gold < e.price ? `You have only ${character.gold} Gold Crowns` : undefined}>
                {lost ? '✓ Paid' : '− Pay'} {e.price} Gold Crown{e.price === 1 ? '' : 's'} for a Meal{!canEat && !eaten && <small> (no {e.count > 1 ? `${e.count} Meals` : 'Meal'} of your own)</small>}
              </button>
            ) : (
              <button type="button" className={lost ? 'done' : ''} disabled={eaten || herbEaten} onClick={() => choose('lose')} title={lost ? 'Tap to take it back' : undefined}>
                {lost ? '✓ Lost' : '− Lose'} {e.loss} ENDURANCE{!canEat && !eaten && <small> (no {e.count > 1 ? `${e.count} Meals` : 'Meal'} to eat{e.hunting && !discipline ? ', and no Hunting' : ''})</small>}
              </button>
            )}
          </div>
        );
      })}
      {choices.map(([e, i]) => {
        if (e.kind !== 'drop') return null;
        const gone = dropped.get(i) ?? [];
        const what = describe(e).replace(/^− \d+ /, '').replace(/ of your choice$/, '').replace(/s$/, '');
        const left = character[e.slot];
        const setGone = (g: string[]) => setDropped((m) => new Map(m).set(i, g));
        return (
          <div key={i} className="chart-offers drop-picker">
            <span className="drop-title">{gone.length < e.count ? `Choose ${e.count - gone.length === 1 ? 'a' : e.count - gone.length} ${what}${e.count - gone.length > 1 ? 's' : ''} to lose:` : `✓ Lost:`}</span>
            {gone.map((item, k) => (
              <button key={`g${k}`} type="button" className="done" title="Tap to put it back" onClick={() => {
                onChange({ ...character, [e.slot]: [...character[e.slot], item] });
                setGone(gone.filter((_, j) => j !== k));
              }}>↩ {item}</button>
            ))}
            {gone.length < e.count && left.map((item, k) => (
              <button key={k} type="button" onClick={() => {
                onChange({ ...character, [e.slot]: left.filter((_, j) => j !== k) });
                setGone([...gone, item]);
              }}>− {item}</button>
            ))}
            {gone.length < e.count && !left.length && <small>You have none to lose.</small>}
          </div>
        );
      })}
      {(optional.length > 0 || onOpenChart) && (
        <div className="chart-offers">
          {optional.map(([e, i]) => {
            // One of several alike ("2 Spears") is only done once this button took it.
            // A second Sword or Rope is yours to take: only Special Items (and the Backpack itself) are one of a kind.
            const another = e.kind === 'add' && (e.slot === 'weapons' || e.slot === 'backpack') && e.item !== 'Backpack' && !e.each;
            const apply: ChartEffect = another && e.kind === 'add' ? { ...e, each: [1, 1] } : e;
            const done = taken.has(i) || (e.kind === 'remove' || (e.kind === 'add' && e.slot !== 'meals' && !e.each && !another)) && isApplied(character, e);
            const haveOne = another && !done && isApplied(character, e);
            const label = e.kind === 'add' ? (e.slot === 'meals' ? `${done ? 'Took' : 'Take'} ${(e.count ?? 1) > 1 ? `${e.count} Meals` : 'a Meal'}` : `${e.price ? (done ? (taken.has(i) ? 'Bought' : 'Have') : 'Buy') : done ? 'Took' : 'Take'} ${e.count && e.count > 1 ? `${e.count} × ` : ''}${e.item}${e.each ? ` · ${e.each[0]} of ${e.each[1]}` : ''}`)
              : e.kind === 'remove' ? `${done ? 'Erased' : 'Erase'} ${e.item}`
              : e.kind === 'endurance' ? `${e.delta > 0 ? (done ? 'Restored' : 'Restore') : (done ? 'Lost' : 'Lose')} ${describe(e).slice(1).replace(/^ENDURANCE restored to full$/, 'all ENDURANCE')}`
              : e.kind === 'meal' ? ''
              : e.kind === 'clear' ? `${done ? 'Lost' : 'Lose'} ${e.slot === 'gold' ? 'all your Gold Crowns' : e.slot === 'backpack' ? 'your Backpack and everything in it' : 'all your Weapons'}`
              : e.kind === 'drop' ? `${done ? 'Lost' : 'Lose'} ${describe(e).replace(/^− /, '')}`
              : e.kind === 'sell' ? `${done ? 'Sold' : 'Sell'} ${e.item}`
              : e.kind === 'note' ? `${done ? 'Noted' : 'Note'}: ${e.text}`
              : `${e.delta > 0 ? (done ? 'Took' : 'Take') : (done ? 'Paid' : 'Pay')} ${describe(e).slice(1)}`;
            // Can't buy it without the price.
            const short = !done && e.kind === 'add' && !!e.price && !e.priceUpTo && character.gold < e.price;
            const noPack = !done && needsBackpack(character, e);
            // Only what you have can be sold.
            const noneToSell = !done && e.kind === 'sell' && applyEffect(character, e) === character;
            // Undoing a sale pays the price back.
            const cantBuyBack = done && e.kind === 'sell' && character.gold < e.price;
            // On sale, but already yours: nothing was bought here, so nothing to undo.
            const owned = done && !taken.has(i) && e.kind === 'add' && !!e.price;
            return (
              <button
                key={i}
                type="button"
                className={done ? 'done' : ''}
                disabled={short || noPack || noneToSell || cantBuyBack || owned}
                onClick={() => {
                  if (done && !taken.has(i)) return;
                  if (e.kind === 'clear' || e.kind === 'drop') {
                    // Put back what was lost: the slot as it was before.
                    const was = before.current.get(i);
                    if (done && was) onChange(e.kind === 'clear' && e.slot === 'gold' ? { ...character, gold: was.gold }
                      : e.slot === 'backpack' ? { ...character, backpack: was.backpack, meals: was.meals, noBackpack: was.noBackpack }
                      : { ...character, [e.slot]: was[e.slot as 'weapons' | 'specialItems'] });
                    else if (!done) { before.current.set(i, character); onChange(applyEffect(character, e)); }
                  } else if (e.kind === 'add' && e.price) {
                    // Paid what you had (it may be less than the price): give back just that.
                    const was = before.current.get(i);
                    if (done) onChange({ ...undo(character, { ...e, price: undefined }), gold: was ? was.gold : character.gold + e.price });
                    else { before.current.set(i, character); onChange(applyEffect(character, apply)); }
                  } else if (e.kind === 'sell') {
                    // Bought back: the item into the list it was sold from, and its price out of the Belt Pouch.
                    const was = before.current.get(i);
                    const slot = (['weapons', 'backpack', 'specialItems'] as const).find((k) => was?.[k].includes(e.item)) ?? 'weapons';
                    if (done) onChange({ ...character, gold: Math.max(0, character.gold - e.price), [slot]: [...character[slot], e.item] });
                    else { before.current.set(i, character); onChange(applyEffect(character, e)); }
                  } else if (e.kind === 'endurance' && e.half) {
                    // Half of what was missing then: put back the ENDURANCE as it was.
                    const was = before.current.get(i);
                    if (done) onChange({ ...character, endurance: was ? was.endurance : character.endurance });
                    else { before.current.set(i, character); onChange(applyEffect(character, e)); }
                  } else onChange(done ? undo(character, e) : applyEffect(character, apply));
                  setTaken((t) => { const n = new Set(t); if (done) n.delete(i); else n.add(i); return n; });
                }}
                title={owned ? 'You already have one' : cantBuyBack ? `Undoing the sale needs ${e.kind === 'sell' ? e.price : 0} Gold Crowns, and you have ${character.gold}` : done ? (taken.has(i) ? 'Tap to take it back' : 'Already on your Action Chart') : noneToSell ? `You have no ${e.kind === 'sell' ? e.item : ''} to sell` : noPack ? 'You have no Backpack to put it in' : short ? `You have only ${character.gold} Gold Crowns` : describe(e)}
              >
                {done ? '✓ ' : e.kind === 'remove' || e.kind === 'sell' || e.kind === 'clear' || e.kind === 'drop' || ((e.kind === 'gold' || e.kind === 'endurance') && e.delta < 0) ? '− ' : '+ '}{label}
                {e.kind === 'add' && e.slot !== 'meals' && <small> {describe(e).replace(/^.*\(/, '(')}{haveOne && ' · you already have one'}</small>}
                {e.kind === 'sell' && <small> · +{e.price} Gold Crown{e.price === 1 ? '' : 's'}</small>}
              </button>
            );
          })}
          {onOpenChart && (
            <button type="button" className="open-chart" onClick={onOpenChart}>📜 {optional.length ? 'Action Chart' : 'Add to Action Chart'}</button>
          )}
        </div>
      )}
      {tooFull && (
        <p className="chart-warn" role="alert">
          ⚠ Your Backpack now holds {packed} items (Meals included), but it can only hold {maxBackpack}. Drop {packed - maxBackpack === 1 ? 'one' : packed - maxBackpack} on the Action Chart.
          {onFixChart && <button type="button" onClick={onFixChart}>📜 Action Chart</button>}
        </p>
      )}
      {tooMany && (
        <p className="chart-warn" role="alert">
          ⚠ You now carry {character.weapons.length} Weapons ({[...character.weapons.reduce((m, w) => m.set(w, (m.get(w) ?? 0) + 1), new Map<string, number>())].map(([w, n]) => (n > 1 ? `${w} ×${n}` : w)).join(', ')}), but can only carry {maxWeapons}. Drop one on the Action Chart.
          {onFixChart && <button type="button" onClick={onFixChart}>📜 Action Chart</button>}
        </p>
      )}
    </div>
  );
}
