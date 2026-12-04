import { useState } from 'react';
import type { Character } from '../lib/character';
import { playRound, type DiceGame, type DiceRound, type Throw } from '../lib/portholes';
import { randomNumber } from '../lib/random';

interface Props {
  game: DiceGame;
  character: Character;
  onChange: (c: Character) => void;
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');

function ThrowView({ label, t, best }: { label: string; t: Throw; best?: boolean }) {
  return (
    <div className={`dice-throw ${best ? 'best' : ''}`}>
      <span className="dice-who">{label}</span>
      <span className="dice-pair"><b>{t.dice[0]}</b><b>{t.dice[1]}</b></span>
      <span className="dice-total">{t.portholes ? 'Portholes!' : `= ${t.total}`}</span>
    </div>
  );
}

/** "Portholes": play throw by throw against the two other players, with your Gold Crowns at stake. */
export function DiceGameBox({ game, character, onChange }: Props) {
  const [rounds, setRounds] = useState<DiceRound[]>([]);
  const [rolling, setRolling] = useState(false);
  const canPlay = character.gold >= game.stake;
  const last = rounds.at(-1);
  const net = rounds.reduce((s, r) => s + r.delta, 0);

  const play = () => {
    setRolling(true);
    setTimeout(() => {
      const round = playRound(game, Array.from({ length: 6 }, () => randomNumber()));
      setRounds((rs) => [...rs, round]);
      onChange({ ...character, gold: Math.max(0, character.gold + round.delta) });
      setRolling(false);
    }, 350);
  };

  return (
    <div className="dice-game random-pick">
      {last && (
        <div className={`dice-round ${last.outcome}`} aria-live="polite">
          <ThrowView label="Player 1" t={last.others[0]} />
          <ThrowView label="Player 2" t={last.others[1]} />
          <ThrowView label="You" t={last.you} best={last.outcome === 'won'} />
          <p className="dice-outcome">
            {last.outcome === 'won' ? `You win ${game.win} Gold Crowns!` : last.outcome === 'lost' ? `You lose ${game.loss} Gold Crowns.` : 'A tie for the best score: no one wins.'}
          </p>
        </div>
      )}
      <div className="dice-actions">
        <button type="button" className={`primary pick-button ${rolling ? 'rolling' : ''}`} onClick={play} disabled={rolling || !canPlay}>
          {rolling ? '🎲 …' : `🎲 ${rounds.length ? 'Play again' : 'Play a round'} (stake ${game.stake})`}
        </button>
        <span className="dice-gold">You have <b>{character.gold}</b> Gold Crowns</span>
      </div>
      {!canPlay && <p className="dice-note">{character.gold === 0 ? 'You have lost all your Crowns: you must stop playing.' : `You need ${game.stake} Gold Crowns to place your stake.`}</p>}
      {rounds.length > 0 && (
        <p className="dice-note">
          {rounds.length} round{rounds.length > 1 ? 's' : ''}: {rounds.filter((r) => r.outcome === 'won').length} won, {rounds.filter((r) => r.outcome === 'lost').length} lost · {signed(net)} Gold Crowns
        </p>
      )}
    </div>
  );
}
