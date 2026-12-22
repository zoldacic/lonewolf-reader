import type { Character } from '../lib/character';
import type { Recap } from '../lib/recap';
import { parseAiRecap } from '../lib/airecap';

interface Props {
  title: string;
  recap: Recap;
  /** "3 days ago". */
  ago?: string;
  character?: Character;
  /** Claude's recap: its text once written, an error, or neither while it's being written. */
  ai?: { text?: string; model?: string; error?: string };
  onClose: () => void;
}

/** "Previously in Flight from the Dark": the last few sections, what changed, and where you are now. */
export function RecapView({ title, recap, ago, character, ai, onClose }: Props) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal recap" role="dialog" aria-labelledby="recap-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="recap-title">Previously in {title}</h2>
        {ago && <p className="hint">You last played {ago}.</p>}
        {ai?.text ? (
          (() => {
            const lines = parseAiRecap(ai.text);
            return lines ? (
              <>
                <ol className="recap-sections">
                  {lines.steps.map((l, i) => {
                    const s = recap.steps.find((x) => x.number === l.number);
                    return <Entry key={i} number={l.number} subtitle={l.subtitle} text={l.text} changes={s?.changes} />;
                  })}
                  <Entry now number={recap.here.number} subtitle={lines.now?.subtitle ?? 'Where you are'} text={lines.now?.text ?? recap.here.excerpt} changes={recap.here.changes} />
                </ol>
                <p className="recap-ai-note">✨ Written by {ai.model} from the last {recap.steps.length} sections</p>
              </>
            ) : (
              <>
                <p className="recap-story ai">{ai.text}</p>
                <p className="recap-ai-note">✨ Written by {ai.model} from the last {recap.steps.length} sections</p>
              </>
            );
          })()
        ) : ai && !ai.error ? (
          // Only Claude's recap while it is being written, not the built-in one first.
          <p className="recap-ai-note pending">✨ Claude is writing a recap…</p>
        ) : (
          <>
            <ol className="recap-sections">
              {recap.steps.map((s) => <Entry key={s.section} number={s.number} subtitle={s.subtitle} text={s.summary} changes={s.changes} />)}
              <Entry now number={recap.here.number} subtitle={recap.here.subtitle} text={recap.here.excerpt} changes={recap.here.changes} />
            </ol>
            {ai?.error && <p className="recap-ai-note error">✨ {ai.error}</p>}
          </>
        )}
        {character && (
          <p className="recap-status">
            ENDURANCE <b>{character.endurance}</b>/{character.maxEndurance} · COMBAT SKILL <b>{character.combatSkill}</b> · Gold <b>{character.gold}</b> · Meals <b>{character.meals}</b>
            {character.weapons.length > 0 && <> · {character.weapons.join(', ')}</>}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="primary" onClick={onClose}>Continue reading</button>
        </div>
      </div>
    </div>
  );
}

/** One section of the recap: its number and subtitle, what happened, and what changed on the chart there. */
function Entry({ number, subtitle, text, changes, now }: { number?: number; subtitle: string; text: string; changes?: string[]; now?: boolean }) {
  return (
    <li className={`recap-section${now ? ' now' : ''}`}>
      <h3><span className="recap-num">{now ? 'Now · ' : ''}§{number ?? '?'}</span> {subtitle}</h3>
      <p>{text}</p>
      {changes && changes.length > 0 && <p className="recap-changes">📜 {changes.join(' · ')}</p>}
    </li>
  );
}
