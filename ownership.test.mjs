// Route-level regression tests against an in-memory copy of the shipped schema.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { client, database } from './harness.mjs';
import { configuration, enroll, request, signIn } from './passkey-fixtures.mjs';

async function setup(t, published = false) {
  const db = database();
  t.after(() => db.close());
  const owner = client(db);
  const key = await enroll(owner);
  const at = Math.ceil(Date.now() / 1000) * 1000 + 90_000;
  const config = configuration(at, 'Exhibition opening');
  const { clock } = await request(owner, '/api/clocks', 'POST', { config, published });
  return {
    owner, key, other: client(db), clock, config,
    detail: '/api/clocks/' + clock.id,
    publicData: '/api/public/' + clock.id,
    redirect: '/go/' + clock.id,
  };
}

function expectFailure(response, status, code) {
  assert.equal(response.status, status);
  assert.deepEqual(response.data, { error: code });
}

test('a private clock stays under its creator’s control', async t => {
  const { owner, other, clock, config, detail } = await setup(t);
  const revision = clock.revision;
  expectFailure(await other(detail), 401, 'AUTH_REQUIRED');
  await enroll(other);
  assert.notEqual((await request(owner, '/api/me')).owner, (await request(other, '/api/me')).owner);
  expectFailure(await other(detail), 404, 'NOT_FOUND');
  expectFailure(await other(detail, 'PUT', {
    revision, config: { ...config, message: 'New title' }, published: true,
  }), 409, 'CONFLICT');
  expectFailure(await other(detail, 'DELETE', { revision }), 409, 'CONFLICT');
  assert.deepEqual((await request(other, '/api/clocks')).clocks, []);
  assert.deepEqual((await request(owner, detail)).clock, clock);
});

test('stale saves and deletions from a second device preserve the newer revision', async t => {
  const { owner, other, key, clock, config, detail } = await setup(t);
  await signIn(other, key);
  const { clock: earlier } = await request(other, detail);
  assert.equal(earlier.revision, clock.revision);
  const { clock: current } = await request(owner, detail, 'PUT', {
    revision: clock.revision, config: { ...config, message: 'Revised opening' }, published: true,
  });
  assert.equal(current.revision, earlier.revision + 1);
  expectFailure(await other(detail, 'PUT', {
    revision: earlier.revision, config: earlier.config, published: false,
  }), 409, 'CONFLICT');
  expectFailure(await other(detail, 'DELETE', { revision: earlier.revision }), 409, 'CONFLICT');
  assert.deepEqual((await request(other, detail)).clock, current);
  const { clock: final } = await request(other, detail, 'PUT', {
    revision: current.revision, config: current.config, published: false,
  });
  assert.equal(final.revision, current.revision + 1);
  assert.equal(final.config.message, 'Revised opening');
  assert.equal(final.published, false);
});

test('the QR route opens at the scheduled instant, follows edits, and respects pause and deletion', async t => {
  const { owner, other: viewer, clock, config, detail, publicData, redirect } = await setup(t, true);
  t.mock.timers.enable({ apis: ['Date'], now: config.at - 1 });
  async function closed(path) {
    const res = await viewer(path);
    expectFailure(res, 404, 'NOT_FOUND');
    assert.equal(res.headers.has('location'), false);
    assert.match(res.headers.get('cache-control'), /no-store/);
  }
  async function opens(url) {
    const res = await viewer(redirect);
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), url);
    assert.match(res.headers.get('cache-control'), /no-store/);
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  }
  let revision = clock.revision;
  async function edit(next, published) {
    const res = await request(owner, detail, 'PUT', { revision, config: next, published });
    assert.equal(res.clock.id, clock.id);
    revision = res.clock.revision;
  }

  await closed(redirect);
  assert.equal(Object.hasOwn((await request(viewer, publicData)).config, 'url'), false);
  t.mock.timers.setTime(config.at);
  await opens(config.url);
  const later = { ...config, at: config.at + 30_000, url: 'https://example.org/new-opening' };
  await edit(later, true);
  await closed(redirect);
  t.mock.timers.setTime(later.at);
  await opens(later.url);
  await edit(later, false);
  await closed(redirect);
  await closed(publicData);
  await edit(later, true);
  await opens(later.url);
  await request(owner, detail, 'DELETE', { revision });
  await closed(redirect);
  await closed(publicData);
});
