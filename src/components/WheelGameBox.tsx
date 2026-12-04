import { useState } from 'react';
import type { Character } from '../lib/character';
import { spinWheel, type Spin, type WheelGame } from '../lib/portholes';
import { randomNumber } from '../lib/random';
import { RULES } from '../lib/rules';

interface Props {
  game: WheelGame;
  character: Character;
  onChange: (c: Character) => void;
  /** The free token has already been given in this book. */
  tokenUsed: boolean;
  onUseToken: () => void;
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');

/** "Cartwheel": bet Crowns on a number, pick one, and collect up to the table's limit. */
export function WheelGameBox({ game, character, onChange, tokenUsed, onUseToken }: Props) {
  const maxGold = RULES[character.series].maxGold;
  const token = !tokenUsed && game.token ? game.token : 0;
  const bankroll = character.gold + token;
  const [bet, setBet] = useState<number>();
  const [stake, setStake] = useState(1);
  const [spins, setSpins] = useState<Spin[]>([]);
  const [rolling, setRolling] = useState(false);
  const net = spins.reduce((s, x) => s + x.delta, 0);
  const atLimit = game.limit !== undefined && net >= game.limit;
  const s = Math.max(1, Math.min(stake, bankroll));
  const canSpin = bet !== undefined && bankroll >= 1 && !atLimit;
  const last = spins.at(-1);

  const spin = () => {
    if (bet === undefined) return;
    setRolling(true);
    setTimeout(() => {
      const r = spinWheel(game, bet, s, randomNumber());
      // The token goes into the stake first; winnings are paid in Crowns, up to the table's limit.
      const fromToken = Math.min(token, s);
      const paid = r.delta > 0 && game.limit !== undefined ? Math.min(r.delta, Math.max(0, game.limit - net)) : r.delta;
      // Counted in your own Crowns: the token's share of a lost stake was never yours.
      const spun = { ...r, delta: r.delta > 0 ? paid : -(s - fromToken) };
      if (fromToken) onUseToken();
      const gold = r.delta > 0 ? character.gold + paid : character.gold - (s - fromToken);
      onChange({ ...character, gold: Math.max(0, Math.min(maxGold, gold)) });
      setSpins((xs) => [...xs, spun]);
      setRolling(false);
    }, 350);
  };

  return (
    <div className="wheel-game random-pick">
      {last && (
        <div className={`dice-round ${last.outcome === 'miss' ? 'lost' : 'won'}`} aria-live="polite">
          <div className="pick-result">
            <span className="pick-number" title="Where the silver ball came to rest">{last.number}</span>
            <span>You bet <b>{last.stake}</b> on <b>{last.bet}</b></span>
          </div>
          <p className="dice-outcome">
            {last.outcome === 'exact' ? `On your number! You win ${last.delta} Gold Crowns.`
              : last.outcome === 'near' ? `Next to your number: you win ${last.delta} Gold Crowns.`
              : `You lose your stake of ${last.stake}.`}
          </p>
        </div>
      )}
      <div className="wheel-numbers" role="group" aria-label="Number to bet on">
        {Array.from({ length: 10 }, (_, n) => (
          <button key={n} type="button" className={bet === n ? 'on' : ''} aria-pressed={bet === n} onClick={() => setBet(n)}>{n}</button>
        ))}
      </div>
      <div className="dice-actions">
        <label className="wheel-stake">Stake
          <button type="button" aria-label="Less" onClick={() => setStake(Math.max(1, s - 1))}>−</button>
          <b>{s}</b>
          <button type="button" aria-label="More" onClick={() => setStake(Math.min(bankroll, s + 1))}>+</button>
        </label>
        <button type="button" className={`primary pick-button ${rolling ? 'rolling' : ''}`} onClick={spin} disabled={rolling || !canSpin}>
          {rolling ? '🎡 …' : bet === undefined ? 'Pick a number to bet on' : `🎡 Spin: ${s} on ${bet}`}
        </button>
      </div>
      <p className="dice-note">
        You have <b>{character.gold}</b> Gold Crowns{token ? ` and a silver token worth ${token}, bet first` : ''}.
        {' '}On your number ×{game.exact}{game.near ? `, next to it ×${game.near}` : ''}.
      </p>
      {atLimit && <p className="dice-note">You have won the table’s limit of {game.limit} Gold Crowns: time to collect your winnings.</p>}
      {!atLimit && bankroll < 1 && <p className="dice-note">You have lost all your Gold Crowns.</p>}
      {character.gold >= maxGold && <p className="dice-note">Your Belt Pouch is full ({maxGold} Gold Crowns).</p>}
      {spins.length > 0 && (
        <p className="dice-note">
          {spins.length} spin{spins.length > 1 ? 's' : ''}: {spins.filter((x) => x.outcome !== 'miss').length} won · {signed(net)} Gold Crowns{game.limit ? ` (limit ${game.limit})` : ''}
        </p>
      )}
    </div>
  );
}
