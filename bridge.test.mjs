import { test } from 'node:test';
import assert from 'node:assert/strict';
import { client, database } from './harness.mjs';
import './clock/core.js';
import './clock/continuity.js';

const { issue, take, appleMobile, embedded, authError } = globalThis.ClockBridge;
const draft = {
  at: Date.UTC(2027, 0, 3), zone: 'Asia/Tokyo', effect: 'particles', duration: 30, title: '',
  url: 'https://example.org/private-preview?ticket=violet',
  message: '新しい時間が始まる 🌙',
  links: [
    { label: '作品一覧', url: 'https://example.org/portfolio' },
    { label: 'About the studio', url: 'https://example.org/about' },
  ],
};
const invalid = { code: 'transferInvalid' };

function setup(t) {
  const db = database();
  t.after(() => db.close());
  const calls = [];
  function browser() {
    const request = client(db);
    return async (path, method, body) => {
      calls.push(structuredClone({ path, method, body }));
      const { status, data } = await request('/api/' + path, method, body);
      if (status >= 400) throw Object.assign(new Error(data.error), { code: data.error });
      return data;
    };
  }
  return { send: browser(), receive: browser(), calls };
}

test('a second browser restores every field once and the key stays in the fragment', async t => {
  const { send, receive, calls } = setup(t);
  const link = await issue(draft, send);
  assert.match(link, /^\/create\?handoff=1#resume=[a-f0-9]{32}\.[\w-]{43}$/);
  const { hash } = new URL(link, 'https://example.org');
  const [id, secret] = hash.slice('#resume='.length).split('.');
  assert.deepEqual(await take(hash, receive), draft);

  const { sealed } = calls[0].body;
  assert.match(sealed, /^[\w-]{64,7000}$/);
  assert.deepEqual(calls, [
    { path: 'transfer/new', method: 'POST', body: { sealed } },
    { path: 'transfer/take', method: 'POST', body: { id } },
  ]);
  const wire = JSON.stringify(calls);
  const payload = Buffer.from(sealed, 'base64url');
  assert.equal(payload.includes(Buffer.from(secret, 'base64url')), false);
  for (const privateValue of [secret, draft.url, draft.message, globalThis.TimeCore.encode(draft),
    ...draft.links.flatMap(({ label, url }) => [label, url])]) {
    assert.equal(wire.includes(privateValue), false);
    assert.equal(payload.includes(privateValue), false);
  }
  await assert.rejects(take(hash, receive), invalid);
});

test('a well-formed link with the wrong key cannot restore a draft', async t => {
  const { send, receive } = setup(t);
  const { hash } = new URL(await issue(draft, send), 'https://example.org');
  const wrong = hash.replace(/\.(.)/, (_, c) => c === 'A' ? '.B' : '.A');
  await assert.rejects(take(wrong, receive), invalid);
});

test('an expired handoff is reported as an invalid link', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2027, 0, 1) });
  const { send, receive } = setup(t);
  const { hash } = new URL(await issue(draft, send), 'https://example.org');
  t.mock.timers.tick(900_000);
  await assert.rejects(take(hash, receive), invalid);
});

test('invalid fragments are rejected locally before the single-use draft is claimed', async t => {
  const { send, receive, calls } = setup(t);
  const { hash } = new URL(await issue(draft, send), 'https://example.org');
  for (const bad of ['', hash.slice(1), hash.replace('=', '=G'), hash.slice(0, -1),
    hash + '=', hash.slice(0, -1) + 'B']) {
    await assert.rejects(take(bad, receive), invalid);
  }
  assert.equal(calls.length, 1);
  assert.deepEqual(await take(hash, receive), draft);
});

test('an invalid response cannot create a link and network failures remain distinct', async t => {
  const { send } = setup(t);
  await assert.rejects(issue(draft, async () => ({ id: 'invalid' })), invalid);
  const { hash } = new URL(await issue(draft, send), 'https://example.org');
  await assert.rejects(take(hash, async () => ({ sealed: 'invalid' })), invalid);
  const offline = new TypeError('offline');
  await assert.rejects(take(hash, async () => { throw offline; }), error => error === offline);
});

test('Safari and standalone apps are distinguished from likely embedded iOS WebKit', () => {
  const webkit = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15';
  const app = { userAgent: webkit + ' Mobile/15E148' };
  const safari = { userAgent: webkit + ' Version/18.2 Mobile/15E148 Safari/604.1' };
  const tablet = { userAgent: 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15', maxTouchPoints: 5 };
  assert.equal(appleMobile(safari), true);
  assert.equal(embedded(safari), false);
  assert.equal(embedded(app), true);
  assert.equal(embedded({ ...app, standalone: true }), false);
  assert.equal(embedded(tablet), true);
  assert.equal(embedded({ ...tablet, maxTouchPoints: 0 }), false);
  assert.equal(embedded({ userAgent: 'Mozilla/5.0 (Android) AppleWebKit/537.36' }), false);
});

test('passkey errors distinguish existing credentials, browser support and interrupted flows', () => {
  assert.equal(authError({ name: 'InvalidStateError' }, 'register'), 'PASSKEY_EXISTS');
  assert.equal(authError({ code: 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' }, 'add'), 'PASSKEY_EXISTS');
  for (const name of ['SecurityError', 'NotSupportedError', 'TypeError']) {
    assert.equal(authError({ name }, 'register'), 'passBrowser');
    assert.equal(authError({ name: 'WebAuthnError', cause: { name } }, 'login'), 'passBrowser');
  }
  for (const code of ['ERROR_INVALID_RP_ID', 'ERROR_INVALID_DOMAIN', 'ERROR_BROWSER_NO_SUPPORT']) {
    assert.equal(authError({ code }, 'login'), 'passBrowser');
  }
  for (const name of ['NotAllowedError', 'AbortError', 'UnknownError']) {
    assert.equal(authError({ name }, 'login'), 'loginStopped');
    assert.equal(authError({ name }, 'register'), 'enrollStopped');
    assert.equal(authError({ cause: { name } }, 'add'), 'enrollStopped');
  }
});
