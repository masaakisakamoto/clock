/* CLOCK Studio — portable scheduling and fragment links. No network or storage. */
(() => {
  'use strict';

  function fail(code) {
    throw Object.assign(new Error(code), { code });
  }

  const formatters = new Map();
  function formatter(zone) {
    if (formatters.has(zone)) return formatters.get(zone);
    if (typeof zone !== 'string' || zone.length > 64 ||
        !/^[A-Za-z][A-Za-z0-9_+.-]*(?:\/[A-Za-z0-9_+.-]+)*$/.test(zone)) {
      fail('ZONE_INVALID');
    }
    let fmt;
    try {
      fmt = new Intl.DateTimeFormat('en-GB-u-ca-gregory-nu-latn', {
        timeZone: zone, hourCycle: 'h23',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', era: 'short'
      });
    } catch {
      fail('ZONE_INVALID');
    }
    if (formatters.size >= 12) formatters.delete(formatters.keys().next().value);
    formatters.set(zone, fmt);
    return fmt;
  }

  function localAt(ms, zone) {
    if (!Number.isSafeInteger(ms) || Math.abs(ms) > 8640000000000000) fail('TIME_INVALID');
    const parts = {};
    for (const { type, value } of formatter(zone).formatToParts(ms)) parts[type] = value;
    if (parts.era === 'BC' || parts.year.length > 4) fail('TIME_INVALID');
    return parts.year.padStart(4, '0') + '-' + parts.month + '-' + parts.day +
      'T' + parts.hour + ':' + parts.minute + ':' + parts.second;
  }

  // Interpret a wall clock in the selected zone, regardless of the viewer's zone.
  // Each offset near a transition is a candidate. Round-trip each one so a gap
  // never silently advances and a repeated hour never picks a side for the user.
  function toEpoch(local, zone) {
    if (typeof local !== 'string' ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$/.test(local) ||
        local.startsWith('0000')) fail('TIME_INVALID');
    const wall = local.length === 16 ? local + ':00' : local;
    const naive = Date.parse(wall + 'Z');
    if (!Number.isFinite(naive) || new Date(naive).toISOString().slice(0, 19) !== wall) {
      fail('TIME_INVALID');
    }
    formatter(zone);
    const candidates = new Set();
    for (const hours of [-36, -12, 0, 12, 36]) {
      const sample = naive + hours * 3600000;
      if (new Date(sample).getUTCFullYear() < 1 || new Date(sample).getUTCFullYear() > 9999) continue;
      let offset;
      try {
        offset = Date.parse(localAt(sample, zone) + 'Z') - sample;
      } catch (error) {
        if (error.code === 'TIME_INVALID') continue;
        throw error;
      }
      candidates.add(naive - offset);
    }
    const matches = [...candidates].filter(ms => localAt(ms, zone) === wall);
    if (!matches.length) fail('TIME_GAP');
    if (matches.length !== 1) fail('TIME_AMBIGUOUS');
    return matches[0];
  }

  const utf8 = new TextEncoder();
  // Reject invisible controls, direction overrides and unpaired UTF-16 units.
  const invalidText = /[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069\ud800-\udfff]/u;
  function url(text) {
    if (typeof text !== 'string') fail('URL_INVALID');
    const source = text.trim();
    if (!/^https:\/\/[^/?#]/i.test(source) || invalidText.test(source) ||
        /\\/.test(source) || /^https:\/\/[^/?#]*@/i.test(source)) fail('URL_INVALID');
    let destination;
    try {
      destination = new URL(source);
    } catch {
      fail('URL_INVALID');
    }
    if (destination.protocol !== 'https:' || !destination.hostname ||
        destination.username || destination.password) fail('URL_INVALID');
    if (utf8.encode(destination.href).length > 480) fail('URL_TOO_LONG');
    return destination.href;
  }

  function message(value) {
    if (typeof value !== 'string' || value.length > 160 || [...value].length > 80 ||
        invalidText.test(value)) fail('MESSAGE_INVALID');
    return value;
  }

  function label(value) {
    if (typeof value !== 'string' || value.length > 64 || [...value].length > 32 ||
        invalidText.test(value) || !value.replace(/[\s\u200b-\u200f\u2060]/g, '')) {
      fail('LABEL_INVALID');
    }
    return value;
  }

  function validate(config) {
    if (!config || typeof config !== 'object') fail('SHARE_INVALID');
    const { at, zone, effect, title = '', duration } = config;
    localAt(at, zone);
    if (typeof title !== 'string' || title.length > 120 || [...title].length > 60 ||
        invalidText.test(title)) fail('TITLE_INVALID');
    if (!['particles', 'minimal'].includes(effect) || ![0, 15, 30, 60, 120].includes(duration)) {
      fail('SHARE_INVALID');
    }
    const clock = { at, zone, url: url(config.url), effect, title, duration };
    if (!('message' in config) && !('links' in config)) return clock;

    // Reject incomplete v2 input rather than silently dropping either field.
    clock.message = message(config.message);
    if (!Array.isArray(config.links) || config.links.length !== 2) fail('SHARE_INVALID');
    clock.links = Array.from(config.links, link => {
      if (!link || typeof link !== 'object' || Array.isArray(link)) fail('SHARE_INVALID');
      return { label: label(link.label), url: url(link.url) };
    });
    return clock;
  }

  // Versioned, URL-safe serialization only. Anyone with the link can read and
  // change the destination before the reveal. Only use public destinations.
  function pack({ at, zone, url, effect, title, duration, message, links }) {
    const fields = [at, zone, url, effect, title, duration];
    const data = links ? [2, ...fields, message, links] : [1, ...fields];
    const bytes = utf8.encode(JSON.stringify(data));
    return '#time=' + btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function encode(config) {
    return pack(validate(config));
  }

  function decode(hash) {
    if (typeof hash !== 'string' || hash.length > 4096 || !/^#time=[\w-]+$/.test(hash)) {
      fail('SHARE_INVALID');
    }
    try {
      const binary = atob(hash.slice(6).replace(/-/g, '+').replace(/_/g, '/'));
      const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
      const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      if (!Array.isArray(data)) fail('SHARE_INVALID');
      const [version, at, zone, destination, effect, title, duration, message, links] = data;
      if (!(version === 1 && data.length === 7) && !(version === 2 && data.length === 9)) {
        fail('SHARE_INVALID');
      }
      const clock = { at, zone, url: destination, effect, title, duration };
      const config = validate(version === 2 ? { ...clock, message, links } : clock);
      if (pack(config) !== hash) fail('SHARE_INVALID');
      return config;
    } catch {
      fail('SHARE_INVALID');
    }
  }

  // Derive state from absolute time on every tick and on return from sleep.
  // A zero duration leaves the QR visible indefinitely.
  function phase({ at, duration }, now = Date.now()) {
    if (now < at) return 'waiting';
    return duration === 0 || now < at + duration * 1000 ? 'live' : 'after';
  }

  globalThis.TimeCore = Object.freeze({ toEpoch, localAt, url, message, label, encode, decode, phase });
})();
