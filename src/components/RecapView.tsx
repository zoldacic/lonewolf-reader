import type { Character } from '../lib/character';
import type { Recap } from '../lib/recap';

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
          <>
            <p className="recap-story ai">{ai.text}</p>
            <p className="recap-ai-note">✨ Written by {ai.model} from the last {recap.steps.length} sections</p>
          </>
        ) : ai && !ai.error ? (
          // Only Claude's recap while it is being written, not the built-in one first.
          <p className="recap-ai-note pending">✨ Claude is writing a recap…</p>
        ) : (
          <>
            <p className="recap-story">
              {recap.steps.map((s) => (
                <span key={s.section}><sup>§{s.number}</sup> {s.summary} </span>
              ))}
            </p>
            {ai?.error && <p className="recap-ai-note error">✨ {ai.error}</p>}
          </>
        )}
        {recap.changes.length > 0 && <p className="recap-changes">📜 Along the way: {recap.changes.join(' · ')}</p>}
        {character && (
          <p className="recap-status">
            ENDURANCE <b>{character.endurance}</b>/{character.maxEndurance} · COMBAT SKILL <b>{character.combatSkill}</b> · Gold <b>{character.gold}</b> · Meals <b>{character.meals}</b>
            {character.weapons.length > 0 && <> · {character.weapons.join(', ')}</>}
          </p>
        )}
        <h3>Now: §{recap.here.number}</h3>
        <p className="recap-here">{recap.here.excerpt}</p>
        <div className="modal-actions">
          <button type="button" className="primary" onClick={onClose}>Continue reading</button>
        </div>
      </div>
    </div>
  );
}
