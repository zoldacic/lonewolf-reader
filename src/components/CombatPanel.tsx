import { useState } from 'react';
import type { Character, CombatModifiers } from '../lib/character';
import { defaultModifiers, effectiveCombatSkill } from '../lib/character';
import { fightRound, type Loss, type RoundResult } from '../lib/combat';
import type { CombatSkillHint, Enemy } from '../lib/gamebook';
import { randomNumber } from '../lib/random';
import { RULES } from '../lib/rules';
import { CrtTable } from './CrtTable';

interface Props {
  character: Character;
  enemy: Enemy;
  /** COMBAT SKILL changes mentioned in the section's text. */
  hints?: CombatSkillHint[];
  onCharacterChange: (c: Character) => void;
  onClose: () => void;
}

/** Apply or remove a COMBAT SKILL change from the text. Fighting unarmed uses the No weapon option. */
function applyHint(m: CombatModifiers, h: CombatSkillHint, on: boolean, unarmedPenalty: number): CombatModifiers {
  if (h.unarmed && unarmedPenalty > 0) return { ...m, unarmed: on };
  return { ...m, extra: m.extra + (on ? h.delta : -h.delta) };
}

const fmt = (l: Loss) => (l === 'K' ? 'K' : l === 0 ? '0' : `−${l}`);

export function CombatPanel({ character, enemy: initial, hints = [], onCharacterChange, onClose }: Props) {
  const r = RULES[character.series];
  const [enemy, setEnemy] = useState<Enemy>(initial);
  const [enemyEp, setEnemyEp] = useState(initial.endurance);
  const [applied, setApplied] = useState<boolean[]>(() => hints.map((h) => h.auto));
  const [mods, setMods] = useState<CombatModifiers>(() => {
    let m = defaultModifiers(character);
    hints.forEach((h) => { if (h.auto) m = applyHint(m, h, true, r.unarmedPenalty); });
    return m;
  });
  const toggleHint = (i: number) => {
    const on = !applied[i];
    setApplied((a) => a.map((x, j) => (j === i ? on : x)));
    setMods((m) => applyHint(m, hints[i], on, r.unarmedPenalty));
  };
  const [rounds, setRounds] = useState<RoundResult[]>([]);
  const [manual, setManual] = useState('');
  const [double, setDouble] = useState(false);
  const [noLoss, setNoLoss] = useState(false);
  const [showCrt, setShowCrt] = useState(false);

  const cs = effectiveCombatSkill(character, mods);
  const ratio = cs - enemy.combatSkill;
  const over = enemyEp <= 0 ? 'won' : character.endurance <= 0 ? 'lost' : undefined;

  const fight = () => {
    const pick = manual === '' ? randomNumber() : Number(manual);
    const res = fightRound(
      { combatSkill: cs, endurance: character.endurance },
      { combatSkill: enemy.combatSkill, endurance: enemyEp },
      pick,
      rounds.length + 1,
      { enemyLossMultiplier: double ? 2 : 1, ignorePlayerLoss: noLoss },
    );
    const surgeCost = mods.mindblast && r.mindblast?.enduranceCost ? r.mindblast.enduranceCost : 0;
    const playerEp = Math.max(0, res.playerEndurance - surgeCost);
    setRounds((rs) => [...rs, { ...res, playerEndurance: playerEp }]);
    setEnemyEp(res.enemyEndurance);
    setManual('');
    setNoLoss(false);
    onCharacterChange({ ...character, endurance: playerEp });
  };

  const reset = () => {
    setRounds([]);
    setEnemyEp(enemy.endurance);
  };

  const toggle = (k: 'mindblast' | 'weaponskill' | 'unarmed') => setMods((m) => ({ ...m, [k]: !m[k] }));

  return (
    <div className="panel combat-panel">
      <h2>Combat</h2>
      <div className="combat-grid">
        <label>Enemy <input value={enemy.name} onChange={(e) => setEnemy({ ...enemy, name: e.target.value })} /></label>
        <label>CS <input type="number" value={enemy.combatSkill} onChange={(e) => setEnemy({ ...enemy, combatSkill: Number(e.target.value) || 0 })} /></label>
        <label>EP <input type="number" value={enemyEp} onChange={(e) => { const v = Number(e.target.value) || 0; setEnemyEp(v); if (!rounds.length) setEnemy({ ...enemy, endurance: v }); }} /></label>
      </div>

      <div className="mods">
        {r.mindblast && (
          <label><input type="checkbox" checked={mods.mindblast} onChange={() => toggle('mindblast')} />
            {r.mindblast.name} +{r.mindblast.bonus}{r.mindblast.enduranceCost ? ` (−${r.mindblast.enduranceCost} EP/round)` : ''}</label>
        )}
        {r.weaponskill && (
          <label><input type="checkbox" checked={mods.weaponskill} onChange={() => toggle('weaponskill')} />
            {r.weaponskill.name} +{r.weaponskill.bonus}</label>
        )}
        {r.unarmedPenalty > 0 && (
          <label><input type="checkbox" checked={mods.unarmed} onChange={() => toggle('unarmed')} /> No weapon −{r.unarmedPenalty}</label>
        )}
        {hints.length > 0 && (
          <div className="cs-hints">
            <small>From the text:</small>
            {hints.map((h, i) => (
              <div key={i} className={`cs-hint ${applied[i] ? 'on' : ''}`}>
                <q>{h.text}</q>
                <button type="button" onClick={() => toggleHint(i)} aria-pressed={applied[i]}>
                  {applied[i] ? '✓ Applied' : 'Apply'} {h.delta > 0 ? `+${h.delta}` : `−${-h.delta}`}
                </button>
              </div>
            ))}
            <small>Applied changes go into Other modifier (or No weapon). Check that they apply to you.</small>
          </div>
        )}
        <label>Other modifier <input type="number" className="small" value={mods.extra} onChange={(e) => setMods({ ...mods, extra: Number(e.target.value) || 0 })} /></label>
        <label><input type="checkbox" checked={double} onChange={() => setDouble(!double)} /> Enemy loses double</label>
        <label><input type="checkbox" checked={noLoss} onChange={() => setNoLoss(!noLoss)} /> Ignore my losses this round</label>
      </div>

      <div className="combat-summary">
        <div><small>Your CS</small><b>{cs}</b></div>
        <div><small>Combat Ratio</small><b>{ratio > 0 ? `+${ratio}` : ratio}</b></div>
        <div><small>Your EP</small><b>{character.endurance}</b></div>
        <div><small>{enemy.name} EP</small><b>{enemyEp}</b></div>
      </div>

      {!over ? (
        <div className="combat-actions">
          <input className="small" placeholder="0–9" title="Leave empty to pick a random number, or enter one you rolled yourself"
            value={manual} onChange={(e) => setManual(e.target.value.replace(/[^0-9]/g, '').slice(-1))} />
          <button type="button" className="primary" onClick={fight}>Fight round {rounds.length + 1}</button>
          <button type="button" onClick={onClose}>Evade / close</button>
        </div>
      ) : (
        <div className={`combat-result ${over}`}>
          {over === 'won' ? `You have defeated ${enemy.name}.` : 'You have been killed.'}
          <button type="button" onClick={onClose}>Close</button>
          <button type="button" onClick={reset}>Restart fight</button>
        </div>
      )}

      {rounds.length > 0 && (
        <table className="rounds">
          <thead><tr><th>#</th><th>RN</th><th>Enemy</th><th>You</th><th>Enemy EP</th><th>Your EP</th></tr></thead>
          <tbody>
            {rounds.map((rd) => (
              <tr key={rd.round}>
                <td>{rd.round}</td><td>{rd.random}</td><td>{fmt(rd.enemyLoss)}</td><td>{fmt(rd.playerLoss)}</td>
                <td>{rd.enemyEndurance}</td><td>{rd.playerEndurance}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <button type="button" className="link crt-toggle" onClick={() => setShowCrt(!showCrt)}>{showCrt ? 'Hide' : 'Show'} Combat Results Table</button>
      {showCrt && <CrtTable highlightRatio={ratio} highlightRandom={rounds.at(-1)?.random} />}
    </div>
  );
}
