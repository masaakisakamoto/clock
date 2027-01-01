import {test} from 'node:test';
import assert from 'node:assert/strict';
import {client} from './harness.mjs';
import {configuration,enroll,request,signIn} from './passkey-fixtures.mjs';

test('first registration, extra passkey, sign-out, and sign-in from a fresh browser', async () => {
  const first = client();
  const primary = await enroll(first);
  const { owner } = await request(first, '/api/me');
  assert.ok(owner);
  const backup = await enroll(first, 'add');
  assert.equal(backup.userHandle, primary.userHandle);
  assert.notEqual(backup.credential.id, primary.credential.id);
  await request(first, '/api/auth/logout', 'POST', {});
  assert.equal((await request(first, '/api/me')).owner, null);
  await signIn(first, primary);
  const second = client();
  await signIn(second, backup);
  for (const browser of [first, second]) {
    assert.equal((await request(browser, '/api/me')).owner, owner);
  }
});

test('two creators keep separate lists and a clock reopens on another device', async () => {
  const a = client(), b = client();
  const key = await enroll(a);
  await enroll(b);
  assert.notEqual((await request(a, '/api/me')).owner, (await request(b, '/api/me')).owner);
  const when = Math.ceil(Date.now() / 1000) * 1000 + 300_000;
  const create = async (http, label) => (await request(http, '/api/clocks', 'POST', {
    config: configuration(when, label), published: true,
  })).clock;
  const one = await create(a, 'Doors open.');
  const two = await create(b, 'Showtime.');
  assert.notEqual(one.id, two.id);
  const otherDevice = client();
  await signIn(otherDevice, key);
  for (const [browser, expected] of [[a, one], [b, two], [otherDevice, one]]) {
    const { clocks } = await request(browser, '/api/clocks');
    assert.deepEqual(clocks.map(clock => clock.id), [expected.id]);
    assert.equal(clocks[0].config.message, expected.config.message);
    assert.equal(clocks[0].config.url, expected.config.url);
  }
});

test('public route withholds the destination until the deadline and follows edits at a stable URL', async t => {
  const editor = client(), audience = client();
  await enroll(editor);
  const now = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now });
  const at = Math.ceil(now / 1000) * 1000 + 90_000;
  const config = configuration(at, 'The doors are open.');
  const { clock } = await request(editor, '/api/clocks', 'POST', { config, published: true });
  const path = '/api/clocks/' + clock.id;
  const view = '/api/public/' + clock.id;
  t.mock.timers.setTime(at - 1);
  const before = await request(audience, view);
  assert.ok(before.now < at);
  assert.equal(before.config.message, config.message);
  assert.deepEqual(before.config.links, config.links);
  assert.equal(Object.hasOwn(before.config, 'url'), false);
  assert.ok(!JSON.stringify(before).includes('curtain-call'));
  t.mock.timers.setTime(at);
  const reveal = await request(audience, view);
  assert.ok(reveal.now >= at);
  assert.equal(reveal.config.url, config.url);
  const updated = { ...config, message: 'Welcome.', url: 'https://example.org/welcome' };
  const save = async (revision, published) => (await request(editor, path, 'PUT',
    { config: updated, published, revision })).clock;
  const edited = await save(clock.revision, true);
  assert.equal(edited.id, clock.id);
  assert.notEqual(edited.revision, clock.revision);
  assert.equal((await request(audience, view)).config.url, updated.url);
  const paused = await save(edited.revision, false);
  assert.equal(paused.published, false);
  assert.ok([404, 410].includes((await audience(view)).status));
  const resumed = await save(paused.revision, true);
  assert.equal((await request(audience, view)).config.message, updated.message);
  await request(editor, path, 'DELETE', { revision: resumed.revision });
  assert.ok([404, 410].includes((await audience(view)).status));
  assert.deepEqual((await request(editor, '/api/clocks')).clocks, []);
});
