import { useState } from 'react';
import type { Enemy } from '../lib/gamebook';

interface Props {
  /** Enemies in the current section, if any. */
  enemies: Enemy[];
  /** Enemies here already beaten, as "name|COMBAT SKILL". */
  won?: Set<string>;
  /** The section's one-round fight has been fought: what happened. */
  roundFought?: string;
  onStart: (enemy: Enemy) => void;
}

/** The Combat tab: start a fight against an enemy from the section, or one you type in. */
export function CombatPanel({ enemies, won, roundFought, onStart }: Props) {
  const [enemy, setEnemy] = useState<Enemy>(() => enemies[0] ?? { name: 'Enemy', combatSkill: 10, endurance: 10 });
  return (
    <div className="panel combat-panel">
      <h2>Combat</h2>
      {enemies.length > 0 && (
        <div className="combat-quick">
          {enemies.map((e, i) => (
            roundFought ? <button key={i} type="button" className="won" disabled>✓ {roundFought}</button>
            : won?.has(`${e.name}|${e.combatSkill}`)
              ? <button key={i} type="button" className="won" disabled>✓ {e.name} defeated</button>
              : (
                <button key={i} type="button" className="primary" onClick={() => onStart(e)}>
                  ⚔ Fight {e.name} <small>CS {e.combatSkill} · EP {e.endurance}</small>
                </button>
              )
          ))}
        </div>
      )}
      <p className="hint">{enemies.length ? 'Or fight someone else:' : 'Enter the enemy from the book:'}</p>
      <div className="combat-grid">
        <label>Enemy <input value={enemy.name} onChange={(e) => setEnemy({ ...enemy, name: e.target.value })} /></label>
        <label>CS <input type="number" value={enemy.combatSkill} onChange={(e) => setEnemy({ ...enemy, combatSkill: Number(e.target.value) || 0 })} /></label>
        <label>EP <input type="number" value={enemy.endurance} onChange={(e) => setEnemy({ ...enemy, endurance: Number(e.target.value) || 0 })} /></label>
      </div>
      <button type="button" className="start-fight" onClick={() => onStart(enemy)}>Start fight</button>
    </div>
  );
}
