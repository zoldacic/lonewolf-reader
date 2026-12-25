import { useEffect, useState } from 'react';
import type { Character, CombatModifiers } from '../lib/character';
import { defaultModifiers, effectiveCombatSkill, hasDiscipline, hasSommerswerd, isArmed, skilledWeaponIn, SOMMERSWERD_BONUS } from '../lib/character';
import { CRT_COLUMNS, fightRound, ratioColumn, type Loss, type RoundResult } from '../lib/combat';
import type { EnemyArt } from '../lib/enemyart';
import { checkChoice, choiceCondition, hasItem } from '../lib/choices';
import type { AllyDamage, CombatSkillHint, DoubleLoss, Enemy } from '../lib/gamebook';
import { airRounds, drainApplies, type RoundDrain } from '../lib/drain';
import { describeRound, type RoundOutcome } from '../lib/oneround';
import { randomNumber } from '../lib/random';
import { RULES } from '../lib/rules';
import { CrtTable } from './CrtTable';

interface Props {
  character: Character;
  enemy: Enemy;
  /** COMBAT SKILL changes mentioned in the section's text. */
  hints?: CombatSkillHint[];
  /** The text says the enemy is immune to your psychic attack (Mindblast, Psi-surge, Kai-surge). */
  immune?: boolean;
  /** The text says the enemy loses double ENDURANCE (e.g. undead against the Sommerswerd). */
  doubleLoss?: DoubleLoss;
  /** The text gives the enemy extra damage every round (an ally beside you). */
  ally?: AllyDamage;
  /** The text costs you ENDURANCE every round (a psychic attack, no air). */
  drain?: RoundDrain;
  art?: EnemyArt;
  /** The next enemy in this section, fought after this one. */
  next?: Enemy;
  onNext?: () => void;
  onCharacterChange: (c: Character) => void;
  onClose: () => void;
  /** Kept but out of sight while you read the text ("Read the text"). */
  hidden?: boolean;
  onHide?: () => void;
  /** Called once when the enemy is defeated, with the rounds it took. */
  onWin?: (rounds: number) => void;
  /** The text allows one round only: the fight ends after it, and this is told what each side lost. */
  onOneRound?: (o: RoundOutcome) => void;
  /** The text ends the fight as soon as you lose any ENDURANCE: called then, with what the blow took. */
  onWounded?: (o: RoundOutcome) => void;
  /** Start the book again, offered when you are killed. */
  onRestart?: () => void;
}

/** Apply or remove a COMBAT SKILL change from the text. Fighting unarmed uses the No weapon option. */
function applyHint(m: CombatModifiers, h: CombatSkillHint, on: boolean, unarmedPenalty: number): CombatModifiers {
  if (h.unarmed && unarmedPenalty > 0) return { ...m, unarmed: on };
  // Counted round by round instead ("for the first round of combat only").
  if (h.rounds || h.fromRound) return m;
  return { ...m, extra: m.extra + (on ? h.delta : -h.delta) };
}

const fmt = (l: Loss) => (l === 'K' ? 'K' : l === 0 ? '0' : `−${l}`);
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** Full-screen combat: the enemy's picture, both fighters' Endurance, and one button per round. */
export function CombatScreen({ character, enemy, hints: textHints = [], immune = false, doubleLoss, ally, drain, art, next, onNext, onCharacterChange, onClose, hidden = false, onHide, onWin, onOneRound, onWounded, onRestart }: Props) {
  const r = RULES[character.series];
  // Leave out the text's bonuses that need a discipline or item you don't have ("If you have Mindblast, add 2...").
  // And apply those whose condition your Action Chart meets ("Unless you have Mindshield, deduct 2…" without it).
  const [hints] = useState(() => textHints.filter((h) => {
    const c = choiceCondition(h.text);
    return !c || c.kind === 'gold' || checkChoice(c, character)?.met !== false;
  }).map((h) => {
    const c = choiceCondition(h.text);
    const met = !h.auto && c && c.kind !== 'gold' && checkChoice(c, character)?.met === true;
    return met && !/\b(choose|instead|each|every|per)\b/i.test(h.text) ? { ...h, auto: true } : h;
  }));
  const [enemyEp, setEnemyEp] = useState(enemy.endurance);
  const [applied, setApplied] = useState<boolean[]>(() => hints.map((h) => h.auto));
  const [mods, setMods] = useState<CombatModifiers>(() => {
    let m = defaultModifiers(character);
    if (immune) m = { ...m, mindblast: false };
    hints.forEach((h) => { if (h.auto) m = applyHint(m, h, true, r.unarmedPenalty); });
    return m;
  });
  const [rounds, setRounds] = useState<(RoundResult & { extra: number; drain: number })[]>([]);
  const [manual, setManual] = useState('');
  // Only offered when the text says so, and for the Sommerswerd only if you have it.
  const canDouble = !!doubleLoss && (!doubleLoss.sommerswerd || hasItem([...character.specialItems, ...character.weapons], 'Sommerswerd'));
  const [double, setDouble] = useState(canDouble && !!doubleLoss?.auto);
  const [helped, setHelped] = useState(!!ally);
  const extra = ally && helped ? ally.loss : 0;
  const allyName = ally?.by ?? 'your ally';
  const [drainCheck] = useState(() => (drain ? drainApplies(drain, character) : undefined));
  const [drained, setDrained] = useState(!!drainCheck?.met);
  // Under water: the rounds of air, from a number picked before the first round.
  const [air, setAir] = useState<number>();
  const needsAir = !!drain?.air && drained && air === undefined;
  const drainNow = drain && drained && (!drain.air || (air !== undefined && rounds.length + 1 > air)) ? drain.loss : 0;
  const [showCrt, setShowCrt] = useState(false);
  const [artFailed, setArtFailed] = useState(false);

  const round = rounds.length + 1;
  // Changes from the text that only last for the first rounds: still counting in this round?
  const inRound = (h: CombatSkillHint) => (!h.rounds || round <= h.rounds) && (!h.fromRound || round >= h.fromRound);
  const limitedSum = hints.reduce((sum, h, i) => sum + (applied[i] && (h.rounds || h.fromRound) && !(h.unarmed && r.unarmedPenalty > 0) && inRound(h) ? h.delta : 0), 0);
  const cs = effectiveCombatSkill(character, mods) + limitedSum;
  const skilledWeapon = r.weaponskill && hasDiscipline(character, r.weaponskill.name) ? skilledWeaponIn(character) : undefined;
  const wsLabel = `${r.weaponskill?.name ?? 'Weaponskill'}${skilledWeapon ? ` (${skilledWeapon})` : ''}`;
  const ratio = cs - enemy.combatSkill;
  const [wound, setWound] = useState(0);
  const over = character.endurance <= 0 ? 'lost' : enemyEp <= 0 && !wound ? 'won' : wound ? 'wounded' : onOneRound && rounds.length ? 'passed' : undefined;
  const last = rounds.at(-1);
  const [outcome, setOutcome] = useState<RoundOutcome>();
  useEffect(() => {
    if (over === 'won') onWin?.(rounds.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  const toggleHint = (i: number) => {
    const on = !applied[i];
    setApplied((a) => a.map((x, j) => (j === i ? on : x)));
    setMods((m) => applyHint(m, hints[i], on, r.unarmedPenalty));
  };
  const toggle = (k: 'mindblast' | 'weaponskill' | 'unarmed' | 'sommerswerd') => setMods((m) => ({ ...m, [k]: !m[k] }));

  const fight = () => {
    const pick = manual === '' ? randomNumber() : Number(manual);
    if (needsAir) {
      setAir(airRounds(drain!, pick, character));
      setManual('');
      return;
    }
    // "At the beginning of every round": it can kill you before a blow is struck.
    const before = character.endurance - (drain?.atStart ? drainNow : 0);
    if (before <= 0) {
      onCharacterChange({ ...character, endurance: 0 });
      return;
    }
    const res = fightRound(
      { combatSkill: cs, endurance: before },
      { combatSkill: enemy.combatSkill, endurance: enemyEp },
      pick,
      rounds.length + 1,
      { enemyLossMultiplier: double ? 2 : 1, enemyExtraLoss: extra },
    );
    const surgeCost = mods.mindblast && r.mindblast?.enduranceCost ? r.mindblast.enduranceCost : 0;
    const playerEp = Math.max(0, res.playerEndurance - surgeCost - (drain?.atStart ? 0 : drainNow));
    setRounds((rs) => [...rs, { ...res, playerEndurance: playerEp, extra, drain: drainNow }]);
    setEnemyEp(res.enemyEndurance);
    setManual('');
    const hurt = before - res.playerEndurance;
    if (onWounded && hurt > 0) {
      setWound(hurt);
      onWounded({ you: hurt, enemy: enemy.endurance - res.enemyEndurance, killed: res.enemyEndurance <= 0 });
    }
    if (onOneRound) {
      // What the blows took: not the ENDURANCE spent on a psychic attack.
      const o = { you: before - res.playerEndurance, enemy: enemyEp - res.enemyEndurance, killed: res.enemyEndurance <= 0 };
      setOutcome(o);
      onOneRound(o);
    }
    onCharacterChange({ ...character, endurance: playerEp });
  };

  const fixedSum = hints.reduce((s, h, i) => s + (applied[i] && !h.rounds && !h.fromRound && !(h.unarmed && r.unarmedPenalty > 0) ? h.delta : 0), 0);
  const textSum = fixedSum + limitedSum;
  // A one-line summary of what changes your COMBAT SKILL in this fight.
  const summary = [
    mods.mindblast && r.mindblast && `${r.mindblast.name} +${r.mindblast.bonus}`,
    mods.weaponskill && r.weaponskill && `${wsLabel} +${r.weaponskill.bonus}`,
    mods.sommerswerd && `Sommerswerd +${SOMMERSWERD_BONUS}`,
    mods.unarmed && r.unarmedPenalty > 0 && `No weapon −${r.unarmedPenalty}`,
    textSum !== 0 && `From the text ${signed(textSum)}`,
    mods.extra - fixedSum !== 0 && `Other ${signed(mods.extra - fixedSum)}`,
    double && 'Enemy loses double',
    drain && drained && `You −${drain.loss} each round${drain.air ? ' without air' : ''}`,
    extra > 0 && `${ally?.by ?? 'Ally'} −${extra} each round`,
  ].filter(Boolean).join(' · ') || 'None';
  // How your COMBAT SKILL is reached: the base, then each change.
  const terms: [string, number][] = ([
    [r.mindblast?.name ?? 'Mindblast', mods.mindblast && r.mindblast ? r.mindblast.bonus : 0],
    [wsLabel, mods.weaponskill && r.weaponskill ? r.weaponskill.bonus : 0],
    ['Sommerswerd', mods.sommerswerd ? SOMMERSWERD_BONUS : 0],
    ['No weapon', mods.unarmed ? -r.unarmedPenalty : 0],
    ['From the text', textSum],
    ['Other', mods.extra - fixedSum],
  ] as [string, number][]).filter(([, n]) => n !== 0);
  const column = CRT_COLUMNS[ratioColumn(ratio)];

  return (
    <div className={`combat-screen ${over ?? ''}`} hidden={hidden} role="dialog" aria-label={`Combat with ${enemy.name}`}>
      <header className="combat-top">
        <span className="combat-round">⚔ {over ? 'Combat over' : `Round ${rounds.length + 1}${onOneRound ? ' (the only one)' : ''}`}</span>
        <button type="button" className="combat-x" onClick={!over && !rounds.length && onHide ? onHide : onClose}>
          {over ? 'Close' : rounds.length ? 'Evade ✕' : '📖 Read the text'}
        </button>
      </header>

      <figure className="combat-art">
        {art && !artFailed ? (
          <img key={last?.round ?? 0} className={over === 'won' ? 'defeated' : last && last.enemyLoss !== 0 ? 'hit' : undefined} src={art.url} alt={enemy.name} onError={() => setArtFailed(true)} />
        ) : (
          <Emblem name={enemy.name} />
        )}
        {last && <span key={`e${last.round}`} className="damage foe-dmg">{fmt(last.enemyLoss)}</span>}
        {art && !artFailed && <figcaption>{art.source}</figcaption>}
      </figure>

      <h2 className="enemy-title">{enemy.name}</h2>

      <div className="versus">
        <Fighter label="Lone Wolf" cs={cs} ep={character.endurance} max={character.maxEndurance} kind="you"
          damage={last ? { key: last.round, text: fmt(last.playerLoss) } : undefined} />
        <div className="ratio">
          <small>Combat Ratio</small>
          <b className={ratio > 0 ? 'good' : ratio < 0 ? 'bad' : undefined}>{signed(ratio)}</b>
        </div>
        <Fighter label={enemy.name} cs={enemy.combatSkill} ep={enemyEp} max={enemy.endurance} kind="foe" />
      </div>

      <div className="ratio-calc" aria-label="How the Combat Ratio is worked out">
        <div>
          <span>Your Combat Skill <b>{character.combatSkill}</b></span>
          {terms.map(([name, n]) => <span key={name} className={n > 0 ? 'plus' : 'minus'}> {n > 0 ? '+' : '−'} {name} <b>{Math.abs(n)}</b></span>)}
          {terms.length > 0 && <span> = <b>{cs}</b></span>}
        </div>
        {hints.map((h, i) => applied[i] && (h.rounds || h.fromRound) && !inRound(h) && (
          <div key={i}><small>{signed(h.delta)} from the text {h.rounds ? 'no longer counts' : `counts from round ${h.fromRound}`}.</small></div>
        ))}
        {immune && r.mindblast && hasDiscipline(character, r.mindblast.name) && <div><small>{enemy.name} is immune to {r.mindblast.name}.</small></div>}
        <div>
          <span><b>{cs}</b> − {enemy.name} <b>{enemy.combatSkill}</b> = Combat Ratio <b className={ratio > 0 ? 'good' : ratio < 0 ? 'bad' : undefined}>{signed(ratio)}</b></span>
        </div>
        <div>
          <button type="button" className="link" onClick={() => setShowCrt(true)}>
            → column <b>{column}</b> of the Combat Results Table{last ? <>, row <b>{last.random}</b></> : ''}
          </button>
        </div>
      </div>

      {last && (
        <p key={last.round} className="last-round">
          Round {last.round}: rolled <b>{last.random}</b>. {enemy.name} {fmt(last.enemyLoss)}{last.extra > 0 && last.enemyLoss !== 'K' && <> and −{last.extra} from {allyName}</>}, you {fmt(last.playerLoss)}{last.drain > 0 && last.playerLoss !== 'K' && <> and −{last.drain} from the text</>}.
        </p>
      )}

      {drain && drainCheck && !over && (
        <p className="drain-note" title={drain.text}>
          {!drained ? `No ENDURANCE lost each round${drainCheck.label && !drainCheck.met ? `: ${drainCheck.label}` : ''}.`
            : !drain.air ? `You lose ${drain.loss} ENDURANCE every round${drainCheck.label && drainCheck.met ? ` (${drainCheck.label.replace(/^You/, 'you')})` : ''}.`
            : air === undefined ? 'First pick a number: how many rounds you can fight before your air runs out.'
            : drainNow ? `Out of air: you lose ${drain.loss} ENDURANCE every round.`
            : `Air for ${air} rounds: after that you lose ${drain.loss} ENDURANCE every round.`}
        </p>
      )}
      {!over ? (
        <div className="combat-go">
          <button type="button" className="primary fight-button" onClick={fight}>
            {needsAir ? '🎲 Pick your rounds of air' : `🎲 Fight round ${rounds.length + 1}`}
          </button>
          <input className="small own-roll" inputMode="numeric" placeholder="0–9" aria-label="Your own random number (optional)"
            value={manual} onChange={(e) => setManual(e.target.value.replace(/[^0-9]/g, '').slice(-1))} />
        </div>
      ) : (
        <div className={`combat-end ${over}`}>
          <b>{over === 'won' ? 'Victory!' : over === 'passed' ? 'The round is over.' : over === 'wounded' ? 'You are wounded!' : 'You have been killed.'}</b>
          <span>{over === 'won' ? `You have defeated ${enemy.name} in ${rounds.length} round${rounds.length > 1 ? 's' : ''}.` : over === 'passed' ? `${outcome ? describeRound(outcome) : ''}. Only one round is fought here.` : over === 'wounded' ? `You lost ${wound} ENDURANCE, and the text ends the fight there.` : 'Your adventure ends here, unless you go back.'}</span>
          <div>
            {over === 'won' && next && onNext
              ? <button type="button" className="primary" onClick={onNext}>⚔ Next: {next.name}</button>
              : <button type="button" className="primary" onClick={onClose}>{over !== 'lost' ? 'Continue reading' : 'Close'}</button>}
            {over === 'lost' && onRestart && <button type="button" onClick={onRestart}>↺ Restart book</button>}
          </div>
        </div>
      )}

      <details className="combat-more">
        <summary>Modifiers: {summary}</summary>
        <div className="mods">
          {r.mindblast && !immune && hasDiscipline(character, r.mindblast.name) && (
            <label><input type="checkbox" checked={mods.mindblast} onChange={() => toggle('mindblast')} />
              {r.mindblast.name} +{r.mindblast.bonus}{r.mindblast.enduranceCost ? ` (−${r.mindblast.enduranceCost} EP/round)` : ''}</label>
          )}
          {r.weaponskill && hasDiscipline(character, r.weaponskill.name) && (
            <label><input type="checkbox" checked={mods.weaponskill} onChange={() => toggle('weaponskill')} />
              {wsLabel} +{r.weaponskill.bonus}{!skilledWeapon && <small> (none of your weapons)</small>}</label>
          )}
          {hasSommerswerd(character) && (
            <label><input type="checkbox" checked={!!mods.sommerswerd} onChange={() => toggle('sommerswerd')} /> Sommerswerd +{SOMMERSWERD_BONUS}</label>
          )}
          {/* Only when you have no weapon, or the text says you fight without one. */}
          {r.unarmedPenalty > 0 && (!isArmed(character) || mods.unarmed) && (
            <label><input type="checkbox" checked={mods.unarmed} onChange={() => toggle('unarmed')} /> No weapon −{r.unarmedPenalty}</label>
          )}
          {hints.length > 0 && (
            <div className="cs-hints">
              <small>From the text:</small>
              {hints.map((h, i) => (
                <div key={i} className={`cs-hint ${applied[i] ? 'on' : ''}`}>
                  <q>{h.text}</q>
                  <button type="button" onClick={() => toggleHint(i)} aria-pressed={applied[i]}>
                    {applied[i] ? '✓ Applied' : 'Apply'} {signed(h.delta)}{h.rounds ? ` (round${h.rounds > 1 ? `s 1–${h.rounds}` : ' 1'})` : h.fromRound ? ` (from round ${h.fromRound})` : ''}
                  </button>
                </div>
              ))}
              <small>Applied changes go into Other modifier (or No weapon). Check that they apply to you.</small>
            </div>
          )}
          <label>Other modifier <input type="number" className="small" value={mods.extra} onChange={(e) => setMods({ ...mods, extra: Number(e.target.value) || 0 })} /></label>
          {drain && (
            <label title={drain.text}><input type="checkbox" checked={drained} onChange={() => setDrained(!drained)} /> You −{drain.loss} each round{drain.air ? ' once out of air' : ''}</label>
          )}
          {ally && (
            <label title={ally.text}><input type="checkbox" checked={helped} onChange={() => setHelped(!helped)} /> {ally.by ?? 'Ally'}: enemy −{ally.loss} each round</label>
          )}
          {(canDouble || double) && (
            <label title={doubleLoss?.text}><input type="checkbox" checked={double} onChange={() => setDouble(!double)} /> Enemy loses double{doubleLoss?.sommerswerd ? ' (Sommerswerd)' : ''}</label>
          )}
        </div>
      </details>

      {rounds.length > 0 && (
        <details className="combat-more">
          <summary>All rounds ({rounds.length})</summary>
          <table className="rounds">
            <thead><tr><th>#</th><th>Roll</th><th>{enemy.name}</th><th>You</th><th>Their EP</th><th>Your EP</th></tr></thead>
            <tbody>
              {rounds.map((rd) => (
                <tr key={rd.round}>
                  <td>{rd.round}</td><td>{rd.random}</td><td>{fmt(rd.enemyLoss)}</td><td>{fmt(rd.playerLoss)}</td>
                  <td>{rd.enemyEndurance}</td><td>{rd.playerEndurance}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}

      <button type="button" className="link crt-toggle" onClick={() => setShowCrt(!showCrt)}>{showCrt ? 'Hide' : 'Show'} Combat Results Table</button>
      {showCrt && <div ref={(el) => { if (el) requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })); }}><CrtTable highlightRatio={ratio} highlightRandom={last?.random} /></div>}
    </div>
  );
}

function Fighter({ label, cs, ep, max, kind, damage }: {
  label: string; cs: number; ep: number; max: number; kind: 'you' | 'foe'; damage?: { key: number; text: string };
}) {
  const pct = Math.max(0, Math.min(100, (100 * ep) / Math.max(1, max)));
  return (
    <div className={`fighter ${kind}`}>
      <span className="fighter-name">{label}</span>
      <span className="fighter-cs">Combat Skill <b>{cs}</b></span>
      <div className="ep-track" role="meter" aria-label={`${label} Endurance`} aria-valuemin={0} aria-valuemax={max} aria-valuenow={ep}>
        <div style={{ width: `${pct}%` }} />
      </div>
      <span className="fighter-ep"><b>{ep}</b> / {max} Endurance</span>
      {damage && <span key={damage.key} className="damage you-dmg">{damage.text}</span>}
    </div>
  );
}

/** Shown when the book has no picture of this enemy. */
function Emblem({ name }: { name: string }) {
  return (
    <svg className="emblem" viewBox="0 0 200 200" role="img" aria-label={name}>
      <defs>
        <radialGradient id="emblem-bg" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor="#4a3a22" />
          <stop offset="100%" stopColor="#15110d" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="92" fill="url(#emblem-bg)" stroke="#c8963e" strokeWidth="3" />
      <circle cx="100" cy="100" r="80" fill="none" stroke="#c8963e" strokeOpacity="0.4" strokeWidth="1.5" />
      {[-1, 1].map((s) => (
        <g key={s} transform={`translate(100 100) rotate(${s * 45})`} fill="#e9d9b4" stroke="#15110d" strokeWidth="1.5">
          <path d="M -4 -70 L 0 -80 L 4 -70 L 4 20 L -4 20 Z" />
          <rect x="-16" y="20" width="32" height="6" rx="2" fill="#c8963e" />
          <rect x="-3.5" y="26" width="7" height="22" fill="#6b4a22" />
          <circle cx="0" cy="52" r="5" fill="#c8963e" />
        </g>
      ))}
    </svg>
  );
}
