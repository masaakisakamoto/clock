import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { identity, session } from './identity.mjs';
import { database } from './harness.mjs';

const origin = 'https://clock.example.com';
function req(action, cookie = '', source = origin, method = 'POST') {
  return new Request(origin + '/api/auth/' + action, {method, headers: { Origin: source, Cookie: cookie }});
}
async function post(db, action, cookie = '', body = {}, source = origin, method = 'POST') {
  const request = req(action, cookie, source, method);
  const result = await identity(request, db, new URL(request.url).pathname, body, origin);
  return {
    status: result.status, body: await result.json(), cookies: result.headers.getSetCookie(),
    control: result.headers.get('cache-control'),
  };
}
async function seed(db, age = 1000, life = 60000) {
  const value = randomBytes(32).toString('base64url');
  const id = createHash('sha256').update(value).digest('base64url');
  const owner = randomBytes(32).toString('base64url');
  await db.prepare('INSERT INTO auth_sessions (id,owner,name,created_at,expires_at) VALUES (?,?,?,?,?)')
    .bind(id, owner, 'CLOCK Demo', Date.now() - age, Date.now() + life).run();
  return { cookie: '__Host-clock-session=' + value, id, owner };
}
test('only handles its own routes, matching origin and POST', async () => {
  const db = await database();
  assert.equal(await identity(req('x'), db, '/api/clocks', {}, origin), null);
  assert.equal((await post(db, 'login/options', '', {}, 'https://other.example.com')).status, 403);
  assert.equal((await post(db, 'register/options', '', {}, origin, 'GET')).status, 405);
  assert.equal((await post(db, 'add/options')).body.error, 'AUTH_REQUIRED');
  assert.equal((await post(db, 'login/verify')).body.error, 'AUTH_EXPIRED');
});
test('registration requires local verification and a discoverable credential, with a private flow cookie', async () => {
  const db = await database();
  const r = await post(db, 'register/options');
  assert.equal(r.status, 200);
  assert.match(r.control, /no-store/);
  assert.match(r.cookies[0], /^__Host-clock-flow=[A-Za-z0-9_-]{43};/);
  for (const key of ['Secure', 'HttpOnly', 'Path=/', 'SameSite=Lax']) assert.ok(r.cookies[0].includes(key));
  const { options, name } = r.body;
  assert.equal(options.user.name, name);
  assert.match(options.user.id, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(options.rp.id, 'clock.example.com');
  assert.equal(options.authenticatorSelection.userVerification, 'required');
  assert.equal(options.authenticatorSelection.residentKey, 'required');
  const second = await post(db, 'register/options');
  assert.notEqual(options.challenge, second.body.options.challenge);
  assert.notEqual(options.user.id, second.body.options.user.id);
});
test('challenges expire, are tied to a flow, and are consumed exactly once on a failed attempt', async () => {
  const db = await database();
  const start = await post(db, 'login/options');
  assert.equal(start.body.options.userVerification, 'required');
  assert.equal(start.body.options.rpId, 'clock.example.com');
  assert.equal(start.body.options.allowCredentials?.length || 0, 0);
  const cookie = start.cookies[0].split(';')[0];
  assert.equal((await post(db, 'register/verify', cookie)).body.error, 'AUTH_EXPIRED');
  assert.equal((await post(db, 'login/verify', cookie)).body.error, 'AUTH_FAILED');
  assert.equal((await post(db, 'login/verify', cookie)).body.error, 'AUTH_EXPIRED');
  const next = (await post(db, 'register/options')).cookies[0].split(';')[0];
  await db.prepare('UPDATE auth_challenges SET expires_at=?').bind(Date.now() - 1000).run();
  assert.equal((await post(db, 'register/verify', next)).body.error, 'AUTH_EXPIRED');
});
test('a fresh session is required for adding a credential to the existing account', async () => {
  const db = await database();
  const old = await seed(db, 610000);
  assert.equal((await post(db, 'add/options', old.cookie)).body.error, 'REAUTH_REQUIRED');
  const user = await seed(db);
  assert.equal((await post(db, 'register/options', user.cookie)).body.error, 'ALREADY_SIGNED_IN');
  const key = randomBytes(32).toString('base64url');
  await db.prepare('INSERT INTO passkeys (id,owner,name,public_key,counter,created_at) VALUES (?,?,?,?,?,?)')
    .bind(key, user.owner, 'CLOCK Demo', 'fixture', 0, Date.now()).run();
  const start = await post(db, 'add/options', user.cookie);
  assert.equal(start.body.options.user.id, user.owner);
  assert.deepEqual(start.body.options.excludeCredentials.map(v => v.id), [key]);
  const flow = start.cookies[0].split(';')[0];
  const other = await seed(db);
  assert.equal((await post(db, 'add/verify', other.cookie + '; ' + flow)).body.error, 'AUTH_EXPIRED');
});
test('expired or ambiguous cookies are rejected and logout invalidates both records', async () => {
  const db = await database();
  const expired = await seed(db, 600000, -1000);
  assert.equal(await session(req('logout', expired.cookie), db), null);
  const user = await seed(db);
  assert.equal((await session(req('logout', user.cookie), db)).owner, user.owner);
  assert.equal(await session(req('logout', user.cookie + '; ' + user.cookie), db), null);
  const flow = (await post(db, 'login/options', user.cookie)).cookies[0].split(';')[0];
  const logout = await post(db, 'logout', user.cookie + '; ' + flow);
  assert.equal(logout.body.ok, true);
  assert.equal(logout.cookies.length, 2);
  for (const item of logout.cookies) assert.match(item, /Max-Age=0/);
  assert.equal(await session(req('logout', user.cookie), db), null);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM auth_challenges').first()).n, 0);
});
