// Checks that a call came from Sim Hours and is fresh:
//   Authorization: Bearer <registration secret>
//   X-SimHours-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">
import crypto from 'node:crypto';

const eq = (a, b) => {
  const A = Buffer.from(String(a)), B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
};

export function sign(secret, rawBody, t = Math.floor(Date.now() / 1000)) {
  const v1 = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  return `t=${t},v1=${v1}`;
}

export function verify({ secret, headers, rawBody, toleranceS = 300, now = Date.now() }) {
  if (!secret) return { ok: true, warning: 'no registration secret configured; auth is off' };
  const auth = String(headers.authorization || '');
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m || !eq(m[1].trim(), secret)) return { ok: false, code: 401, reason: 'bad or missing bearer token' };
  const sig = String(headers['x-simhours-signature'] || '');
  if (!sig) return { ok: false, code: 401, reason: 'missing X-SimHours-Signature' };
  const parts = Object.fromEntries(sig.split(',').map(p => p.trim().split('=')).filter(x => x.length === 2));
  const t = Number(parts.t);
  if (!Number.isFinite(t)) return { ok: false, code: 401, reason: 'signature has no timestamp' };
  if (Math.abs(now / 1000 - t) > toleranceS) return { ok: false, code: 401, reason: 'signature timestamp is not fresh' };
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  const given = sig.split(',').map(p => p.trim()).filter(p => p.startsWith('v1=')).map(p => p.slice(3));
  if (!given.some(g => eq(g, expected))) return { ok: false, code: 401, reason: 'signature does not match' };
  return { ok: true };
}
