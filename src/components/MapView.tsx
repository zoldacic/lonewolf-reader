import { useEffect, useMemo, useRef, useState } from 'react';
import { revealMap, type BookMap, type NodeState } from '../lib/bookmap';
import type { Gamebook } from '../lib/gamebook';
import { isDeathSection } from '../lib/gamebook';

interface Props {
  gb: Gamebook;
  map: BookMap;
  /** Every section reached in any attempt. */
  explored: string[];
  /** This attempt's route, in order. */
  path: string[];
  current: string;
}

const R = 12;
const PAD = 28;
const ZOOMS = [0.6, 0.8, 1, 1.3, 1.7];

export function MapView({ gb, map, explored, path, current }: Props) {
  const view = useMemo(() => revealMap(map, explored, path, current), [map, explored, path, current]);
  const [zoom, setZoom] = useState(2);
  const box = useRef<HTMLDivElement>(null);
  const finalId = `sect${gb.numberedCount}`;

  const nodes = [...view.shown].map(([id, state]) => ({ ...map.nodes.get(id)!, state }));
  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  const minX = Math.min(...xs) - PAD;
  const minY = Math.min(...ys) - PAD;
  const w = Math.max(...xs) - minX + PAD;
  const h = Math.max(...ys) - minY + PAD;
  const scale = ZOOMS[zoom];

  // Keep the current section in view when the map opens, moves or zooms.
  useEffect(() => {
    const el = box.current;
    const cur = map.nodes.get(current);
    if (!el || !cur || !nodes.length) return;
    el.scrollTo({
      left: (cur.x - minX) * scale - el.clientWidth / 2,
      top: (cur.y - minY) * scale - el.clientHeight / 2,
      behavior: 'smooth',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, scale, nodes.length]);

  if (!nodes.length) {
    return (
      <div className="panel">
        <h2>Map</h2>
        <p className="hint">The map is drawn as you play. Begin the adventure to start exploring.</p>
      </div>
    );
  }

  const explorable = map.nodes.size;
  const seen = [...view.shown.values()].filter((s) => s !== 'unknown').length;
  const cls = (id: string, state: NodeState) => {
    const section = gb.sections.get(id);
    const extra = state !== 'unknown' && section && isDeathSection(section) ? ' death' : id === finalId && state !== 'unknown' ? ' final' : '';
    return `map-node ${state}${extra}`;
  };

  return (
    <div className="panel map-panel">
      <div className="map-head">
        <h2>Map</h2>
        <span className="hint">{seen} of {explorable} sections explored</span>
        <span className="map-zoom">
          <button type="button" aria-label="Zoom out" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
          <button type="button" aria-label="Zoom in" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>+</button>
        </span>
      </div>
      <div className="map-box" ref={box}>
        <svg width={w * scale} height={h * scale} viewBox={`${minX} ${minY} ${w} ${h}`} role="img" aria-label="Map of explored sections">
          <defs>
            <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L8,4 L0,8 z" className="map-arrowhead" />
            </marker>
            <marker id="arrow-taken" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L8,4 L0,8 z" className="map-arrowhead taken" />
            </marker>
          </defs>
          {view.arrows.map(({ from, to, taken }) => {
            const a = map.nodes.get(from)!;
            const b = map.nodes.get(to)!;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const [x1, y1] = [a.x + (dx / len) * R, a.y + (dy / len) * R];
            const [x2, y2] = [b.x - (dx / len) * (R + 2), b.y - (dy / len) * (R + 2)];
            // Arrows going sideways or back up bend outwards so they don't run through other sections.
            const bend = dy <= 0 || Math.abs(dy) > 1.5 * 56 ? Math.min(60, 18 + len / 6) : 0;
            const mx = (x1 + x2) / 2 + (bend ? (-dy / len) * bend : 0);
            const my = (y1 + y2) / 2 + (bend ? (dx / len) * bend : 0);
            const unknown = view.shown.get(to) === 'unknown';
            return (
              <path
                key={`${from}>${to}`}
                d={bend ? `M${x1},${y1} Q${mx},${my} ${x2},${y2}` : `M${x1},${y1} L${x2},${y2}`}
                className={`map-edge${taken ? ' taken' : ''}${unknown ? ' unknown' : ''}`}
                markerEnd={`url(#${taken ? 'arrow-taken' : 'arrow'})`}
              />
            );
          })}
          {nodes.map((n) => (
            <g key={n.id} className={cls(n.id, n.state)} transform={`translate(${n.x},${n.y})`}>
              <title>{n.state === 'unknown' ? `§${n.number} — not explored yet` : `§${n.number}`}</title>
              <circle r={R} />
              <text dy="0.35em">{n.number}</text>
            </g>
          ))}
        </svg>
      </div>
      <ul className="map-legend">
        <li><span className="dot current" />You are here</li>
        <li><span className="dot path" />This attempt</li>
        <li><span className="dot explored" />Earlier attempts</li>
        <li><span className="dot unknown" />Not explored</li>
        <li><span className="dot death" />Death</li>
      </ul>
    </div>
  );
}
