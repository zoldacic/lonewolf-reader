import { CRT_COLUMNS, crtRows, ratioColumn, type Loss } from '../lib/combat';

const f = (l: Loss) => (l === 'K' ? 'K' : String(l));

export function CrtTable({ highlightRatio, highlightRandom }: { highlightRatio?: number; highlightRandom?: number }) {
  const col = highlightRatio === undefined ? -1 : ratioColumn(highlightRatio);
  return (
    <div className="crt-wrap">
      <table className="crt">
        <thead>
          <tr><th>RN</th>{CRT_COLUMNS.map((c, i) => <th key={c} className={i === col ? 'hl' : undefined}>{c.replace('/', '/\u200b')}</th>)}</tr>
        </thead>
        <tbody>
          {crtRows().map(({ random, cells }) => (
            <tr key={random} className={random === highlightRandom ? 'hl-row' : undefined}>
              <th>{random}</th>
              {cells.map(([e, l], i) => (
                <td key={i} className={i === col ? 'hl' : undefined}><span className="crt-e">{f(e)}</span><span className="crt-l">{f(l)}</span></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">Each cell: <span className="crt-e">enemy loss</span> on top, <span className="crt-l">your loss</span> below. K = killed.</p>
    </div>
  );
}
