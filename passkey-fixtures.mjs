// End-to-end HTTP contract tests. Only the platform authenticator is simulated.
// Fresh keys stay in process. Tests use in-memory requests or a loopback server.
import assert from 'node:assert/strict';
import { createHash, KeyObject, randomBytes, sign, webcrypto } from 'node:crypto';
import { isoCBOR } from '@simplewebauthn/server/helpers';

const b64 = bytes => Buffer.from(bytes).toString('base64url');
const sha256 = bytes => createHash('sha256').update(bytes).digest();
const cbor = pairs => Buffer.from(isoCBOR.encode(new Map(pairs)));
const UP = 0x01, UV = 0x04, BE = 0x08, BS = 0x10, AT = 0x40;

function clientData(type, challenge, origin) {
  return Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
}

// A synced, user-verified passkey with a zero signature counter.
function authenticatorData(rpID, extraFlags = 0) {
  return Buffer.concat([
    sha256(rpID), Buffer.from([UP | UV | BE | BS | extraFlags]), Buffer.alloc(4),
  ]);
}

async function request(http, path, method = 'GET', body) {
  const { status, data } = await http(path, method, body);
  assert.ok(status >= 200 && status < 300,
    `${method} ${path} returned ${status} ${data?.error || ''}`);
  return data;
}

async function enroll(http, mode = 'register') {
  const { origin } = http;
  const rpID = new URL(origin).hostname;
  const path = '/api/auth/' + mode;
  const { options } = await request(http, path + '/options', 'POST', {});
  assert.equal(options.rp.id, rpID);
  assert.ok(options.pubKeyCredParams.some(({ alg }) => alg === -7));
  assert.equal(options.authenticatorSelection.userVerification, 'required');
  const { publicKey, privateKey } = await webcrypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'],
  );
  const raw = Buffer.from(await webcrypto.subtle.exportKey('raw', publicKey));
  const cose = cbor([
    [1, 2], [3, -7], [-1, 1], // EC2, ES256, P-256
    [-2, raw.subarray(1, 33)], [-3, raw.subarray(33)],
  ]);
  const idBytes = randomBytes(32);
  const id = b64(idBytes);
  const authData = Buffer.concat([
    authenticatorData(rpID, AT), Buffer.alloc(16), Buffer.from([0, idBytes.length]), idBytes, cose,
  ]);
  const attestation = cbor([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData]]);
  const credential = {
    type: 'public-key', id, rawId: id, authenticatorAttachment: 'platform',
  };
  const result = await request(http, path + '/verify', 'POST', {
    response: {
      ...credential,
      clientExtensionResults: { credProps: { rk: true } },
      response: {
        clientDataJSON: b64(clientData('webauthn.create', options.challenge, origin)),
        attestationObject: b64(attestation), transports: ['internal', 'hybrid'],
        authenticatorData: b64(authData), publicKeyAlgorithm: -7,
        publicKey: b64(await webcrypto.subtle.exportKey('spki', publicKey)),
      },
    },
  });
  assert.equal(result.ok, true);
  return { credential, privateKey, userHandle: options.user.id };
}

async function signIn(http, key) {
  const { origin } = http;
  const rpID = new URL(origin).hostname;
  const path = '/api/auth/login';
  const { options } = await request(http, path + '/options', 'POST', {});
  assert.equal(options.rpId, rpID);
  assert.equal(options.userVerification, 'required');
  assert.equal(options.allowCredentials?.length ?? 0, 0);
  const json = clientData('webauthn.get', options.challenge, origin);
  const authData = authenticatorData(rpID);
  // Node emits the DER encoding expected for WebAuthn ES256 assertions.
  const signature = sign('sha256', Buffer.concat([authData, sha256(json)]), KeyObject.from(key.privateKey));
  const result = await request(http, path + '/verify', 'POST', {
    response: {
      ...key.credential, clientExtensionResults: {},
      response: {
        clientDataJSON: b64(json), authenticatorData: b64(authData),
        signature: b64(signature), userHandle: key.userHandle,
      },
    },
  });
  assert.equal(result.ok, true);
}

function configuration(at, message) {
  return {
    at, message, zone: 'Asia/Tokyo', title: '', url: 'https://example.org/curtain-call',
    duration: 0, effect: 'particles',
    links: [
      { label: 'Gallery', url: 'https://example.org/gallery' },
      { label: 'Access', url: 'https://example.org/access' },
    ],
  };
}

export { configuration, enroll, request, signIn };
