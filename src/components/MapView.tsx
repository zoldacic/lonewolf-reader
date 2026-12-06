import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { regionShape, revealMap, terrainRegions, unexploredSections, type BookMap, type NodeState } from '../lib/bookmap';
import type { Gamebook } from '../lib/gamebook';
import { isDeathSection } from '../lib/gamebook';
import { TERRAINS, type Terrain } from '../lib/terrain';
import { blobFilterId, TerrainDefs, terrainPatternId, TerrainSwatch } from './TerrainPatterns';

interface Props {
  gb: Gamebook;
  map: BookMap;
  /** Every section reached in any attempt. */
  explored: string[];
  /** This attempt's route, in order. */
  path: string[];
  current: string;
  /** Sections where an adventure ended, in any attempt: death sections, and where ENDURANCE ran out. */
  deaths: string[];
  /** Save points: bookmark names by section. */
  saves?: Map<string, string[]>;
}

const R = 12;
/** Half the width of terrain around a section. */
const PATCH = 26;
const DIRECTION_NAMES = { N: 'north', NE: 'north-east', E: 'east', SE: 'south-east', S: 'south', SW: 'south-west', W: 'west', NW: 'north-west' } as const;
const PAD = 28;
const MIN_SCALE = 0.4;
const MAX_SCALE = 2.5;
const STEP = 1.3;
const clampScale = (x: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, x));

export function MapView({ gb, map, explored, path, current, deaths, saves }: Props) {
  const savesAt = saves ?? new Map<string, string[]>();
  const view = useMemo(() => revealMap(map, explored, path, current), [map, explored, path, current]);
  const [scale, setScale] = useState(1);
  const ids = useId().replace(/:/g, '');
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  // A point of the map (in map units) to keep under a point on screen once the new zoom is drawn.
  const anchor = useRef<{ mx: number; my: number; x: number; y: number } | undefined>(undefined);
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const finalId = `sect${gb.numberedCount}`;
  const unexplored = useMemo(() => unexploredSections(map, explored, path, current), [map, explored, path, current]);
  const [peek, setPeek] = useState<string>();

  const nodes = [...view.shown].map(([id, state]) => ({ ...map.nodes.get(id)!, state }));
  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  const minX = Math.min(...xs) - PAD;
  const minY = Math.min(...ys) - PAD;
  const w = Math.max(...xs) - minX + PAD;
  const h = Math.max(...ys) - minY + PAD;

  /** Zoom to `next`, keeping the map point under (x, y) on screen where it is. */
  const zoomAt = (next: number, x: number, y: number) => {
    const rect = svg.current?.getBoundingClientRect();
    if (!rect) return;
    const cur = scaleRef.current;
    anchor.current = { mx: (x - rect.left) / cur, my: (y - rect.top) / cur, x, y };
    setScale(clampScale(next));
  };
  const zoomButton = (factor: number) => {
    const r = box.current?.getBoundingClientRect();
    if (r) zoomAt(scaleRef.current * factor, r.left + r.width / 2, r.top + r.height / 2);
  };
  useLayoutEffect(() => {
    const a = anchor.current;
    const el = box.current;
    const rect = svg.current?.getBoundingClientRect();
    if (!a || !el || !rect) return;
    anchor.current = undefined;
    el.scrollLeft += rect.left + a.mx * scale - a.x;
    el.scrollTop += rect.top + a.my * scale - a.y;
  }, [scale]);

  // Pinching with two fingers, and pinching on a trackpad (which the browser sends as ctrl + wheel).
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let pinch: { dist: number; scale: number } | undefined;
    const two = (e: TouchEvent) => {
      const [a, b] = [e.touches[0], e.touches[1]];
      return { dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length === 2) pinch = { dist: two(e).dist || 1, scale: scaleRef.current };
    };
    const move = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      const t = two(e);
      zoomAt(pinch.scale * (t.dist / pinch.dist), t.x, t.y);
    };
    const end = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch = undefined;
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomAt(scaleRef.current * Math.exp(-e.deltaY / 100), e.clientX, e.clientY);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
      el.removeEventListener('wheel', wheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes.length > 0]);

  // Keep the current section in view when the map opens or you move on.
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
  }, [current, nodes.length > 0]);

  if (!nodes.length) {
    return (
      <div className="panel">
        <h2>Map</h2>
        <p className="hint">The map is drawn as you play. Begin the adventure to start exploring.</p>
      </div>
    );
  }

  // What is known of a section's surroundings: nothing for one not reached yet.
  const terrainOf = (n: (typeof nodes)[number]) => (n.state === 'unknown' ? undefined : n.terrain);
  const terrains = [...new Set(nodes.map(terrainOf).filter((t): t is Terrain => !!t))];
  const regions = terrainRegions(map, view);
  const layers = terrains
    .map((terrain) => ({ terrain, regions: regions.filter((r) => r.terrain === terrain) }))
    .sort((a, b) => b.regions.reduce((n, r) => n + r.sections.length, 0) - a.regions.reduce((n, r) => n + r.sections.length, 0));
  const iconAt = new Set(regions.map((r) => r.middle));
  const explorable = map.nodes.size;
  const seen = [...view.shown.values()].filter((s) => s !== 'unknown').length;
  const diedAt = (id: string) => {
    const section = gb.sections.get(id);
    return deaths.includes(id) || (!!section && isDeathSection(section));
  };
  const cls = (id: string, state: NodeState) => {
    const died = diedAt(id);
    const extra = state !== 'unknown' && died ? ' death' : id === finalId && state !== 'unknown' ? ' final' : '';
    return `map-node ${state}${extra}`;
  };

  return (
    <div className="panel map-panel">
      <div className="map-head">
        <h2>Map</h2>
        <span className="hint">{seen} of {explorable} sections explored</span>
        <span className="map-zoom">
          <button type="button" aria-label="Zoom out" disabled={scale <= MIN_SCALE} onClick={() => zoomButton(1 / STEP)}>−</button>
          <button type="button" aria-label="Zoom in" disabled={scale >= MAX_SCALE} onClick={() => zoomButton(STEP)}>+</button>
        </span>
      </div>
      <div className="map-box" ref={box}>
        <svg ref={svg} width={w * scale} height={h * scale} viewBox={`${minX} ${minY} ${w} ${h}`} role="img" aria-label="Map of explored sections">
          <defs>
            <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L8,4 L0,8 z" className="map-arrowhead" />
            </marker>
            <marker id="arrow-taken" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L8,4 L0,8 z" className="map-arrowhead taken" />
            </marker>
            <TerrainDefs prefix={ids} terrains={terrains} />
          </defs>
          {/* Terrain: for each kind of place, the shapes of its regions are melted into soft blobs
              (blurred, then cut off sharply) and the texture is painted through them. Larger
              kinds of place go underneath, so a small cave in a big forest still shows. */}
          {layers.map(({ terrain, regions: rs }) => {
            const maskId = `${ids}-mask-${terrain}`;
            return (
              <g key={terrain}>
                <mask id={maskId} maskUnits="userSpaceOnUse" x={minX} y={minY} width={w} height={h}>
                  <g filter={`url(#${blobFilterId(ids)})`} fill="#fff" stroke="#fff" strokeLinecap="round">
                    {rs.map((r) => {
                      const { bands, triangles } = regionShape(map, r);
                      const at = (id: string) => map.nodes.get(id)!;
                      return (
                        <g key={r.middle}>
                          {triangles.map((t) => <polygon key={t.join('|')} points={t.map((id) => `${at(id).x},${at(id).y}`).join(' ')} strokeWidth={2 * PATCH} strokeLinejoin="round" />)}
                          {bands.map(([a, b]) => <line key={`${a}|${b}`} x1={at(a).x} y1={at(a).y} x2={at(b).x} y2={at(b).y} strokeWidth={2 * PATCH} />)}
                          {r.sections.map((id) => <circle key={id} cx={at(id).x} cy={at(id).y} r={PATCH + 4} />)}
                        </g>
                      );
                    })}
                  </g>
                </mask>
                <rect className="map-region" x={minX} y={minY} width={w} height={h} fill={`url(#${terrainPatternId(ids, terrain)})`} mask={`url(#${maskId})`} />
              </g>
            );
          })}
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
            const dir = map.directions.get(`${from}>${to}`);
            // The compass point the text gives, halfway along the arrow (a curve's midpoint is between it and its control point).
            const [lx, ly] = bend ? [(x1 + x2) / 4 + mx / 2, (y1 + y2) / 4 + my / 2] : [(x1 + x2) / 2, (y1 + y2) / 2];
            return (
              <g key={`${from}>${to}`}>
              <path
                d={bend ? `M${x1},${y1} Q${mx},${my} ${x2},${y2}` : `M${x1},${y1} L${x2},${y2}`}
                className={`map-edge${taken ? ' taken' : ''}${unknown ? ' unknown' : ''}`}
                markerEnd={`url(#${taken ? 'arrow-taken' : 'arrow'})`}
              />
              {dir && (
                <g className={`map-dir${taken ? ' taken' : ''}`} transform={`translate(${lx},${ly})`}>
                  <title>{`Heading ${DIRECTION_NAMES[dir]}`}</title>
                  <rect x={-dir.length * 3.2 - 2} y={-5.5} width={dir.length * 6.4 + 4} height={11} rx={3} />
                  <text dy="0.35em">{dir}</text>
                </g>
              )}
              </g>
            );
          })}
          {nodes.map((n) => (
            <g key={n.id} className={cls(n.id, n.state)} transform={`translate(${n.x},${n.y})`}>
              <title>{n.state === 'unknown' ? `§${n.number} — not explored yet` : `§${n.number}${deaths.includes(n.id) ? ' — you died here' : ''}${n.terrain ? ` — ${TERRAINS[n.terrain].label.toLowerCase()}` : ''}${savesAt.has(n.id) ? ` — saved: ${savesAt.get(n.id)!.join(', ')}` : ''}`}</title>
              <circle r={R} />
              <text dy="0.35em">{n.number}</text>
              {n.state !== 'unknown' && diedAt(n.id) && <text className="map-death-icon" x={-R + 1} y={-R + 3}>☠️</text>}
              {n.state !== 'unknown' && n.id === finalId && !diedAt(n.id) && <text className="map-death-icon" x={-R + 1} y={-R + 3}>🏆</text>}
              {n.state !== 'unknown' && savesAt.has(n.id) && <text className="map-save-icon" x={R - 1} y={R + 1}>🔖</text>}
              {terrainOf(n) && iconAt.has(n.id) && <text className="map-terrain-icon" x={R - 1} y={-R + 2}>{TERRAINS[terrainOf(n)!].icon}</text>}
            </g>
          ))}
        </svg>
      </div>
      <ul className="map-legend">
        <li><span className="dot current" />You are here</li>
        <li><span className="dot path" />This attempt</li>
        <li><span className="dot explored" />Earlier attempts</li>
        <li><span className="dot unknown" />Not explored</li>
        <li><span className="dot death" />☠️ Death</li>
        <li><span className="dot final" />🏆 The end of the book</li>
        {savesAt.size > 0 && <li>🔖 Save point</li>}
      </ul>
      <details className="unexplored">
        <summary>Not explored yet ({unexplored.length})</summary>
        {unexplored.length === 0
          ? <p className="hint">You have reached every section.</p>
          : <>
              <p className="hint">Sections no attempt has reached. Underlined ones are a choice away from where you have been. Tap one to read it; this doesn't move you there.</p>
              {peek && <SectionPeek gb={gb} id={peek} onClose={() => setPeek(undefined)} />}
              <div className="unexplored-list">
                {unexplored.map(({ id, near }) => (
                  <button key={id} type="button" className={`${near ? 'near' : ''}${peek === id ? ' on' : ''}`} onClick={() => setPeek(peek === id ? undefined : id)}>
                    {id.replace(/^sect/, '')}
                  </button>
                ))}
              </div>
            </>}
      </details>
      {terrains.length > 0 && (
        <ul className="map-legend terrain-legend">
          {terrains.map((t) => <li key={t}><TerrainSwatch prefix={ids} terrain={t} />{TERRAINS[t].icon} {TERRAINS[t].label}</li>)}
          {map.directions.size > 0 && <li><span className="dir-key">N</span>Way the text says a choice goes</li>}
        </ul>
      )}
    </div>
  );
}

/** A section's text to read without going there. */
function SectionPeek({ gb, id, onClose }: { gb: Gamebook; id: string; onClose: () => void }) {
  const section = gb.sections.get(id);
  const paras = section ? Array.from(section.querySelectorAll('p, li')).map((p) => (p.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean) : [];
  return (
    <div className="section-peek">
      <div className="section-peek-head">
        <b>§{id.replace(/^sect/, '')}</b>
        <button type="button" onClick={onClose} aria-label="Close">✕</button>
      </div>
      {paras.map((t, i) => <p key={i}>{t}</p>)}
    </div>
  );
}
