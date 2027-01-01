// CLOCK — discoverable WebAuthn credentials. Only call with an allowlisted origin.
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';

const SESSION = '__Host-clock-session';
const FLOW = '__Host-clock-flow';
const SESSION_SECONDS = 14 * 24 * 60 * 60;
const FLOW_SECONDS = 5 * 60;
const FRESH_MS = 10 * 60 * 1000;
const KEY_LIMIT = 8;
const algorithms = [-7, -257];

const bytes = () => crypto.getRandomValues(new Uint8Array(32));
const b64 = value => btoa(String.fromCharCode(...value))
  .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
function decode(value) {
  const input = value.replaceAll('-', '+').replaceAll('_', '/');
  return Uint8Array.from(atob(input.padEnd(Math.ceil(input.length / 4) * 4, '=')), c => c.charCodeAt(0));
}
async function digest(value) {
  return b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}
function cookie(key, value = '', seconds = 0) {
  return key + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + seconds;
}
async function tokenId(req, key) {
  const prefix = key + '=';
  const pairs = (req.headers.get('Cookie') || '').split(';').map(v => v.trim()).filter(v => v.startsWith(prefix));
  if (pairs.length !== 1) return null;
  const value = pairs[0].slice(prefix.length);
  return /^[A-Za-z0-9_-]{43}$/.test(value) ? digest(value) : null;
}
function json(value, status = 200, cookies = []) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store' });
  for (const item of cookies) headers.append('Set-Cookie', item);
  return Response.json(value, { status, headers });
}
const fail = (error = 'AUTH_FAILED', status = 400) => json({ error }, status);
const query = (db, sql, ...params) => db.prepare(sql).bind(...params);

async function lookup(db, id) {
  if (!id) return null;
  return query(db, 'SELECT owner,name,created_at AS createdAt,expires_at AS expiresAt FROM auth_sessions WHERE id=? AND expires_at>?',
    id, Date.now()).first();
}
export async function session(req, db) {
  return lookup(db, await tokenId(req, SESSION));
}

async function begin(db, flow, rpID, sessionId, current) {
  let owner = null;
  let name = null;
  let options;
  if (flow === 'login') {
    options = await generateAuthenticationOptions({ rpID, userVerification: 'required', timeout: 120000 });
  } else {
    const adding = flow === 'add';
    const userID = adding ? decode(current.owner) : bytes();
    owner = b64(userID);
    name = adding ? current.name : 'CLOCK ' + owner.slice(0, 8);
    const known = adding
      ? (await query(db, 'SELECT id FROM passkeys WHERE owner=?', owner).all()).results
      : [];
    if (known.length >= KEY_LIMIT) return fail('PASSKEY_LIMIT', 409);
    options = await generateRegistrationOptions({
      rpID, rpName: 'CLOCK', userID, userName: name, userDisplayName: name,
      attestationType: 'none', timeout: 120000, supportedAlgorithmIDs: algorithms,
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
      excludeCredentials: known.map(({ id }) => ({ id })),
    });
  }
  // Keep only digests of bearer cookies. The actual challenge is public.
  const token = b64(bytes());
  const now = Date.now();
  await db.batch([
    query(db, 'DELETE FROM auth_challenges WHERE id IN (SELECT id FROM auth_challenges WHERE expires_at<=? LIMIT 64)', now),
    query(db, 'DELETE FROM auth_sessions WHERE id IN (SELECT id FROM auth_sessions WHERE expires_at<=? LIMIT 64)', now),
    query(db, 'INSERT INTO auth_challenges (id,flow,owner,name,challenge,session_id,expires_at) VALUES (?,?,?,?,?,?,?)',
      await digest(token), flow, owner, name, options.challenge, current ? sessionId : null, now + FLOW_SECONDS * 1000),
  ]);
  return json(flow === 'register' ? { options, name } : { options }, 200, [cookie(FLOW, token, FLOW_SECONDS)]);
}

async function finish(req, db, flow, response, origin, rpID, sessionId, current) {
  const flowId = await tokenId(req, FLOW);
  if (!flowId) return fail('AUTH_EXPIRED');
  // A single write claims the challenge, even when two POSTs arrive together.
  const attempt = await query(db,
    'DELETE FROM auth_challenges WHERE id=? AND flow=? AND expires_at>? RETURNING owner,name,challenge,session_id',
    flowId, flow, Date.now()).first();
  if (!attempt || attempt.session_id !== (current ? sessionId : null)) return fail('AUTH_EXPIRED');
  if (flow === 'add' && attempt.owner !== current.owner) return fail('AUTH_EXPIRED');
  if (typeof response?.id !== 'string' || response.id.length > 1400 || response.id !== response.rawId) return fail();
  const expected = {
    response, expectedChallenge: attempt.challenge, expectedOrigin: origin, expectedRPID: rpID,
    requireUserVerification: true,
  };
  let { owner, name } = attempt;
  if (flow === 'login') {
    const key = await query(db,
      'SELECT id,owner,name,public_key,counter FROM passkeys WHERE id=?', response.id).first();
    // Discoverable sign-in must supply the matching opaque user handle.
    if (!key || response.response?.userHandle !== key.owner) return fail();
    let check;
    try {
      check = await verifyAuthenticationResponse({
        ...expected, credential: { id: key.id, publicKey: decode(key.public_key), counter: key.counter },
      });
    } catch { return fail(); }
    if (!check.verified) return fail();
    const { newCounter } = check.authenticationInfo;
    // Some synced credentials always return 0. For counters that advance,
    // ensure the same previous value cannot win two concurrent updates.
    if (newCounter !== key.counter) {
      const updated = await query(db,
        'UPDATE passkeys SET counter=? WHERE id=? AND counter=? RETURNING id',
        newCounter, key.id, key.counter).first();
      if (!updated) return fail();
    }
    owner = key.owner;
    name = key.name;
  } else {
    let check;
    try {
      check = await verifyRegistrationResponse({ ...expected, supportedAlgorithmIDs: algorithms });
    } catch { return fail(); }
    const key = check.registrationInfo?.credential;
    if (!check.verified || !key || key.id !== response.id || response.clientExtensionResults?.credProps?.rk === false) return fail();
    const now = Date.now();
    const guard = flow === 'add'
      ? ' AND EXISTS (SELECT 1 FROM auth_sessions WHERE id=? AND owner=? AND created_at>? AND expires_at>?)'
      : '';
    const args = flow === 'add' ? [sessionId, owner, now - FRESH_MS, now] : [];
    const inserted = await query(db,
      'INSERT INTO passkeys (id,owner,name,public_key,counter,created_at) SELECT ?,?,?,?,?,? ' +
      'WHERE (SELECT count(*) FROM passkeys WHERE owner=?)<?' + guard +
      ' ON CONFLICT(id) DO NOTHING RETURNING id',
      key.id, owner, name, b64(key.publicKey), key.counter, now, owner, KEY_LIMIT, ...args).first();
    if (!inserted) {
      if (flow === 'add' && !await lookup(db, sessionId)) return fail('REAUTH_REQUIRED', 401);
      return fail('PASSKEY_EXISTS', 409);
    }
  }
  const token = b64(bytes());
  const now = Date.now();
  await db.batch([
    query(db, 'DELETE FROM auth_sessions WHERE id=?', sessionId),
    query(db, 'INSERT INTO auth_sessions (id,owner,name,created_at,expires_at) VALUES (?,?,?,?,?)',
      await digest(token), owner, name, now, now + SESSION_SECONDS * 1000),
  ]);
  return json({ ok: true }, 200, [cookie(SESSION, token, SESSION_SECONDS), cookie(FLOW)]);
}

export async function identity(req, db, path, body, origin) {
  const action = /^\/api\/auth\/(register|login|add)\/(options|verify)$/.exec(path);
  if (!action && path !== '/api/auth/logout') return null;
  if (req.method !== 'POST') return fail('METHOD', 405);
  if (!origin || req.headers.get('Origin') !== origin) return fail('AUTH_FAILED', 403);
  const sessionId = await tokenId(req, SESSION);
  if (!action) {
    await db.batch([
      query(db, 'DELETE FROM auth_sessions WHERE id=?', sessionId),
      query(db, 'DELETE FROM auth_challenges WHERE id=?', await tokenId(req, FLOW)),
    ]);
    return json({ ok: true }, 200, [cookie(SESSION), cookie(FLOW)]);
  }
  const [, flow, stage] = action;
  const current = await lookup(db, sessionId);
  if (flow === 'register' && current) return fail('ALREADY_SIGNED_IN', 409);
  if (flow === 'add') {
    if (!current) return fail('AUTH_REQUIRED', 401);
    if (Date.now() - current.createdAt >= FRESH_MS) return fail('REAUTH_REQUIRED', 401);
  }
  const rpID = new URL(origin).hostname;
  if (stage === 'options') return begin(db, flow, rpID, sessionId, current);
  return finish(req, db, flow, body?.response, origin, rpID, sessionId, current);
}
