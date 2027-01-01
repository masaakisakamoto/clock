// Development only. Never expose the local database or derive the origin from a request header.
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { handle } from './api.mjs';
import { database } from './sqlite.mjs';
import { page, script, css, font } from './worker/document.mjs';

const assets = new Map([
  ['/favicon.svg', ['image/svg+xml', readFileSync(new URL('./clock/favicon.svg',import.meta.url))]],
  ['/clock.js', ['application/javascript; charset=utf-8', script]],
  ['/clock.css', ['text/css; charset=utf-8', css]],
  ['/clock.ttf', ['font/ttf', Buffer.from(font, 'base64')]],
  ['/robots.txt', ['text/plain', 'User-agent: *\nDisallow: /\n']],
]);

const headers = {
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'private, no-store',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), publickey-credentials-create=(self), publickey-credentials-get=(self)',
};

async function route(req, db, host) {
  const { method } = req;
  const origin = 'http://' + host;
  if (req.headers.host !== host || !req.url.startsWith('/')) return new Response(null, { status: 403 });
  const url = new URL(origin + req.url);
  const path = url.pathname;
  if (path.startsWith('/api/') || path.startsWith('/go/')) {
    // Do not forward spoofable proxy or rate-limit headers.
    const forwarded = new Headers();
    for (const name of ['origin', 'cookie', 'content-type', 'content-length']) {
      if (req.headers[name]) forwarded.set(name, req.headers[name]);
    }
    const body = method === 'GET' || method === 'HEAD' ? undefined : req;
    const request = new Request(url, { method, headers: forwarded, body, duplex: 'half' });
    return handle(request, { DB: db }, origin);
  }
  if (method !== 'GET' && method !== 'HEAD') return new Response(null, { status: 405 });
  const asset = assets.get(path);
  if (asset) return new Response(asset[1], { headers: {
    'Content-Type': asset[0], 'Cache-Control': 'public, max-age=0, must-revalidate',
  } });
  if (/^\/(?:create|admin|c\/[0-9a-f]{32})?\/?$/.test(path)) {
    return new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow' } });
  }
  return new Response('CLOCK · 404', { status: 404 });
}

export function listen(db, port = 3000) {
  const server = createServer(async (req, res) => {
    try {
      const response = await route(req, db, 'localhost:' + server.address().port);
      const data = await response.bytes();
      const outgoing = { ...headers, ...Object.fromEntries(response.headers) };
      const cookies = response.headers.getSetCookie();
      if (cookies.length) outgoing['set-cookie'] = cookies;
      res.writeHead(response.status, outgoing);
      res.end(data);
    } catch {
      res.writeHead(503, { ...headers, 'Content-Type': 'application/json' });
      res.end('{"error":"UNAVAILABLE"}');
    }
  });
  return server.listen(port, '127.0.0.1');
}

if (import.meta.main) {
  const dir = new URL('./.clock/', import.meta.url);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = database(new URL('clock.sqlite', dir));
  const server = listen(db);
  server.on('listening', () => console.log('CLOCK Studio is running at http://localhost:3000/create'));
  server.on('close', () => db.close());
}
