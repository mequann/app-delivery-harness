// Standard Webhooks (https://www.standardwebhooks.com), as Factory contract v1 uses
// for every call to the front door and every webhook to an app:
//   webhook-id, webhook-timestamp (unix seconds),
//   webhook-signature: "v1,<base64 HMAC-SHA256 of '<id>.<timestamp>.<raw body>'>" (space-separated list)
// The key is the base64 part of a "whsec_..." secret.
import crypto from 'node:crypto';

const eq = (a, b) => {
  const A = Buffer.from(String(a)), B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
};
// shortcut: a secret without the whsec_ prefix is used as raw bytes, so local tests can pass plain strings.
const keyOf = (secret) => secret.startsWith('whsec_') ? Buffer.from(secret.slice(6), 'base64') : Buffer.from(secret);
const hmac = (key, id, t, rawBody) => crypto.createHmac('sha256', key).update(`${id}.${t}.${rawBody}`).digest('base64');
const mac = (secret, id, t, rawBody) => hmac(keyOf(secret), id, t, rawBody);
// The brief says "keyed with your whsec_ secret" without saying how; the standard decodes it,
// but we also accept the whole secret string as the key. shortcut: drop the fallback once Sim Hours is confirmed.
const keys = (secret) => [['decoded', keyOf(secret)], ['raw', Buffer.from(secret)]];

/** Headers that sign rawBody the way Sim Hours does. */
export function sign(secret, rawBody, { id = `msg_${crypto.randomUUID()}`, t = Math.floor(Date.now() / 1000) } = {}) {
  return { 'webhook-id': id, 'webhook-timestamp': String(t), 'webhook-signature': `v1,${mac(secret, id, t, rawBody)}` };
}

// The brief's other scheme: Authorization: Bearer <secret> and
// X-SimHours-Signature: t=<unix s>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">.
function verifySimHours({ secret, headers, rawBody, toleranceS, now }) {
  const parts = Object.fromEntries(String(headers['x-simhours-signature']).split(',').map(p => p.trim().split('=')));
  const t = Number(parts.t);
  if (!Number.isFinite(t) || !parts.v1) return { ok: false, code: 401, reason: 'malformed X-SimHours-Signature' };
  if (Math.abs(now / 1000 - t) > toleranceS) return { ok: false, code: 401, reason: 'signature timestamp is not fresh' };
  const bearer = String(headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (bearer && !eq(bearer, secret)) return { ok: false, code: 401, reason: 'bearer does not match' };
  for (const [variant, key] of keys(secret)) {
    if (eq(parts.v1, crypto.createHmac('sha256', key).update(`${t}.${rawBody}`).digest('hex'))) return { ok: true, id: `sh_${t}_${parts.v1.slice(0, 12)}`, variant: `simhours-${variant}` };
  }
  return { ok: false, code: 401, reason: 'signature does not match' };
}

export function verify({ secret, headers, rawBody, toleranceS = 300, now = Date.now() }) {
  if (!secret) return { ok: true, warning: 'no secret configured; auth is off' };
  if (headers['x-simhours-signature'] && !headers['webhook-signature']) return verifySimHours({ secret, headers, rawBody, toleranceS, now });
  const id = String(headers['webhook-id'] || ''), t = Number(headers['webhook-timestamp']), sigs = String(headers['webhook-signature'] || '');
  if (!id || !Number.isFinite(t) || !sigs) return { ok: false, code: 401, reason: 'missing webhook-id, webhook-timestamp or webhook-signature' };
  if (Math.abs(now / 1000 - t) > toleranceS) return { ok: false, code: 401, reason: 'webhook-timestamp is not fresh' };
  const given = sigs.split(' ').filter(s => s.startsWith('v1,')).map(s => s.slice(3));
  for (const [variant, key] of keys(secret)) {
    const expected = hmac(key, id, t, rawBody);
    if (given.some(g => eq(g, expected))) return { ok: true, id, variant };
  }
  // Shapes only, never secrets: enough to see which part of the scheme differs.
  const shape = { headers: Object.keys(headers).filter(h => /webhook|signature|auth/i.test(h)), sig: sigs.split(' ').map(x => `${x.split(',')[0]},len${(x.split(',')[1] || '').length}`), skew_s: Math.round(now / 1000 - t), id_len: id.length, body_len: rawBody.length, secret_len: secret.length };
  return { ok: false, code: 401, reason: 'signature does not match', shape };
}
