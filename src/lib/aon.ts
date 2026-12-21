// Getting book files. Books are fetched through a same-origin proxy at /aon/book/<code>.htm
// (the Vite dev server, server/server.mjs, or the hosting platform's rewrite rule),
// because projectaon.org doesn't allow cross-origin requests. Where no proxy exists
// (e.g. GitHub Pages) the reader instead imports a file the user downloaded.
// Either way the book is stored in the browser's Cache Storage and works offline.
import { looksLikeBook } from './gamebook';
import { unwrapSavedPage } from './savedpage';

const CACHE = 'lwr-books-v2';
const BASE = import.meta.env.BASE_URL;

export const bookUrl = (code: string) => `${BASE}aon/book/${code}.htm`;
/** Project Aon's own page for a book's single-page edition (for downloading by hand). */
export const aonBookPage = (code: string) => `https://www.projectaon.org/en/xhtml-simple/lw/${code}.htm`;
/** Illustrations load straight from Project Aon: images need no CORS. */
/** The book's map ("Map of the Lastlands", "The Icy Wastes of Kalte"): the simple edition leaves it out. */
export const mapImageUrl = (code: string) => `https://www.projectaon.org/en/xhtml/lw/${code}/map.png`;
export const mapPageUrl = (code: string) => `https://www.projectaon.org/en/xhtml/lw/${code}/map.htm`;
export const illustrationUrl = (code: string, n: number) => `https://www.projectaon.org/en/xhtml/lw/${code}/ill${n}.png`;

async function openCache(): Promise<Cache | undefined> {
  if (typeof caches === 'undefined') return undefined;
  return caches.open(CACHE).catch(() => undefined);
}

export async function getStoredBook(code: string): Promise<string | undefined> {
  const hit = await (await openCache())?.match(bookUrl(code));
  return hit ? unwrapSavedPage(await hit.text()) : undefined;
}

export async function storeBook(code: string, file: string): Promise<void> {
  const html = unwrapSavedPage(file);
  if (!looksLikeBook(html)) throw new Error('That file is not a Project Aon book.');
  await (await openCache())?.put(bookUrl(code), new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
}

/** Download a book through the proxy. Throws if there is no proxy or no connection. */
export async function downloadBook(code: string): Promise<string> {
  const res = await fetch(bookUrl(code), { cache: 'no-store' });
  const text = res.ok ? await res.text() : '';
  if (!looksLikeBook(text)) throw new Error(`Book download is not available here (HTTP ${res.status}).`);
  await storeBook(code, text);
  return text;
}

export async function loadBook(code: string): Promise<string> {
  return (await getStoredBook(code)) ?? downloadBook(code);
}

export async function storedBooks(codes: string[]): Promise<Set<string>> {
  const cache = await openCache();
  if (!cache) return new Set();
  const found = await Promise.all(codes.map(async (c) => ((await cache.match(bookUrl(c))) ? c : undefined)));
  return new Set(found.filter((c): c is string => !!c));
}

export async function forgetBook(code: string): Promise<void> {
  await (await openCache())?.delete(bookUrl(code));
}
