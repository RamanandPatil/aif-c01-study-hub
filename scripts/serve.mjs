// npm run serve. Serves site/ under /aif-c01-study-hub/, the same sub-path as
// GitHub Pages, so a wrong absolute link breaks here and not only after a deploy.
// Another port: PORT=3000 npm run serve. Only this computer can open it. To test on a
// phone in the same network: HOST=0.0.0.0 npm run serve

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BASE = '/aif-c01-study-hub/';
const ROOT = fileURLToPath(new URL('../site/', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png',
};

export function createSiteServer() {
  return createServer(async (request, response) => {
    const send = (status, type, body) => response.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
    try {
      const { pathname } = new URL(request.url, 'http://localhost');
      if (pathname === '/' || pathname === BASE.slice(0, -1)) return response.writeHead(302, { location: BASE }).end();
      if (!pathname.startsWith(BASE)) return send(404, 'text/plain', 'Not found');
      const file = normalize(join(ROOT, decodeURIComponent(pathname.slice(BASE.length)) || 'index.html'));
      if (!file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) return send(404, 'text/plain', 'Not found');
      return send(200, TYPES[extname(file)] ?? 'application/octet-stream', await readFile(file));
    } catch {
      return send(404, 'text/plain', 'Not found');
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8080);
  createSiteServer().listen(port, process.env.HOST ?? '127.0.0.1', () => console.log(`Open http://localhost:${port}${BASE}  (Ctrl+C to stop)`));
}
