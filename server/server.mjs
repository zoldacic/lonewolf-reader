// Production server: serves the built app from dist/ and proxies Project Aon
// book files, caching them on local disk so each file is downloaded only once.
// Meant for personal use on your own machine/LAN -- do not run it as a public
// mirror (the Project Aon license forbids public redistribution).
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const cacheDir = join(root, '.aon-cache');
const port = Number(process.env.PORT ?? 5173);
const host = process.env.HOST ?? '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.xml': 'application/xml; charset=utf-8',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
};

// Only plain book codes and file names are accepted, so the proxy can't be
// pointed anywhere else on projectaon.org (or outside the cache dir).
const XML_RE = /^\/aon\/xml\/([0-9a-z]+\.xml)$/;
const IMG_RE = /^\/aon\/img\/([0-9a-z]+)\/([0-9a-z_-]+\.(?:png|gif|jpg))$/;

async function proxied(remoteUrl, cacheFile) {
  try {
    return await readFile(cacheFile);
  } catch {
    const res = await fetch(remoteUrl);
    if (!res.ok) {
      const err = new Error(`upstream ${res.status}`);
      err.status = res.status;
      throw err;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    await mkdir(dirname(cacheFile), { recursive: true });
    await writeFile(cacheFile, buf);
    return buf;
  }
}

async function serveStatic(pathname) {
  const rel = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '');
  let file = join(dist, rel);
  if (!file.startsWith(dist)) return null;
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    return { body: await readFile(file), type: MIME[extname(file)] ?? 'application/octet-stream' };
  } catch {
    // SPA fallback
    return { body: await readFile(join(dist, 'index.html')), type: MIME['.html'] };
  }
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');
  try {
    let m;
    if ((m = XML_RE.exec(pathname))) {
      const body = await proxied(
        `https://www.projectaon.org/data/trunk/en/xml/${m[1]}`,
        join(cacheDir, 'xml', m[1]),
      );
      res.writeHead(200, { 'Content-Type': MIME['.xml'] }).end(body);
    } else if ((m = IMG_RE.exec(pathname))) {
      const body = await proxied(
        `https://www.projectaon.org/en/xhtml/lw/${m[1]}/${m[2]}`,
        join(cacheDir, 'img', m[1], m[2]),
      );
      res.writeHead(200, { 'Content-Type': MIME[extname(m[2])], 'Cache-Control': 'max-age=31536000' }).end(body);
    } else if (pathname.startsWith('/aon/')) {
      res.writeHead(400).end('bad request');
    } else {
      const file = await serveStatic(pathname);
      if (!file) res.writeHead(404).end('not found');
      else res.writeHead(200, { 'Content-Type': file.type }).end(file.body);
    }
  } catch (err) {
    res.writeHead(err.status === 404 ? 404 : 502).end(String(err.message ?? err));
  }
}).listen(port, host, () => {
  console.log(`Lone Wolf Reader on http://${host}:${port}`);
});
