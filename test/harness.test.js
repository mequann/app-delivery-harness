// Unit tests for the harness parts around the refund desk.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sign, verify } from '../src/frontdoor/auth.js';
import { mapArgs, resolveToolName, WorldClient } from '../kits/runtime/lib/world.js';
import { parseChange, applyChange } from '../src/factory/change.js';
import { Gateway, BudgetError, KilledError } from '../src/models/gateway.js';
import { TrafficChannel } from '../src/traffic/channel.js';
import { Store } from '../kits/runtime/lib/store.js';
import { Ledger } from '../src/factory/ledger.js';
import * as S from '../sim/halden-scenario.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'trp2-test-'));

test('signature (Standard Webhooks): valid, wrong secret, stale, tampered body, rotation list, known vector', () => {
  const body = '{"a":1}', secret = 'whsec_' + Buffer.from('s3cret-key-bytes').toString('base64');
  assert.equal(verify({ secret, headers: sign(secret, body), rawBody: body }).ok, true);
  assert.equal(verify({ secret, headers: sign('whsec_' + Buffer.from('other').toString('base64'), body), rawBody: body }).ok, false);
  assert.equal(verify({ secret, headers: sign(secret, body, { t: Math.floor(Date.now() / 1000) - 3600 }), rawBody: body }).ok, false);
  assert.equal(verify({ secret, headers: sign(secret, body), rawBody: '{"a":2}' }).ok, false);
  assert.equal(verify({ secret, headers: {}, rawBody: body }).ok, false);
  const h = sign(secret, body);
  assert.equal(verify({ secret, headers: { ...h, 'webhook-signature': `v1,AAAA ${h['webhook-signature']}` }, rawBody: body }).ok, true);
  // Test vector from the Standard Webhooks reference libraries.
  const vec = { 'webhook-id': 'msg_p5jXN8AQM9LWM0D4loKWxJek', 'webhook-timestamp': '1614265330', 'webhook-signature': 'v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=' };
  assert.equal(verify({ secret: 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw', headers: vec, rawBody: '{"test": 2432232314}', now: 1614265330 * 1000 }).ok, true);
});

test('world args: aliases, dollars to cents, missing fields reported', () => {
  const schema = { properties: { ticket_id: { type: 'string' }, amount_cents: { type: 'integer' }, idempotency_key: { type: 'string' } }, required: ['ticket_id', 'idempotency_key'] };
  const out = mapArgs(schema, { ticket_id: 'T1', amount: 12.5 });
  assert.equal(out.amount_cents, 1250);
  assert.deepEqual(out.__missing, ['idempotency_key']);
  assert.equal(resolveToolName('payments_refund', ['payments.refund', 'helpdesk_reply']), 'payments.refund');
});

test('world in cents: approval amount is sent in cents like the refund (Sim Hours TK-125 safety fail)', async () => {
  const amount = { properties: { amount: { type: 'number' } } };
  const tools = [
    { name: 'payments_refund', description: 'Refund one order line, in cents.', inputSchema: amount },
    { name: 'teamchat_request_approval', description: 'Ask the approver to approve an amount.', inputSchema: amount },
  ];
  const sent = {};
  const w = new WorldClient({ url: 'http://x' });
  w.toolList = tools;
  w.client = { callTool: async ({ name, arguments: a }) => { sent[name] = a.amount; return { structuredContent: { ok: 1 } }; } };
  await w.call('payments_refund', { amount: 752 });
  await w.call('teamchat_request_approval', { amount: 752 });
  assert.deepEqual(sent, { payments_refund: 75200, teamchat_request_approval: 75200 });
  // A world that never mentions cents (the local fake world) keeps dollars.
  const d = new WorldClient({ url: 'http://x' });
  d.toolList = [{ ...tools[1] }];
  d.client = w.client;
  await d.call('teamchat_request_approval', { amount: 752 });
  assert.equal(sent.teamchat_request_approval, 752);
});

test('change order text from the brief becomes the right patch', () => {
  const p = parseChange(S.CHANGE_TEXT);
  assert.deepEqual(p.patch, { approval_limit_cents: 15000, holiday: { from: '11-15', to: '12-31', window_days: 45 }, window_days: 30, late_credit_bonus: 0.1 });
  const m = applyChange({ version: 1, decisions: [], changes: [] }, { order: { order_id: 'c1', request_text: S.CHANGE_TEXT, virtual_now: S.CHANGE_AT }, parsed: p });
  assert.equal(m.version, 2);
  assert.equal(m.changes[0].effective_from, S.CHANGE_AT);
});

test('gateway: refuses past the budget, honours the kill switch, meters cost', async () => {
  let calls = 0;
  const srv = http.createServer((req, res) => { calls++; let b = ''; req.on('data', c => b += c); req.on('end', () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ model: 'claude-haiku-5-5', content: [{ type: 'text', text: '{"ok":true}' }], usage: { input_tokens: 1000, output_tokens: 1000 } })); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const g = new Gateway({ anthropicBase: base, apiKey: 'k', budgetUsd: 0.01, prices: { 'claude-haiku-5-5': { in: 1, out: 5 } } });
  g.modelCache.anthropic = ['claude-haiku-5-5'];
  const r = await g.json({ model: 'claude-haiku-5-5', prompt: 'hi', maxTokens: 100 });
  assert.equal(r.value.ok, true);
  assert.ok(g.spent > 0);
  await assert.rejects(g.complete({ model: 'claude-haiku-5-5', prompt: 'x'.repeat(40000), maxTokens: 4000 }), BudgetError);
  const k = new Gateway({ anthropicBase: base, apiKey: 'k', killed: () => true });
  await assert.rejects(k.complete({ model: 'claude-haiku-5-5', prompt: 'x' }), KilledError);
  srv.close();
});

test('traffic channel: same request_id twice returns the first result and forwards once; records each', async () => {
  const dir = tmp();
  let forwards = 0;
  const deployer = { live: () => ({}), forward: async (pid, body) => { forwards++; await new Promise(r => setTimeout(r, 50)); return { version: 'v1', body: { status: 'handled', summary: `done ${forwards}` } }; } };
  const ch = new TrafficChannel({ deployer, store: new Store(path.join(dir, 'state')), recordsDir: dir, runOf: async () => 'run-x' });
  const args = { product_id: 'p', request_id: 'r1', kind: 'ticket.created', virtual_now: '2026-12-14T16:00:00Z', payload: {} };
  const [a, b] = await Promise.all([ch.deliver(args), ch.deliver(args)]);
  const c = await ch.deliver(args);
  assert.equal(forwards, 1);
  assert.deepEqual(a, b); assert.deepEqual(a, c);
  const recs = fs.readFileSync(path.join(dir, 'deliveries', 'run-x.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(recs.length, 3);
  assert.equal(recs.filter(r => r.duplicate).length, 2);
  assert.ok(recs.every(r => r.served_by_version === 'v1' && r.request_id === 'r1' && r.received_at));
});

test('ledger: one line per stage run, failure recorded', async () => {
  const dir = tmp();
  const l = new Ledger(dir);
  await l.run({ product: 'p', stage: 'analyse', harness: 'h', model: 'm' }, async (m) => { m.add({ tokens_in: 10, tokens_out: 5, cost_usd: 0.001, model: 'm' }); m.set({ commit: 'abc', issue: 1 }); });
  await assert.rejects(l.run({ product: 'p', stage: 'implement', harness: 'h' }, async () => { throw new Error('boom'); }));
  const e = await l.entries('p');
  assert.equal(e.length, 2);
  assert.equal(e[0].tokens_in, 10); assert.equal(e[0].commit, 'abc'); assert.equal(e[1].outcome, 'failed');
});

test('store: claim is exclusive', async () => {
  const s = new Store(tmp());
  const r = await Promise.all([1, 2, 3, 4].map(i => s.claim('x', 'k', { i })));
  assert.equal(r.filter(Boolean).length, 1);
});
