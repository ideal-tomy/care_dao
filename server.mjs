import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wav': 'audio/wav',
  '.webm': 'video/webm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const port = Number(process.env.PORT ?? 4175);
const host = process.env.HOST ?? '0.0.0.0';
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer from 1 to 65535');
}

const rootPrefix = root.endsWith(sep) ? root : root + sep;

function resolvePublic(pathname) {
  let path = pathname;
  if (path.startsWith('/demo/')) path = '/public' + path;
  if (!extname(path)) path = '/index.html';
  const file = resolve(root, '.' + path);
  if (!file.startsWith(rootPrefix)) throw new Error('invalid path');
  return file;
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.url === '/health' || req.url === '/healthz') {
      res.writeHead(200, {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'});
      res.end('ok');
      return;
    }
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = resolvePublic(pathname);
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': types[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(body);
  } catch {
    res.writeHead(404, {'Cache-Control': 'no-store'});
    res.end('Not found');
  }
});

server.listen(port, host, () => {
  const shown = host === '0.0.0.0' ? `http://127.0.0.1:${port}` : `http://${host}:${port}`;
  console.log(`care_dao demo listening on ${host}:${port} (open ${shown})`);
});
