import { handle, siteOrigin } from './api.mjs';
import { database } from './sqlite.mjs';
export { database };

let common;
export function client(db = common ??= database(), origin = siteOrigin, send = req => handle(req, { DB: db }, origin)) {
  const jar = new Map();
  async function http(path, method = 'GET', body) {
    const cookie = [...jar].map(([key, value]) => key + '=' + value).join('; ');
    const request = new Request(origin + path, {
      method, headers: { cookie, origin, 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
      redirect: 'manual',
    });
    const response = await send(request);
    for (const item of response.headers.getSetCookie()) {
      const [key, value] = item.split(';')[0].split('=');
      if (value) jar.set(key, value);
      else jar.delete(key);
    }
    const data = response.headers.get('content-type')?.includes('json') ? await response.json() : null;
    return { status: response.status, data, headers: response.headers };
  }
  http.origin = origin;
  return http;
}
