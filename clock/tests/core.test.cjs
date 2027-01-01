// Run from the source directory: node --test tests/core.test.cjs
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../core.js');
const { toEpoch, localAt, url, encode, decode, phase } = globalThis.TimeCore;

const target = Date.UTC(2027, 0, 1, 11, 27);
const sample = {
  at: target, zone: 'Asia/Tokyo', url: 'https://example.org/reveal?edition=1#art',
  title: 'One moment · 世界の時計 🌏', effect: 'particles', duration: 60
};
const expectError = (fn, code) => assert.throws(fn, { code });
const rawShare = data => '#time=' + Buffer.from(JSON.stringify(data)).toString('base64url');

test('one instant maps to multiple local clocks, including a non-hour offset', () => {
  for (const [zone, expected] of [
    ['Asia/Tokyo', '2027-01-01T20:27:00'],
    ['Europe/London', '2027-01-01T11:27:00'],
    ['America/New_York', '2027-01-01T06:27:00'],
    ['Asia/Kathmandu', '2027-01-01T17:12:00'],
    ['Pacific/Kiritimati', '2027-01-02T01:27:00']
  ]) {
    assert.equal(localAt(target + 999, zone), expected);
    assert.equal(toEpoch(expected, zone), target);
    assert.equal(toEpoch(expected.slice(0, 16), zone), target);
  }
});

test('midnight, leap day and second-precision times round-trip', () => {
  for (const local of ['2028-02-29T00:00:00', '2030-12-31T23:59:59', '2031-01-01T00:00:01']) {
    assert.equal(localAt(toEpoch(local, 'Asia/Tokyo'), 'Asia/Tokyo'), local);
  }
  assert.equal(toEpoch('1970-01-01T00:00', 'UTC'), 0);
});

test('invalid dates and unknown zones fail without timezone fallback', () => {
  for (const x of ['2027-02-29T06:27', '2027-02-00T01:00', '2027-11-01T24:00',
    '2027-01-01T09:00Z', '2027-01-01T09:00:60', '2027-01-01T09:00:00.001', '', null]) {
    expectError(() => toEpoch(x, 'Asia/Tokyo'), 'TIME_INVALID');
  }
  for (const z of ['Example/Unknown', undefined, '', '+08:00']) {
    expectError(() => localAt(target, z), 'ZONE_INVALID');
  }
  expectError(() => localAt(NaN, 'UTC'), 'TIME_INVALID');
});

test('DST gaps and folds cannot silently change the chosen time', () => {
  const zone = 'America/New_York';
  expectError(() => toEpoch('2027-03-14T02:30', zone), 'TIME_GAP');
  expectError(() => toEpoch('2027-11-07T01:30', zone), 'TIME_AMBIGUOUS');
  assert.equal(toEpoch('2027-03-14T03:00', zone), Date.UTC(2027, 2, 14, 7));
  assert.equal(toEpoch('2027-11-07T02:00', zone), Date.UTC(2027, 10, 7, 7));
});

test('a 30-minute DST shift and a skipped calendar day are handled', () => {
  expectError(() => toEpoch('2027-04-04T01:45', 'Australia/Lord_Howe'), 'TIME_AMBIGUOUS');
  expectError(() => toEpoch('2027-10-03T02:15', 'Australia/Lord_Howe'), 'TIME_GAP');
  expectError(() => toEpoch('2011-12-30T09:00', 'Pacific/Apia'), 'TIME_GAP');
});

test('HTTPS normalization preserves the destination, query and fragment', () => {
  assert.equal(url('  HTTPS://EXAMPLE.ORG:443/hello world?q=12#one  '), 'https://example.org/hello%20world?q=12#one');
  assert.equal(url('https://例え.テスト/時'), 'https://xn--r8jz45g.xn--zckzah/%E6%99%82');
  assert.equal(url('https://example.org'), 'https://example.org/');
  assert.equal(url('https://example.org/@mine?mail=me@site'), 'https://example.org/@mine?mail=me@site');
});

test('invalid or ambiguous destinations and credentials are rejected', () => {
  for (const x of [null, '', '//example.org', 'https:///example.org', 'file:///local',
    'http://example.org', 'data:text/plain,example', 'javascript:void(0)', 'https://',
    'https://me:pw@example.org', 'https://@example.org', 'https://example.org:65536',
    'https://example.org\\test', 'https://ex\nample.org', 'https://example.org/\u202eabc']) {
    expectError(() => url(x), 'URL_INVALID');
  }
});

test('the 480-byte QR limit applies after URL serialization', () => {
  const prefix = 'https://example.org/';
  const max = prefix.padEnd(480, 'x');
  assert.equal(url(max), max);
  expectError(() => url(max + 'x'), 'URL_TOO_LONG');
  expectError(() => url(prefix + '時'.repeat(52)), 'URL_TOO_LONG');
});

test('the shared clock preserves Unicode, handles missing titles, and is deterministic', () => {
  for (const duration of [0, 15, 30, 60, 120]) {
    for (const effect of ['particles', 'minimal']) {
      const config = { ...sample, duration, effect };
      const hash = encode(config);
      assert.match(hash, /^#time=[\w-]+$/);
      assert.deepEqual(decode(hash), config);
      assert.equal(encode(decode(hash)), hash);
    }
  }
  const { title, ...untitled } = sample;
  assert.equal(decode(encode(untitled)).title, '');
  const max = { ...sample, title: '🌏'.repeat(60), url: 'https://example.org/'.padEnd(480, 'x') };
  assert.deepEqual(decode(encode(max)), max);
});

test('invalid config is rejected before sharing', () => {
  for (const delta of [{ effect:'other' }, { duration: -1 }, { duration: '60' }, { duration: 42 }]) {
    expectError(() => encode({ ...sample, ...delta }), 'SHARE_INVALID');
  }
  for (const title of ['a'.repeat(61), '🌏'.repeat(61), '\u202e', '\n', null, 42]) {
    expectError(() => encode({ ...sample, title }), 'TITLE_INVALID');
  }
  for (const at of [1.1, NaN, Infinity, Number.MAX_SAFE_INTEGER, '0']) {
    expectError(() => encode({ ...sample, at }), 'TIME_INVALID');
  }
});

test('the decoder validates version, encoding, shape, bounds and all fields', () => {
  const data = [1, target, sample.zone, sample.url, sample.effect, sample.title, sample.duration];
  for (const hash of ['#time=', '#time=?!', '#time=_w', '#time=' + 'A'.repeat(5000), null, '',
    rawShare([2, ...data.slice(1)]), rawShare({}), rawShare(data.slice(0, -1)),
    rawShare([...data, 1]), rawShare([1, target, sample.zone, 'http://example.org', ...data.slice(4)]),
    rawShare([1, target, 'Fake/Zone', ...data.slice(3)]), rawShare([...data.slice(0, -1), -1])]) {
    expectError(() => decode(hash), 'SHARE_INVALID');
  }
});

test('the reveal begins at the exact millisecond and ends on the exclusive boundary', () => {
  assert.equal(phase(sample, target - 1), 'waiting');
  assert.equal(phase(sample, target), 'live');
  assert.equal(phase(sample, target + 59999), 'live');
  assert.equal(phase(sample, target + 60000), 'after');
  assert.equal(phase(sample, target + 86400000), 'after');
  assert.equal(phase({ ...sample, duration: 0 }, target + 86400000), 'live');
});

const { message, label } = globalThis.TimeCore;
const v2 = {
  ...sample, title: '', message: 'See you at 20:27 · この瞬間を一緒に 🌎',
  links: [
    { label: '作品を開く', url: 'https://example.org/work?x=2#next' },
    { label: 'About the artist', url: 'https://example.com/' }
  ]
};

test('previously issued v1 links remain byte-for-byte identical', () => {
  const legacy = rawShare([1, target, sample.zone, sample.url, sample.effect, sample.title, 60]);
  assert.equal(encode(sample), legacy);
  assert.deepEqual(decode(legacy), sample);
});

test('v2 preserves both links, their order and even an empty message', () => {
  for (const text of [v2.message, '']) {
    const config = { ...v2, message: text };
    const hash = encode(config);
    const expected = [2, target, v2.zone, v2.url, v2.effect, '', 60, text, v2.links];
    assert.equal(hash, rawShare(expected));
    assert.deepEqual(decode(hash), config);
    assert.equal(encode(decode(hash)), hash);
  }
});

test('field validators accept Unicode, count code points and reject hidden controls', () => {
  assert.equal(message(''), '');
  assert.equal(message('🌐'.repeat(80)), '🌐'.repeat(80));
  assert.equal(label('📘'.repeat(32)), '📘'.repeat(32));
  for (const text of ['🌐'.repeat(81), '\n', '\u202e', '\ud800', 0, null, undefined]) {
    expectError(() => message(text), 'MESSAGE_INVALID');
    expectError(() => encode({ ...v2, message: text }), 'MESSAGE_INVALID');
  }
  for (const text of ['', '　  ', '\u200b', '📘'.repeat(33), '\r', '\u2069', '\udfff', {}, null, undefined]) {
    expectError(() => label(text), 'LABEL_INVALID');
    expectError(() => encode({ ...v2, links: [v2.links[0], { ...v2.links[1], label: text }] }), 'LABEL_INVALID');
  }
});

test('incomplete v2 configuration never downgrades silently to v1', () => {
  expectError(() => encode({ ...sample, message: '' }), 'SHARE_INVALID');
  expectError(() => encode({ ...sample, links: v2.links }), 'MESSAGE_INVALID');
  for (const links of [null, [], [v2.links[0]], [...v2.links, v2.links[0]], [null, {}], Array(2)]) {
    expectError(() => encode({ ...v2, links }), 'SHARE_INVALID');
  }
});

test('both link destinations use the same HTTPS normalization and byte limits as the QR', () => {
  for (const index of [0, 1]) {
    const config = value => ({
      ...v2, links: v2.links.map((link, i) => i === index ? { ...link, url: value } : link)
    });
    const raw = 'HTTPS://例え.テスト/時';
    assert.equal(decode(encode(config(raw))).links[index].url, url(raw));
    for (const value of ['javascript:void(0)', 'http://example.org/', 'https://me@example.org/', '']) {
      expectError(() => encode(config(value)), 'URL_INVALID');
    }
    expectError(() => encode(config(v2.url.padEnd(481, 'x'))), 'URL_TOO_LONG');
  }
});

test('a v2 fragment can carry all maximum-length fields at the same time', () => {
  const max = {
    ...v2, title: '🌏'.repeat(60), message: '🌏'.repeat(80), url: v2.url.padEnd(480, 'x'),
    links: v2.links.map(link => ({ label: '🌏'.repeat(32), url: link.url.padEnd(480, 'x') }))
  };
  const hash = encode(max);
  assert.ok(hash.length > 2048);
  assert.deepEqual(decode(hash), max);
});

test('malformed v2 data, unsafe destinations and mismatched versions fail on decoding', () => {
  const base = [2, target, v2.zone, v2.url, v2.effect, '', 60, v2.message, v2.links];
  const malformed = [
    [1, ...base.slice(1)], [3, ...base.slice(1)], base.slice(0, 8), [...base, null],
    [...base.slice(0, 7), 'a'.repeat(81), v2.links],
    [...base.slice(0, 8), [v2.links[0]]],
    [...base.slice(0, 8), [v2.links[0], { label: '', url: v2.url }]],
    [...base.slice(0, 8), [v2.links[0], { label: 'Bad', url: 'http://example.org/' }]]
  ];
  for (const data of malformed) expectError(() => decode(rawShare(data)), 'SHARE_INVALID');
});
