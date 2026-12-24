import type { RoundOutcome } from './oneround';
import type { Character } from './character';
import type { Chronicle, RunStats } from './chronicle';
import type { HealNote } from './healing';
import { BOOKS, bookByCode } from './books';

/** What a Take/Lose/Eat button under the text did, so going Back or forward again shows it as done. */
export interface NoteState {
  /** The buttons pressed, by their place in the note. */
  taken: number[];
  /** How a Meal was dealt with: 'eat', 'lose' or 'herb'. */
  as?: [number, string][];
  /** The character before a button that is undone by putting things back as they were. */
  before?: [number, Character][];
  /** Items chosen to lose ("Erase any two Backpack Items"). */
  dropped?: [number, string[]][];
  /** A healing herb eaten as the Meal. */
  herbs?: [number, { item: string; healed: number }][];
}

export interface Snapshot {
  section: string;
  character?: Character;
  /** The buttons under the section's text, by note. */
  notes?: Record<string, NoteState>;
}

export interface AheadSnapshot extends Snapshot {
  /** The character right after going Back: if it has changed since, going forward arrives afresh. */
  backTo?: Character;
  healed?: number;
  heal?: HealNote;
  /** How it was reached: the choice's costs ("eat a Meal" or "lose 3 ENDURANCE"). */
  via?: string;
}

export interface Bookmark {
  id: string;
  label: string;
  savedAt: string;
  snapshot: Snapshot;
  /** The fights already fought there when it was saved. */
  won?: string[];
  rounds?: Record<string, RoundOutcome>;
  history: Snapshot[];
}

export interface BookSave {
  code: string;
  section: string;
  character?: Character;
  /** Previous positions; "Back" pops one and restores its character state. */
  history: Snapshot[];
  visited: string[];
  bookmarks: Bookmark[];
  completed: boolean;
  /** Set once the character-setup step for this book has been done or skipped. */
  setupDone: boolean;
  /** Endurance restored by healing in this book (New Order caps it at 10). */
  healed?: number;
  /** What healing did on arriving at the current section, to say so there. */
  heal?: HealNote;
  /** Enemies beaten since arriving at a section, as "section|name|COMBAT SKILL" (arriving again clears them). */
  won?: string[];
  /** One-round fights fought, and those the first wound decides, by section: what each side lost (arriving again clears it). */
  rounds?: Record<string, RoundOutcome>;
  /** The last recap Claude wrote, kept so reopening it doesn't ask (and pay) again. */
  aiRecap?: { key: string; text: string; model: string };
  /** Every section reached in any attempt at this book; kept when the book is restarted (for the map). */
  explored?: string[];
  /** When the reader last moved on in this book (ISO time), for "last played 3 days ago". */
  playedAt?: string;
  /** Numbers picked in the text, by section: the pick, which adjustments are on, and the ENDURANCE it cost. */
  picks?: Record<string, PickState>;
  /** Sections whose one-off gaming token was used ("You only receive the free silver token once"). */
  tokens?: string[];
  /** Sections where an adventure ended, in any attempt (kept when the book is restarted). */
  deaths?: string[];
  /** This attempt's numbers so far, for the chronicle. */
  run?: RunStats;
  /**
   * Sections left with Back, most recent last, as they were: going forward to the same one again picks up
   * where you left it (fights won, ENDURANCE lost) instead of arriving afresh.
   */
  ahead?: AheadSnapshot[];
  /** How the current section was reached: the costs of the choice taken, if any. */
  via?: string;
  /** The buttons pressed under the current section's text. */
  notes?: Record<string, NoteState>;
  /** Chronicles of finished runs through this book. */
  chronicles?: Chronicle[];
}

export interface PickState { roll: number; on: boolean[]; /** Why each adjustment did or didn't apply when picking. */ why?: string[]; applied?: number; /** Gold Crowns the pick gave (+) or took (−). */ gold?: number }

const KEY = (code: string) => `lwr.save.${code}`;

export function emptySave(code: string, section = 'title'): BookSave {
  return { code, section, history: [], visited: [], bookmarks: [], completed: false, setupDone: false };
}

export function loadSave(code: string, store: Storage = localStorage): BookSave | undefined {
  const raw = store.getItem(KEY(code));
  if (!raw) return undefined;
  try {
    return { ...emptySave(code), ...JSON.parse(raw) } as BookSave;
  } catch {
    return undefined;
  }
}

export function writeSave(save: BookSave, store: Storage = localStorage): void {
  store.setItem(KEY(save.code), JSON.stringify(save));
}

export function deleteSave(code: string, store: Storage = localStorage): void {
  store.removeItem(KEY(code));
}

/** Move to a section, remembering where we came from. */
export function goTo(save: BookSave, section: string, character = save.character): BookSave {
  if (section === save.section) return save;
  return {
    ...save,
    history: [...save.history, { section: save.section, character: save.character, ...(save.notes ? { notes: save.notes } : {}) }].slice(-500),
    section,
    character,
    notes: undefined,
    visited: save.visited.includes(section) ? save.visited : [...save.visited, section],
    explored: exploredOf(save).includes(section) ? save.explored : [...exploredOf(save), section],
    playedAt: new Date().toISOString(),
  };
}

/** Sections explored in any attempt (older saves only have this attempt's). */
export function exploredOf(save: BookSave): string[] {
  return save.explored ?? save.visited;
}

/** Start the book again: new attempt, same bookmarks, and the map keeps what was explored. */
export function restartSave(save: BookSave, startSection: string): BookSave {
  return { ...emptySave(save.code, startSection), bookmarks: save.bookmarks, explored: exploredOf(save), deaths: save.deaths, chronicles: save.chronicles };
}

export function goBack(save: BookSave): BookSave {
  const prev = save.history[save.history.length - 1];
  if (!prev) return save;
  const left: AheadSnapshot = { section: save.section, character: save.character, backTo: prev.character, healed: save.healed, heal: save.heal, via: save.via, notes: save.notes };
  return { ...save, via: undefined, notes: prev.notes, history: save.history.slice(0, -1), section: prev.section, character: prev.character, ahead: [...(save.ahead ?? []), left].slice(-50) };
}

/**
 * Going forward to the section just left with Back, with nothing changed since: as it was left. Otherwise
 * undefined, and the sections ahead are forgotten.
 */
export function goForward(save: BookSave, section: string, via?: string): BookSave | undefined {
  const next = save.ahead?.at(-1);
  if (!next || next.section !== section || section === save.section || next.via !== via) return undefined;
  if (JSON.stringify(next.backTo) !== JSON.stringify(save.character)) return undefined;
  return { ...goTo(save, section, next.character), ahead: save.ahead!.slice(0, -1), healed: next.healed, heal: next.heal, via, notes: next.notes };
}

export function addBookmark(save: BookSave, label: string, now = new Date()): BookSave {
  const bm: Bookmark = {
    id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    label,
    savedAt: now.toISOString(),
    snapshot: { section: save.section, character: save.character, ...(save.notes ? { notes: save.notes } : {}) },
    history: save.history,
    ...(save.won ? { won: save.won } : {}),
    ...(save.rounds ? { rounds: save.rounds } : {}),
  };
  return { ...save, bookmarks: [...save.bookmarks, bm] };
}

export function restoreBookmark(save: BookSave, id: string): BookSave {
  const bm = save.bookmarks.find((b) => b.id === id);
  if (!bm) return save;
  return { ...save, section: bm.snapshot.section, character: bm.snapshot.character, notes: bm.snapshot.notes, history: bm.history, ahead: undefined, won: bm.won, rounds: bm.rounds };
}

/** Save points by section: the names of the bookmarks made there, oldest first. */
export function savePoints(bookmarks: Bookmark[]): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const b of bookmarks) m.set(b.snapshot.section, [...(m.get(b.snapshot.section) ?? []), b.label]);
  return m;
}

export function removeBookmark(save: BookSave, id: string): BookSave {
  return { ...save, bookmarks: save.bookmarks.filter((b) => b.id !== id) };
}

/** App-wide preferences. */
export interface Settings {
  /** Mark choices that led to a death, or were explored, in earlier attempts. */
  pastHints: boolean;
}

const SETTINGS = 'lwr.settings';

export function loadSettings(store: Storage = localStorage): Settings {
  try {
    return { pastHints: true, ...JSON.parse(store.getItem(SETTINGS) ?? '{}') };
  } catch {
    return { pastHints: true };
  }
}

export function writeSettings(s: Settings, store: Storage = localStorage): void {
  store.setItem(SETTINGS, JSON.stringify(s));
}

/** Every item on the Action Chart at any point: in this book and the ones before it, now and earlier. */
export function itemsEverHeld(code: string, store: Storage = localStorage): string[] {
  const n = bookByCode(code)?.number ?? 0;
  const out = new Set<string>();
  for (const b of BOOKS.filter((x) => x.number <= n)) {
    const save = loadSave(b.code, store);
    if (!save) continue;
    for (const c of [save.character, ...save.history.map((h) => h.character)]) {
      if (c) for (const i of [...c.weapons, ...c.backpack, ...c.specialItems]) out.add(i);
    }
  }
  return [...out];
}
