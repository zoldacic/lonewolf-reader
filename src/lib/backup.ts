// Backing up and restoring progress (characters, positions, bookmarks) as a JSON file.
// Books themselves aren't included: they can be downloaded again from Project Aon.
import { BOOKS } from './books';
import { loadSave, writeSave, type BookSave } from './storage';

export interface Backup {
  app: 'lonewolf-reader';
  version: 1;
  exportedAt: string;
  saves: Record<string, BookSave>;
}

export function createBackup(store: Storage = localStorage, now = new Date()): Backup {
  const saves: Record<string, BookSave> = {};
  for (const b of BOOKS) {
    const s = loadSave(b.code, store);
    if (s) saves[b.code] = s;
  }
  return { app: 'lonewolf-reader', version: 1, exportedAt: now.toISOString(), saves };
}

export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not a Lone Wolf Reader backup.');
  }
  const b = data as Partial<Backup>;
  if (!b || b.app !== 'lonewolf-reader' || typeof b.saves !== 'object' || !b.saves) {
    throw new Error('That file is not a Lone Wolf Reader backup.');
  }
  if (b.version !== 1) throw new Error('This backup was made by a newer version of the app.');
  const known = new Set(BOOKS.map((x) => x.code));
  const saves: Record<string, BookSave> = {};
  for (const [code, s] of Object.entries(b.saves)) {
    if (known.has(code) && s && typeof s === 'object' && typeof (s as BookSave).section === 'string') {
      saves[code] = { ...(s as BookSave), code };
    }
  }
  return { app: 'lonewolf-reader', version: 1, exportedAt: String(b.exportedAt ?? ''), saves };
}

/** Write a backup's saves into storage, replacing progress for those books. Returns the book codes restored. */
export function restoreBackup(backup: Backup, store: Storage = localStorage): string[] {
  for (const s of Object.values(backup.saves)) writeSave(s, store);
  return Object.keys(backup.saves);
}

export function backupFileName(now = new Date()): string {
  return `lonewolf-progress-${now.toISOString().slice(0, 10)}.json`;
}

/** Save the backup file: the share sheet on phones (Drive, Files, mail…), otherwise a download. */
export async function saveBackupFile(backup: Backup): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const name = backupFileName();
  const file = new File([JSON.stringify(backup, null, 1)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Lone Wolf progress' });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // Fall through to a plain download.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}

/**
 * Ask the browser not to delete this app's data when space runs low.
 * Browsers decide for themselves; installed (home-screen) apps are usually granted.
 */
export async function requestPersistentStorage(): Promise<boolean | undefined> {
  if (!navigator.storage?.persist) return undefined;
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return undefined;
  }
}
