// Where a section takes place, guessed from its words ("the forest", "a dark tunnel"), and
// which way a choice goes when the text says so ("If you wish to head north, turn to 85").
export type Terrain = 'forest' | 'cave' | 'water' | 'town' | 'castle' | 'mountain' | 'swamp' | 'desert' | 'snow';

export const TERRAINS: Record<Terrain, { label: string; icon: string }> = {
  forest: { label: 'Forest', icon: '🌲' },
  mountain: { label: 'Mountains & hills', icon: '⛰️' },
  cave: { label: 'Caves & tunnels', icon: '🦇' },
  water: { label: 'Rivers & sea', icon: '🌊' },
  town: { label: 'Towns & villages', icon: '🏘️' },
  castle: { label: 'Castles & halls', icon: '🏰' },
  swamp: { label: 'Swamp', icon: '🌾' },
  desert: { label: 'Desert', icon: '🏜️' },
  snow: { label: 'Snow & ice', icon: '❄️' },
};

const WORDS: Record<Terrain, RegExp> = {
  forest: /\b(forests?|woods|woodlands?|trees?|thickets?|undergrowth|glades?|clearings?|copses?|foliage|bracken|saplings?|treetops?)\b/gi,
  mountain: /\b(mountains?|mountainside|cliffs?|peaks?|ravines?|gorges?|crags?|ridges?|hills?|hillside|slopes?|boulders?|ledges?|summit)\b/gi,
  cave: /\b(caves?|caverns?|tunnels?|underground|grottos?|subterranean|mineshafts?|mines|stalactites?|catacombs?|crypts?|sewers?)\b/gi,
  water: /\b(rivers?|lakes?|seas?|ocean|boats?|ships?|streams?|shores?|beach|waves|ferry|rafts?|harbou?r|quays?|docks?|deck|vessel|sail|sails|oars?|riverbank)\b/gi,
  town: /\b(towns?|city|cities|villages?|streets?|inns?|taverns?|market|marketplace|alleys?|alleyways?|square|houses|shops?|hamlet|buildings)\b/gi,
  castle: /\b(castles?|fortress|forts?|towers?|halls?|chambers?|corridors?|throne|citadel|palace|temple|staircase|stairs|stairway|dungeons?|courtyard|battlements|ramparts)\b/gi,
  swamp: /\b(swamps?|marsh(?:es|land)?|bogs?|mires?|quagmire|fens?)\b/gi,
  desert: /\b(deserts?|sands|dunes?|wastes?|wasteland)\b/gi,
  snow: /\b(snow|snowy|ice|icy|frozen|glaciers?|blizzard|frost)\b/gi,
};

const RARE = new Set<Terrain>(['cave', 'swamp', 'desert', 'snow']);

/** The terrain a text is set in, if its words point clearly one way. */
export function terrainOf(text: string): Terrain | undefined {
  let best: Terrain | undefined;
  let top = 0;
  let second = 0;
  for (const t of Object.keys(WORDS) as Terrain[]) {
    // Caves, swamps, deserts and snow are rarer words than trees and rocks: they count double.
    const n = (text.match(WORDS[t])?.length ?? 0) * (RARE.has(t) ? 2 : 1);
    if (n > top) [second, top, best] = [top, n, t];
    else if (n > second) second = n;
  }
  return top >= 1 && top > second ? best : undefined;
}

/** A section's story text: not its choices or fights, which name places it doesn't happen in. */
export function sectionTerrain(section: Element): Terrain | undefined {
  const text = Array.from(section.querySelectorAll('p'))
    .filter((p) => !/\b(choice|combat)\b/.test(p.className))
    .map((p) => p.textContent ?? '')
    .join(' ');
  return terrainOf(text);
}

export type Direction = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

/** Sideways pull on the map: west to the left, east to the right. */
export const DIRECTION_X: Record<Direction, number> = { N: 0, S: 0, NE: 1, E: 1, SE: 1, NW: -1, W: -1, SW: -1 };

/** "If you wish to head north-east, turn to 85" -> NE. Left and right count as west and east for the layout only. */
export function choiceDirection(choice: string): { dir?: Direction; side?: -1 | 1 } {
  const cond = choice.replace(/\s+/g, ' ').split(/\bturn(?:ing)? to\b/i)[0];
  const m = /\b(north|south)?[- ]?(east|west)?(?:wards?|erly)?\b/gi;
  for (const x of cond.matchAll(m)) {
    if (!x[1] && !x[2]) continue;
    const dir = `${(x[1] ?? '')[0] ?? ''}${(x[2] ?? '')[0] ?? ''}`.toUpperCase() as Direction;
    return { dir };
  }
  const side = (w: string) => new RegExp(`\\b(?:the|your|bear|turn|go|veer|head|to)\\s+${w}\\b|\\b${w}[- ](?:hand|path|track|door|doorway|passage|tunnel|fork|corridor|branch|way|archway|staircase|trail|fork|channel)\\b`, 'i').test(cond);
  const [l, r] = [side('left'), side('right')];
  if (l !== r) return { side: l ? -1 : 1 };
  return {};
}
