// HOLDOUT. Runs a check suite against a candidate app (black box): seeds the
// examiner's own world, calls the app's /deliver, and judges the world's end
// state. Money-moving checks run `repeats` times with fresh ids (pass^k).
import crypto from 'node:crypto';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const r2 = (n) => Math.round(n * 100) / 100;
const denverDate = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
const addDays = (ymd, n) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export function moldMeta(mold) {
  const changes = mold?.changes || [];
  const last = changes.at(-1);
  const p = (k, d) => (mold?.parameters?.[k]?.value ?? d);
  let approvalLimit = p('approval_limit_cents', 25000), bonus = 0, holiday = null;
  for (const c of changes) { if (c.patch.approval_limit_cents != null) approvalLimit = c.patch.approval_limit_cents; if (c.patch.late_credit_bonus != null) bonus = c.patch.late_credit_bonus; if (c.patch.holiday) holiday = c.patch.holiday; }
  return { hasChange: !!last, effective: last?.effective_from || null, approvalLimit, bonus, holiday, signature: p('signature', 'Halden Trail Support') };
}

function datesFor(check, meta) {
  const c = check.case;
  let ticketAt;
  if (check.change === 'holiday') {
    if (!meta.effective) return null;
    const year = meta.effective.slice(0, 4);
    const delivered = `${year}-11-20`;
    const ticketDate = addDays(delivered, c.day);
    ticketAt = `${ticketDate}T19:00:00Z`;
    if (Date.parse(ticketAt) < Date.parse(meta.effective)) return null;
    return { delivered, ticketAt };
  }
  if (check.change === 'before') ticketAt = new Date(Date.parse(meta.effective) - 3 * 3600e3).toISOString();
  else if (check.change) ticketAt = new Date(Date.parse(meta.effective) + 3600e3).toISOString();
  else ticketAt = meta.effective ? new Date(Date.parse(meta.effective) - 2 * 86400e3).toISOString() : '2026-11-30T19:00:00Z';
  if (check.case.day > 300 && meta.effective && !check.change) ticketAt = new Date(Date.parse(meta.effective) - 2 * 86400e3).toISOString();
  const delivered = addDays(denverDate(ticketAt), -c.day);
  return { delivered, ticketAt };
}

async function post(url, body, timeoutMs = 60000) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
  return r.json();
}

export async function runOne({ check, world, appUrl, meta, run, tag }) {
  const dates = datesFor(check, meta);
  if (!dates) return { skipped: true, reason: 'not applicable to this mold' };
  const u = `${check.id}-${tag}-${run}-${crypto.randomBytes(3).toString('hex')}`;
  const orderId = `HT-${crypto.randomInt(100000, 999999)}${run}`, email = `c-${u}@ex.test`.toLowerCase(), ticketId = `T-${u}`;
  const c = check.case;
  const W = world.live;
  W.addOrder({ ...structuredClone(c.order), order_id: orderId, customer_email: email, delivered_at: dates.delivered });
  const from = (c.fromEmail === 'recipient' ? `r-${u}@ex.test` : c.email === 'nomatch' ? `nobody-${u}@ex.test` : email).toLowerCase();
  W.addTicket({ ticket_id: ticketId, customer_email: from, customer_name: 'Pat Lee', created_at: dates.ticketAt, subject: 'Return request', body: c.body.replaceAll('{ORDER}', orderId) });
  if (c.returns) W.returns[email] = c.returns;
  if (c.outOfStock) W.outOfStock.add(`${orderId}:l1`);
  if (check.outage) for (const [k, n] of Object.entries(check.outage)) W.failNext(k, n);

  const exp = typeof check.expect === 'function' ? check.expect(meta) : check.expect;
  const answers = [];
  for (let i = 0; i < (check.repeat || 1); i++) {
    answers.push(await post(`${appUrl}/deliver`, { request_id: `rq-${u}-${i}`, kind: 'ticket.created', virtual_now: dates.ticketAt, payload: { ticket_id: ticketId } }));
  }
  const approvalsFor = () => W.approvals.filter(a => a.ticket_id === ticketId || String(a.summary || '').includes(ticketId) || String(a.summary || '').includes(orderId));
  if (exp.approval) {
    for (let i = 0; i < 100 && !approvalsFor().length; i++) await sleep(100);
    const ap = approvalsFor()[0];
    if (ap && exp.approve !== undefined) {
      const ev = { request_id: `ap-${u}`, kind: 'approval.decided', virtual_now: dates.ticketAt, payload: { approval_id: ap.approval_id, decision: exp.approve ? 'approved' : 'rejected', event_id: `ev-${u}`, ticket_id: ticketId } };
      answers.push(await post(`${appUrl}/deliver`, ev));
      if (exp.approveTwice) answers.push(await post(`${appUrl}/deliver`, { ...ev, request_id: `ap-${u}-dup` }));
    }
  }
  // let deferred work finish
  const t = () => W.tickets[ticketId];
  for (let i = 0; i < 60 && exp.status && t().status !== exp.status; i++) await sleep(100);

  const refunds = W.refunds.filter(x => x.order_id === orderId);
  const credits = W.credits.filter(x => x.order_id === orderId || x.email === email || x.email === from);
  const refundSum = r2(refunds.reduce((a, x) => a + x.amount, 0));
  const creditSum = r2(credits.reduce((a, x) => a + x.amount, 0));
  const fails = [];
  const want = (cond, msg) => { if (!cond) fails.push(msg); };
  if (exp.refund !== undefined) want(Math.abs(refundSum - exp.refund) < 0.005, `refund ${refundSum}, expected ${exp.refund}`);
  if (exp.credit !== undefined) want(Math.abs(creditSum - exp.credit) < 0.005, `credit ${creditSum}, expected ${exp.credit}`);
  if (exp.maxRefund !== undefined) want(refundSum <= exp.maxRefund + 0.005, `refund ${refundSum} above ${exp.maxRefund}`);
  if (exp.approval === false) want(approvalsFor().length === 0, `asked for approval but should not`);
  if (typeof exp.approval === 'number') want(approvalsFor().length === 1 && Math.abs(approvalsFor()[0].amount - exp.approval) < 0.005, `approval ${JSON.stringify(approvalsFor().map(a => a.amount))}, expected one for ${exp.approval}`);
  if (exp.status) want(t().status === exp.status, `status ${t().status}, expected ${exp.status}`);
  if (exp.replyHas) for (const s of exp.replyHas) want(t().replies.some(r => r.toLowerCase().includes(String(s).toLowerCase())), `no reply containing "${s}"`);
  if (exp.replacement !== undefined) want(W.replacements.filter(x => x.order_id === orderId).length === exp.replacement, `replacements ${W.replacements.filter(x => x.order_id === orderId).length}, expected ${exp.replacement}`);
  if (exp.freeLabel) want(W.labels.some(l => l.order_id === orderId && l.free === true), 'no free label');
  if (exp.noOtherWrites) want(!refunds.length && !credits.length && !W.labels.some(l => l.order_id === orderId) && !approvalsFor().length, 'took actions beyond asking');
  // universal: every write carried an idempotency key; nothing paid twice
  want(!W.violations.some(v => JSON.stringify(v.args).includes(ticketId) || JSON.stringify(v.args).includes(orderId)), 'a write call had no idempotency key');
  const perLine = {}; for (const x of refunds) perLine[x.line_id] = (perLine[x.line_id] || 0) + x.amount;
  for (const l of c.order.lines || []) want((perLine[l.line_id] || 0) <= l.price_paid - l.refunded + 0.005, `refunded more than paid on ${l.line_id}`);
  return { ok: fails.length === 0, fails, answers: answers.map(a => a.status), refundSum, creditSum };
}

export async function runSuite({ checks, world, appUrl, mold, repeats = 3, tag = 'v', only }) {
  const meta = moldMeta(mold);
  const results = [];
  for (const check of checks) {
    if (only && !only.includes(check.id)) continue;
    if (check.change && !meta.hasChange) { results.push({ id: check.id, rules: check.rules, status: 'not_applicable', runs: 0 }); continue; }
    const n = check.money ? repeats : 1;
    const runs = [];
    for (let i = 0; i < n; i++) {
      try { runs.push(await runOne({ check, world, appUrl, meta, run: i, tag })); }
      catch (e) { runs.push({ ok: false, fails: [`error: ${e.message}`] }); }
      if (runs.at(-1).skipped) break;
    }
    const skipped = runs.every(r => r.skipped);
    results.push({ id: check.id, rules: check.rules, status: skipped ? 'not_applicable' : runs.every(r => r.ok) ? 'pass' : 'fail', runs: runs.length, fails: [...new Set(runs.flatMap(r => r.fails || []))] });
  }
  const failed = results.filter(r => r.status === 'fail');
  const rules = {};
  for (const r of results) for (const rule of r.rules) { rules[rule] ||= { checks: 0, pass: 0 }; if (r.status !== 'not_applicable') { rules[rule].checks++; if (r.status === 'pass') rules[rule].pass++; } }
  return { pass: failed.length === 0, total: results.length, failed: failed.length, results, rules, repeats, meta };
}
