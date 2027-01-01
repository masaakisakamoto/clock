import { test } from 'node:test';
import assert from 'node:assert/strict';
import { client, database } from './harness.mjs';

const lifetime = 15 * 60_000;
const minimum = 'aZ-_0123'.repeat(8);
const maximum = 'A'.repeat(7000);

function setup(t) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2027, 0, 1) + 123 });
  const db = database();
  t.after(() => db.close());
  return { db, sender: client(db), receiver: client(db) };
}

async function create(sender, sealed) {
  const response = await sender('/api/transfer/new', 'POST', { sealed });
  assert.equal(response.status, 201);
  const { id } = response.data;
  assert.match(id, /^[0-9a-f]{32}$/);
  assert.deepEqual(response.data, { id, expiresAt: Date.now() + lifetime });
  return id;
}

function take(receiver, id) {
  return receiver('/api/transfer/take', 'POST', { id });
}

function expectTaken(response, sealed) {
  assert.equal(response.status, 200);
  assert.deepEqual(response.data, { sealed });
  assert.match(response.headers.get('cache-control'), /no-store/);
}

function expectMissing(response) {
  assert.equal(response.status, 404);
  assert.equal(Object.hasOwn(response.data ?? {}, 'sealed'), false);
}

test('a separate browser can receive the draft without creating a clock or signing in', async t => {
  const { db, sender, receiver } = setup(t);
  const id = await create(sender, minimum);
  expectTaken(await take(receiver, id), minimum);
  expectMissing(await take(receiver, id));
  expectMissing(await take(sender, id));
  for (const browser of [sender, receiver]) {
    assert.deepEqual((await browser('/api/me')).data, { owner: null });
    assert.equal((await browser('/api/clocks')).status, 401);
  }
  for (const table of ['clocks', 'passkeys', 'auth_sessions']) {
    assert.equal(await db.prepare(`SELECT count(*) AS n FROM ${table}`).first('n'), 0, table);
  }
});

test('two concurrent requests cannot both take the same draft', async t => {
  const { db, sender, receiver } = setup(t);
  const id = await create(sender, maximum);
  const results = await Promise.all([take(receiver, id), take(client(db), id)]);
  const [first, second] = results.sort((a, b) => a.status - b.status);
  expectTaken(first, maximum);
  expectMissing(second);
});

test('each draft expires exactly 15 minutes after creation', async t => {
  const { sender, receiver } = setup(t);
  const expiring = await create(sender, minimum);
  t.mock.timers.tick(1);
  const newer = await create(sender, maximum);
  assert.notEqual(expiring, newer);
  t.mock.timers.tick(lifetime - 1);
  expectMissing(await take(receiver, expiring));
  expectTaken(await take(receiver, newer), maximum);
  expectMissing(await take(receiver, '0'.repeat(32)));
});

test('only unpadded base64url strings from 64 through 7000 characters are accepted', async t => {
  const { sender } = setup(t);
  for (const sealed of [undefined, null, [minimum], minimum.slice(1), maximum + 'A',
    minimum + '=', minimum + '+', minimum + '/', minimum + ' ']) {
    const response = await sender('/api/transfer/new', 'POST', { sealed });
    assert.equal(response.status, 400);
  }
});

test('malformed transfer IDs cannot consume a valid draft', async t => {
  const { sender, receiver } = setup(t);
  const id = await create(sender, minimum);
  for (const bad of [undefined, null, [id], id.slice(1), id + '0', 'A'.repeat(32), 'g'.repeat(32)]) {
    assert.equal((await take(receiver, bad)).status, 400);
  }
  expectTaken(await take(receiver, id), minimum);
});
