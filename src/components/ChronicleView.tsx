import { toughest, type Chronicle } from '../lib/chronicle';

const grouped = (items: string[]) =>
  [...items.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].map(([x, n]) => (n > 1 ? `${x} ×${n}` : x)).join(', ');

/** A run through a book in numbers. */
export function ChronicleView({ chronicle, onShowMap }: { chronicle: Chronicle; onShowMap?: () => void }) {
  const s = chronicle.stats;
  const best = toughest(s.fights);
  const c = chronicle.character;
  return (
    <div className="chronicle">
      <dl>
        <dt>Sections</dt><dd>{chronicle.path.length}</dd>
        <dt>Fights won</dt><dd>{s.fights.length}{best && <small> · toughest: {best.name} (COMBAT SKILL {best.combatSkill}, ENDURANCE {best.endurance})</small>}</dd>
        <dt>ENDURANCE</dt><dd>{s.enduranceLost} lost · {s.enduranceHealed} restored</dd>
        <dt>Gold Crowns</dt><dd>{s.goldFound} found · {s.goldSpent} spent</dd>
        <dt>Items gained</dt><dd>{s.itemsGained.length ? grouped(s.itemsGained) : 'none'}</dd>
        <dt>Deaths</dt><dd>{s.deaths}{s.backs > 0 && <small> · went back {s.backs} time{s.backs === 1 ? '' : 's'}</small>}</dd>
        {c && <><dt>At the end</dt><dd>ENDURANCE {c.endurance}/{c.maxEndurance} · COMBAT SKILL {c.combatSkill} · {c.gold} Gold Crowns</dd></>}
      </dl>
      {onShowMap && <button type="button" onClick={onShowMap}>🗺 Show the path on the map</button>}
    </div>
  );
}
