import { useState } from 'react';
import type { RandomPick } from '../lib/randompick';
import { goldFor, pickTotal } from '../lib/randompick';
import { randomNumber } from '../lib/random';

interface Props {
  pick: RandomPick;
  /** The number picked and which adjustments are on; undefined before picking. */
  state?: { roll: number; on: boolean[]; gold?: number };
  /** Per adjustment: whether it applies to the character (undefined: can't tell). */
  applies: (boolean | undefined)[];
  /** Why each does or doesn't, e.g. "You have Hunting"; empty when there is nothing to say. */
  why: string[];
  onRoll: (roll: number) => void;
  onToggle: (i: number) => void;
}

/** "Pick a number from the Random Number Table": the pick, in the text, and the adjustments it asks for. */
export function RandomPickBox({ pick, state, applies, why, onRoll, onToggle }: Props) {
  const [rolling, setRolling] = useState(false);
  const roll = () => {
    setRolling(true);
    setTimeout(() => {
      onRoll(randomNumber());
      setRolling(false);
    }, 350);
  };
  const total = state ? pickTotal(pick, state.roll, state.on) : undefined;
  const outcomes = total === undefined ? [] : pick.outcomes.filter((o) => o.range.test(total));
  return (
    <div className="random-pick">
      {!state ? (
        <button type="button" className={`primary pick-button ${rolling ? 'rolling' : ''}`} onClick={roll} disabled={rolling}>
          {rolling ? '🎲 …' : '🎲 Pick a number'}
        </button>
      ) : (
        <div className="pick-result">
          <span className="pick-number" title="The number picked from the Random Number Table">{state.roll}</span>
          {state.roll === 0 && pick.zeroIsTen && <span className="pick-note">0 counts as 10</span>}
          {pick.modifiers.length > 0 && <span className="pick-total">Total <b>{total}</b></span>}
        </div>
      )}
      {state && pick.gold && (() => {
        const want = goldFor(pick, state.roll);
        const got = state.gold ?? 0;
        const crowns = (n: number) => `${n} Gold Crown${n === 1 ? '' : 's'}`;
        const sum = pick.gold.add ? ` (${state.roll === 0 && pick.zeroIsTen ? 10 : state.roll} + ${pick.gold.add})` : '';
        return (
          <p className="pick-outcome">
            🎲 {want < 0 ? `${crowns(-want)}${sum} lost` : `${crowns(want)}${sum}`}
            {want < 0 && -got < -want && `, but you had only ${crowns(-got)}: they’re all gone`}
            {want > 0 && got < want && `, but your Belt Pouch holds only ${crowns(got)} more`}
            .<small>📜 {got < 0 ? '−' : '+'}{crowns(Math.abs(got))}, done for you (Back undoes it)</small>
          </p>
        );
      })()}
      {state && outcomes.map((o, i) => (
        <p key={i} className="pick-outcome">
          🎲 {o.text}
          {o.endurance !== 0 && <small>📜 {o.endurance > 0 ? '+' : '−'}{Math.abs(o.endurance)} ENDURANCE, done for you (Back undoes it)</small>}
        </p>
      ))}
      {state && pick.outcomes.length > 0 && !outcomes.length && pick.ranges.every((r) => !r) && (
        <p className="pick-outcome">🎲 None of the numbers in the text is {total}: read on.</p>
      )}
      {pick.modifiers.length > 0 && (
        <ul className="pick-mods">
          {pick.modifiers.map((m, i) => (
            <li key={i} className={(state ? state.on[i] : applies[i] !== false) ? undefined : 'off'}>
              <label>
                <input type="checkbox" checked={state ? state.on[i] : applies[i] === true} disabled={!state} onChange={() => onToggle(i)} />
                <b>{m.delta > 0 ? `+${m.delta}` : `−${-m.delta}`}</b>
                <span>
                  {m.text}
                  {why[i] && <small className="pick-why">{(state ? state.on[i] : applies[i]) ? '✓ Counted' : '✗ Not counted'}: {why[i]}</small>}
                </span>
                {applies[i] === undefined && !why[i] && <small> (tick it if this applies to you)</small>}
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
