import type { ReactNode } from 'react';
import type { Terrain } from '../lib/terrain';

/** Tile size, in map units (a section's circle is 24 across). */
const T = 16;

/** The ground colour and the marks drawn on it, per kind of place. */
const TILES: Record<Terrain, { ground: string; marks: ReactNode }> = {
  forest: {
    ground: '#244a22',
    marks: (
      <>
        <path d="M4 1.5 L7.5 8 L0.5 8 Z" fill="#3f7d34" />
        <rect x="3.5" y="8" width="1" height="1.6" fill="#5b4126" />
        <path d="M12 8.5 L15.2 14.5 L8.8 14.5 Z" fill="#336b2c" />
        <rect x="11.5" y="14.5" width="1" height="1.4" fill="#5b4126" />
        <circle cx="12.5" cy="3" r="1.3" fill="#2f6328" />
        <circle cx="3.5" cy="13" r="1.1" fill="#2f6328" />
      </>
    ),
  },
  mountain: {
    ground: '#564d43',
    marks: (
      <>
        <path d="M0.5 9 L5 2 L9.5 9 Z" fill="#7a6e5f" />
        <path d="M3.6 4.2 L5 2 L6.4 4.2 L5 3.6 Z" fill="#d9d2c4" />
        <path d="M8 15.5 L11.5 10 L15 15.5 Z" fill="#6c6153" />
        <circle cx="13" cy="4.5" r="0.9" fill="#71665a" />
      </>
    ),
  },
  cave: {
    ground: '#30263f',
    marks: (
      <>
        <path d="M1 0 L3.5 0 L2.2 5 Z" fill="#5a4b70" />
        <path d="M9 0 L10.6 0 L9.8 3.2 Z" fill="#5a4b70" />
        <path d="M11 16 L13.8 16 L12.4 11.5 Z" fill="#4d4060" />
        <circle cx="5.5" cy="11" r="1.6" fill="#463a58" />
        <circle cx="14" cy="6.5" r="1" fill="#463a58" />
      </>
    ),
  },
  water: {
    ground: '#1b415d',
    marks: (
      <g fill="none" stroke="#3f7ca6" strokeWidth="1" strokeLinecap="round">
        <path d="M0 4 q2 -2 4 0 t4 0 t4 0 t4 0" />
        <path d="M0 12 q2 -2 4 0 t4 0 t4 0 t4 0" stroke="#356c92" />
      </g>
    ),
  },
  town: {
    ground: '#5e3c24',
    marks: (
      <>
        <rect x="1.5" y="5" width="5" height="3.5" fill="#94613a" />
        <path d="M0.8 5 L4 2 L7.2 5 Z" fill="#a8483a" />
        <rect x="9.5" y="12" width="5" height="3.5" fill="#86572f" />
        <path d="M8.8 12 L12 9 L15.2 12 Z" fill="#9a4234" />
        <rect x="3.5" y="6.3" width="1" height="1.2" fill="#e8c46a" />
      </>
    ),
  },
  castle: {
    ground: '#3f4652',
    marks: (
      <g fill="none" stroke="#596372" strokeWidth="0.8">
        <path d="M0 4 H16 M0 8 H16 M0 12 H16 M0 16 H16" />
        <path d="M4 0 V4 M12 0 V4 M8 4 V8 M0 4 V8 M16 4 V8 M4 8 V12 M12 8 V12 M8 12 V16 M0 12 V16 M16 12 V16" />
      </g>
    ),
  },
  swamp: {
    ground: '#36421f',
    marks: (
      <>
        <ellipse cx="11" cy="5" rx="3.5" ry="1.4" fill="#2b4036" />
        <ellipse cx="4" cy="13" rx="3" ry="1.2" fill="#2b4036" />
        <g stroke="#7d8f45" strokeWidth="0.8" strokeLinecap="round">
          <path d="M3 8 V4.5 M4.5 8 V3.5 M6 8 V5" />
          <path d="M11 15 V12 M12.5 15 V11 M14 15 V12.5" />
        </g>
      </>
    ),
  },
  desert: {
    ground: '#7a6431',
    marks: (
      <g fill="none" stroke="#a38a4c" strokeWidth="0.9" strokeLinecap="round">
        <path d="M1 6 q4 -4 8 0" />
        <path d="M8 14 q4 -4 8 0" />
        <path d="M0 14 q1.5 -1.5 3 0" stroke="#8e7740" />
      </g>
    ),
  },
  snow: {
    ground: '#7a8fa0',
    marks: (
      <g stroke="#dde7ee" strokeWidth="0.8" strokeLinecap="round">
        <path d="M4 2 V7 M1.5 4.5 H6.5 M2.3 2.8 L5.7 6.2 M5.7 2.8 L2.3 6.2" />
        <path d="M12 10 V13.5 M10.2 11.8 H13.8" />
        <circle cx="13" cy="4" r="0.7" fill="#dde7ee" />
        <circle cx="5" cy="13" r="0.7" fill="#dde7ee" />
      </g>
    ),
  },
};

export const terrainPatternId = (prefix: string, t: Terrain) => `${prefix}-terrain-${t}`;
export const blobFilterId = (prefix: string) => `${prefix}-blob`;

/** The textures each kind of place is painted with, and the filter that makes region edges uneven. */
export function TerrainDefs({ prefix, terrains }: { prefix: string; terrains: Terrain[] }) {
  return (
    <>
      {terrains.map((t) => (
        <pattern key={t} id={terrainPatternId(prefix, t)} width={T} height={T} patternUnits="userSpaceOnUse">
          <rect width={T} height={T} fill={TILES[t].ground} />
          {TILES[t].marks}
        </pattern>
      ))}
      {/* Melts nearby shapes into one soft blob (blur, then a sharp cut-off), with a wobbly,
          hand-drawn edge. Used on the white shapes of a mask. */}
      <filter id={blobFilterId(prefix)} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation="9" result="soft" />
        <feColorMatrix in="soft" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 14 -6" result="blob" />
        <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="7" result="noise" />
        <feDisplacementMap in="blob" in2="noise" scale="12" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </>
  );
}

/** A small swatch of a terrain's texture, for the legend. */
export function TerrainSwatch({ prefix, terrain }: { prefix: string; terrain: Terrain }) {
  return (
    <svg className="terrain-swatch" width="16" height="16" viewBox={`0 0 ${T} ${T}`} aria-hidden="true">
      <rect width={T} height={T} rx="3" fill={`url(#${terrainPatternId(prefix, terrain)})`} />
    </svg>
  );
}
