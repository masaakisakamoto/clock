import { once } from 'node:events';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { listen } from './server.mjs';
import { database, client } from './harness.mjs';
import { configuration, enroll, request, signIn } from './passkey-fixtures.mjs';

async function start(t, db) {
  const server = listen(db, 0);
  await once(server, 'listening');
  t.after(() => {
    server.close();
    db.close();
  });
  return 'http://localhost:' + server.address().port;
}

test('the local server only serves CLOCK assets and requires the local origin for writes', async t => {
  const origin = await start(t, database());
  for (const path of ['/create', '/admin', '/clock.js', '/clock.css', '/clock.ttf', '/favicon.svg']) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.ok((await response.bytes()).length > 100);
  }
  assert.equal((await fetch(origin + '/.clock/clock.sqlite')).status, 404);
  assert.equal((await fetch(origin.replace('localhost', '127.0.0.1') + '/create')).status, 403);
  const url = origin + '/api/auth/register/options';
  for (const headers of [{}, { origin: 'https://example.org' }]) {
    assert.equal((await fetch(url, { method: 'POST', headers, body: '{}' })).status, 403);
  }
});

test('a simulated passkey can save and reopen a clock across local server restarts', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'clock-test-'));
  const filename = join(dir, 'clock.sqlite');
  try {
    const db = database(filename);
    const server = listen(db, 0);
    await once(server, 'listening');
    const origin = 'http://localhost:' + server.address().port;
    const editor = client(db, origin, fetch);
    let clock, key;
    try {
      key = await enroll(editor);
      const config = configuration(Math.ceil(Date.now() / 1000) * 1000 + 60_000, 'Hello, CLOCK.');
      ({ clock } = await request(editor, '/api/clocks', 'POST', { config, published: true }));
      await request(editor, '/api/auth/logout', 'POST', {});
      assert.equal((await editor('/api/clocks')).status, 401);
    } finally {
      server.close();
      db.close();
    }
    const reopened = database(filename);
    const next = listen(reopened, 0);
    await once(next, 'listening');
    try {
      const returning = client(reopened, 'http://localhost:' + next.address().port, fetch);
      await signIn(returning, key);
      assert.deepEqual((await request(returning, '/api/clocks')).clocks, [clock]);
    } finally {
      next.close();
      reopened.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
