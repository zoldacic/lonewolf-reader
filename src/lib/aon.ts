// Fetching book files from Project Aon through the local /aon proxy
// (vite dev server or server/server.mjs). Files are kept in the browser's
// Cache Storage so each book is downloaded only once.

const CACHE = 'lwr-aon-v1';

export const xmlUrl = (code: string) => `/aon/xml/${code}.xml`;
export const imageUrl = (code: string, file: string) => `/aon/img/${code}/${file}`;

export async function fetchBookXml(code: string): Promise<string> {
  const url = xmlUrl(code);
  const cache = typeof caches !== 'undefined' ? await caches.open(CACHE).catch(() => undefined) : undefined;
  const hit = await cache?.match(url);
  if (hit) return hit.text();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not download book ${code} (HTTP ${res.status})`);
  const text = await res.text();
  if (!text.includes('<gamebook')) throw new Error(`Download of ${code} did not return a gamebook`);
  await cache?.put(url, new Response(text, { headers: { 'Content-Type': 'application/xml' } }));
  return text;
}

export async function isBookCached(code: string): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  const cache = await caches.open(CACHE).catch(() => undefined);
  return !!(await cache?.match(xmlUrl(code)));
}

export async function forgetBook(code: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  const cache = await caches.open(CACHE).catch(() => undefined);
  await cache?.delete(xmlUrl(code));
}
