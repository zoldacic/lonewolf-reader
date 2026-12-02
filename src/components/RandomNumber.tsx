import { useState } from 'react';
import { randomNumber } from '../lib/random';

export function RandomNumber() {
  const [picks, setPicks] = useState<number[]>([]);
  const [rolling, setRolling] = useState(false);
  const pick = () => {
    setRolling(true);
    setTimeout(() => {
      setPicks((p) => [randomNumber(), ...p].slice(0, 12));
      setRolling(false);
    }, 250);
  };
  return (
    <div className="panel random-panel">
      <h2>Random Number Table</h2>
      <button type="button" className={`rnt-button ${rolling ? 'rolling' : ''}`} onClick={pick} disabled={rolling}>
        {rolling ? '…' : picks.length ? picks[0] : '?'}
      </button>
      <p className="hint">Click to pick a number from 0 to 9.</p>
      {picks.length > 1 && (
        <p className="hint">Earlier: {picks.slice(1).join(', ')}</p>
      )}
    </div>
  );
}
